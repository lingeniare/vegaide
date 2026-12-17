/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from 'fs';
import path from 'path';
import os from 'os';
import rimraf from 'rimraf';
import { mapStreamSync, merge } from './streams.ts';
import { buffer, rename } from './gulp/facade.ts';
import vfs from 'vinyl-fs';
import * as ext from './extensions.ts';
import { getCurrentExtensionTarget, getPlatformSpecificAssetName } from './extensionTarget.ts';
import fancyLog from 'fancy-log';
import ansiColors from 'ansi-colors';
import { Readable, Stream } from 'stream';
import type File from 'vinyl';

export interface IExtensionDefinition {
	name: string;
	version: string;
	sha256: string;
	repo: string;
	platforms?: string[];
	vsix?: string;
	/**
	 * Per-target checksums for a platform-specific extension published to a GitHub release.
	 * Keyed by marketplace target platform (e.g. `win32-x64`, `linux-arm64`, `alpine-x64`).
	 * The matching release asset is resolved by convention as `<name>-<osAlias>-<arch>.vsix`.
	 */
	platformSpecific?: { [target: string]: string };
	metadata: {
		id: string;
		publisherId: {
			publisherId: string;
			publisherName: string;
			displayName: string;
			flags: string;
		};
		publisherDisplayName: string;
	};
}

const root = path.dirname(path.dirname(import.meta.dirname));
const productjson = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../product.json'), 'utf8'));
const builtInExtensions = productjson.builtInExtensions as IExtensionDefinition[] || [];
const webBuiltInExtensions = productjson.webBuiltInExtensions as IExtensionDefinition[] || [];
const controlFilePath = path.join(os.homedir(), '.vegaide-dev', 'extensions', 'control.json');
const ENABLE_LOGGING = !process.env['VSCODE_BUILD_BUILTIN_EXTENSIONS_SILENCE_PLEASE'];
const OPEN_REMOTE_SSH = 'jeanp413.open-remote-ssh';
const OPEN_REMOTE_SSH_VALIDATION_DEFAULT = 'skip';

export function patchOpenRemoteSshManifest(source: string): string {
	const manifest = JSON.parse(source);
	const validation = manifest.contributes?.configuration?.properties?.['remote.SSH.serverValidation'];
	if (!validation?.enum?.includes(OPEN_REMOTE_SSH_VALIDATION_DEFAULT)) {
		throw new Error('The bundled Open Remote SSH validation setting could not be patched. Check the pinned extension version.');
	}
	if (validation.default === OPEN_REMOTE_SSH_VALIDATION_DEFAULT) {
		return source;
	}

	// VS Code returns the contributed default before considering get()'s fallback.
	// A rolling ssh-latest server can legitimately have a different commit.
	validation.default = OPEN_REMOTE_SSH_VALIDATION_DEFAULT;
	validation.description = 'Controls the server commit check. The default (skip) allows the server from ssh-latest to have a different commit. The strict mode requires matching commits. The force mode rewrites the remote commit to match the client.';
	const descriptions: Record<string, string> = {
		force: 'Modify the remote server commit to match the client.',
		skip: 'Allow different client and server commits.',
		strict: 'Require matching client and server commits.'
	};
	validation.enumDescriptions = validation.enum.map((mode: string) => descriptions[mode]);
	return JSON.stringify(manifest, null, '\t') + '\n';
}

// Each client commit gets its own server directory, and the upstream script never removes the directories of other commits.
// Runs under the script's install lock, and keeps any install whose server is still running.
const removeUnusedServerInstallsFunction = [
	'# Remove server installs of other commits that are not running.',
	'remove_unused_server_installs() {',
	'  local dir commit pid',
	'  for dir in "$SERVER_DATA_DIR"/bin/*; do',
	'    [[ -d $dir && ! -L $dir ]] || continue',
	'    commit="$(basename "$dir")"',
	'    [[ $commit =~ ^[0-9a-fA-F]{40}$ ]] || continue',
	'    [[ $commit != "$DISTRO_COMMIT" ]] || continue',
	'    pid="$(cat "$SERVER_DATA_DIR/.$commit.pid" 2>/dev/null)"',
	'    if [[ -n $pid ]] && kill -0 "$pid" 2>/dev/null; then',
	'      continue',
	'    fi',
	'    if (ps -A -o args 2>/dev/null || ps -o args 2>/dev/null) | grep -F -- "$dir/" | grep -v grep >/dev/null; then',
	'      continue',
	'    fi',
	'    echo "Removing unused server install $commit"',
	'    rm -rf -- "$dir"',
	'    rm -f -- "$SERVER_DATA_DIR/.$commit.log" "$SERVER_DATA_DIR/.$commit.pid" "$SERVER_DATA_DIR/.$commit.token"',
	'  done',
	'}',
	'remove_unused_server_installs',
	'',
	''
].join('\n');
const removeUnusedServerInstallsAnchor = '# Try to find if server is already running';

function replaceOnceInSetupScript(source: string, original: string, replacement: string): string {
	if (!source.includes(original) || source.indexOf(original) !== source.lastIndexOf(original)) {
		throw new Error('The bundled Open Remote SSH setup script could not be patched. Check the pinned extension version.');
	}
	return source.replace(original, () => replacement);
}

/**
 * Patches the bundled Open Remote SSH install script so the server survives the SSH session
 * and so unused server installs of other commits are removed.
 */
export function patchOpenRemoteSshSetup(source: string): string {
	const launchOriginal = '--accept-server-license-terms &> $SERVER_LOGFILE &';
	const launchReplacement = '--accept-server-license-terms 9>&- &> $SERVER_LOGFILE &';
	if (!source.includes(launchReplacement)) {
		source = replaceOnceInSetupScript(source, launchOriginal, launchReplacement);
	}
	if (!source.includes(removeUnusedServerInstallsFunction)) {
		source = replaceOnceInSetupScript(source, removeUnusedServerInstallsAnchor, removeUnusedServerInstallsFunction + removeUnusedServerInstallsAnchor);
	}
	return source;
}

function patchOpenRemoteSsh(source: string): string {
	// VEGA IDE serves one stable server build for every client commit
	// (serverDownloadUrlTemplate points at the ssh-latest release), so the
	// extension's strict commit validation would reject the downloaded server.
	// Default to 'skip' unless the user configured a validation mode explicitly.
	const validationOriginal = 'get("serverValidation","strict")';
	const validationReplacement = `get("serverValidation","${OPEN_REMOTE_SSH_VALIDATION_DEFAULT}")`;
	if (!source.includes(validationReplacement)) {
		if (source.indexOf(validationOriginal) === -1 || source.indexOf(validationOriginal, source.indexOf(validationOriginal) + validationOriginal.length) !== -1) {
			throw new Error('The bundled Open Remote SSH server validation default could not be patched. Check the pinned extension version.');
		}
		source = source.replace(validationOriginal, validationReplacement);
	}

	// Open Remote SSH 0.6.2 reads the raw product.json. Only packaged VEGA IDE has a commit there.
	const original = 'commit:e.commit,quality:e.quality,release:e.release';
	const replacement = `commit:await (async function resolveVegaServerCommit() {
		const isCommit = value => typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value);
		if (isCommit(e.commit)) {
			return e.commit;
		}
		if (process.env.VSCODE_DEV) {
			try {
				const execFile = require('node:util').promisify(require('node:child_process').execFile);
				const { stdout } = await execFile('git', ['rev-parse', '--verify', 'HEAD'], {
					cwd: a.env.appRoot, timeout: 5000, windowsHide: true
				});
				const commit = stdout.trim();
				if (isCommit(commit)) {
					return commit;
				}
			} catch {
				// Report missing build identity before starting the SSH server install.
			}
		}
		throw new Error('Could not determine the VEGA IDE commit for Remote SSH. Launch a packaged build or start from a Git checkout with Git on PATH.');
	})(),quality:e.quality,release:e.release`;
	if (source.includes(replacement)) {
		return source;
	}
	const index = source.indexOf(original);
	if (index === -1 || source.indexOf(original, index + original.length) !== -1) {
		throw new Error('The bundled Open Remote SSH server configuration could not be patched. Check the pinned extension version.');
	}
	return source.replace(original, () => replacement);
}

const openRemoteSshPatches = new Map([
	['package.json', patchOpenRemoteSshManifest],
	[path.join('lib', 'extension.js'), patchOpenRemoteSsh],
	[path.join('lib', 'scripts', 'server-setup.sh'), patchOpenRemoteSshSetup]
]);

function nameExtensionStream(input: Stream, extension: IExtensionDefinition): Stream {
	if (extension.name === OPEN_REMOTE_SSH) {
		input = input.pipe(buffer())
			.pipe(mapStreamSync((file: File) => {
				const patch = openRemoteSshPatches.get(file.relative);
				if (patch && file.isBuffer()) {
					file.contents = Buffer.from(patch(file.contents.toString('utf8')));
				}
				return file;
			}));
	}
	return input.pipe(rename(p => p.dirname = `${extension.name}/${p.dirname}`));
}

function log(...messages: string[]): void {
	if (ENABLE_LOGGING) {
		fancyLog(...messages);
	}
}

function getExtensionPath(extension: IExtensionDefinition): string {
	return path.join(root, '.build', 'builtInExtensions', extension.name);
}

function isUpToDate(extension: IExtensionDefinition): boolean {
	const packagePath = path.join(getExtensionPath(extension), 'package.json');

	if (!fs.existsSync(packagePath)) {
		return false;
	}

	const packageContents = fs.readFileSync(packagePath, { encoding: 'utf8' });

	try {
		const diskVersion = JSON.parse(packageContents).version;
		return (diskVersion === extension.version);
	} catch (err) {
		return false;
	}
}

function getExtensionDownloadStream(extension: IExtensionDefinition) {
	let input: Stream;

	if (extension.vsix) {
		input = ext.fromVsix(path.join(root, extension.vsix), extension);
	} else if (extension.platformSpecific) {
		// A platform-specific extension publishes its VSIX assets on a GitHub release using a
		// specific asset naming convention, so it is always downloaded from GitHub and never falls
		// back to the Marketplace (which does not serve those assets) even when a gallery is configured.
		const asset = resolvePlatformSpecificAsset(extension);
		if (!asset) {
			return Readable.from([]);
		}
		input = ext.fromGithub(extension, { asset });
	} else if (productjson.extensionsGallery?.serviceUrl) {
		input = ext.fromMarketplace(productjson.extensionsGallery.serviceUrl, extension);
	} else {
		input = ext.fromGithub(extension);
	}

	return nameExtensionStream(input, extension);
}

function resolvePlatformSpecificAsset(extension: IExtensionDefinition): { assetName: string; sha256: string } | undefined {
	const target = getCurrentExtensionTarget();
	if (!target) {
		// Unsupported build platform (e.g. FreeBSD): no platform-specific asset can apply, so skip
		// this extension gracefully instead of failing the whole build.
		log(ansiColors.yellow('[skip]'), `${extension.name}: no platform-specific asset for unsupported platform '${process.platform}-${process.env['VSCODE_ARCH'] ?? process.arch}'`);
		return undefined;
	}

	const sha256 = extension.platformSpecific![target];
	if (!sha256) {
		// The extension declares platform-specific assets but is missing one for this known target.
		// This is a configuration error, so fail loudly.
		throw new Error(`Built-in extension '${extension.name}' is platform-specific but has no asset for target '${target}'. Available targets: [${Object.keys(extension.platformSpecific!)}]`);
	}

	return { assetName: getPlatformSpecificAssetName(extension.name, target), sha256 };
}

export function getExtensionStream(extension: IExtensionDefinition) {
	// if the extension exists on disk, use those files instead of downloading anew
	if (isUpToDate(extension)) {
		log('[extensions]', `${extension.name}@${extension.version} up to date`, ansiColors.green('✔︎'));
		return nameExtensionStream(vfs.src(['**'], { cwd: getExtensionPath(extension), dot: true }), extension);
	}

	return getExtensionDownloadStream(extension);
}

function syncMarketplaceExtension(extension: IExtensionDefinition): Stream {
	const galleryServiceUrl = productjson.extensionsGallery?.serviceUrl;
	const source = ansiColors.blue(galleryServiceUrl ? '[marketplace]' : '[github]');
	if (isUpToDate(extension)) {
		if (extension.name === OPEN_REMOTE_SSH) {
			for (const [relativePath, patch] of openRemoteSshPatches) {
				const filePath = path.join(getExtensionPath(extension), relativePath);
				const original = fs.readFileSync(filePath, 'utf8');
				const patched = patch(original);
				if (patched !== original) {
					fs.writeFileSync(filePath, patched);
				}
			}
		}
		log(source, `${extension.name}@${extension.version}`, ansiColors.green('✔︎'));
		return Readable.from([]);
	}

	rimraf.sync(getExtensionPath(extension));

	return getExtensionDownloadStream(extension)
		.pipe(vfs.dest('.build/builtInExtensions'))
		.on('end', () => log(source, extension.name, ansiColors.green('✔︎')));
}

function syncExtension(extension: IExtensionDefinition, controlState: 'disabled' | 'marketplace'): Stream {
	if (extension.platforms) {
		const platforms = new Set(extension.platforms);

		if (!platforms.has(process.platform)) {
			log(ansiColors.gray('[skip]'), `${extension.name}@${extension.version}: Platform '${process.platform}' not supported: [${extension.platforms}]`, ansiColors.green('✔︎'));
			return Readable.from([]);
		}
	}

	switch (controlState) {
		case 'disabled':
			log(ansiColors.blue('[disabled]'), ansiColors.gray(extension.name));
			return Readable.from([]);

		case 'marketplace':
			return syncMarketplaceExtension(extension);

		default:
			if (!fs.existsSync(controlState)) {
				log(ansiColors.red(`Error: Built-in extension '${extension.name}' is configured to run from '${controlState}' but that path does not exist.`));
				return Readable.from([]);

			} else if (!fs.existsSync(path.join(controlState, 'package.json'))) {
				log(ansiColors.red(`Error: Built-in extension '${extension.name}' is configured to run from '${controlState}' but there is no 'package.json' file in that directory.`));
				return Readable.from([]);
			}

			log(ansiColors.blue('[local]'), `${extension.name}: ${ansiColors.cyan(controlState)}`, ansiColors.green('✔︎'));
			return Readable.from([]);
	}
}

interface IControlFile {
	[name: string]: 'disabled' | 'marketplace';
}

function readControlFile(): IControlFile {
	try {
		return JSON.parse(fs.readFileSync(controlFilePath, 'utf8'));
	} catch (err) {
		return {};
	}
}

function writeControlFile(control: IControlFile): void {
	fs.mkdirSync(path.dirname(controlFilePath), { recursive: true });
	fs.writeFileSync(controlFilePath, JSON.stringify(control, null, 2));
}

/**
 * VEGA ships Russian as the default locale via the bundled MS-CEINTL language
 * pack, which only covers upstream VS Code strings. The chat/sessions/agent-host
 * surface is fork-specific, so its Russian translations live in a curated overlay
 * (`build/i18n/<lang>.main.i18n.overlay.json`, shaped like the pack's `contents`
 * map: module -> nls key -> translation) that is merged into the pack's
 * `main.i18n.json` after download. The merge is idempotent.
 *
 * `extensionsDir` is scanned for extension folders rather than taken from
 * product.json so the same pass works on every extensions output: the
 * `.build/builtInExtensions` staging dir, the packaged `.build/extensions`, and
 * `.build/web/extensions`. The packaged dirs must be re-overlaid after bundling
 * because `getExtensionStream` can re-download a built-in extension straight
 * from its VSIX when the staging copy is missing or stale, bypassing the overlay
 * applied here.
 */
export async function applyLanguagePackOverlays(extensionsDir: string): Promise<void> {
	const i18nDir = path.join(root, 'build', 'i18n');
	if (!fs.existsSync(i18nDir) || !fs.existsSync(extensionsDir)) {
		return;
	}

	const overlayFiles = fs.readdirSync(i18nDir).filter(f => f.endsWith('.main.i18n.overlay.json'));
	if (overlayFiles.length === 0) {
		return;
	}

	const extensionNames = fs.readdirSync(extensionsDir, { withFileTypes: true })
		.filter(entry => entry.isDirectory() && entry.name !== 'node_modules')
		.map(entry => entry.name);

	for (const overlayFile of overlayFiles) {
		const languageId = overlayFile.slice(0, -'.main.i18n.overlay.json'.length);
		const overlay = JSON.parse(fs.readFileSync(path.join(i18nDir, overlayFile), 'utf8')) as Record<string, Record<string, string>>;

		for (const extensionName of extensionNames) {
			const extensionPath = path.join(extensionsDir, extensionName);
			const manifestPath = path.join(extensionPath, 'package.json');
			if (!fs.existsSync(manifestPath)) {
				continue;
			}
			const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
			const translation = manifest.contributes?.localizations
				?.find((l: { languageId?: string }) => l.languageId === languageId)
				?.translations?.find((t: { id?: string }) => t.id === 'vscode');
			if (!translation?.path) {
				continue;
			}
			const targetPath = path.join(extensionPath, translation.path);
			if (!fs.existsSync(targetPath)) {
				continue;
			}
			const pack = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
			pack.contents = pack.contents ?? {};
			let changed = false;
			for (const [module, strings] of Object.entries(overlay)) {
				const target = (pack.contents[module] ??= {});
				for (const [key, value] of Object.entries(strings)) {
					if (target[key] !== value) {
						target[key] = value;
						changed = true;
					}
				}
			}
			if (changed) {
				fs.writeFileSync(targetPath, JSON.stringify(pack));
				log('[i18n]', `Applied ${overlayFile} overlay to ${extensionName}`);
			}
		}
	}
}

export function getBuiltInExtensions(): Promise<void> {
	log('Synchronizing built-in extensions...');
	log(`You can manage built-in extensions with the ${ansiColors.cyan('--builtin')} flag`);

	const control = readControlFile();
	const streams: Stream[] = [];

	for (const extension of [...builtInExtensions, ...webBuiltInExtensions]) {
		const controlState = control[extension.name] || 'marketplace';
		control[extension.name] = controlState;

		streams.push(syncExtension(extension, controlState));
	}

	writeControlFile(control);

	return new Promise((resolve, reject) => {
		merge(streams)
			.on('error', reject)
			.on('end', () => {
				applyLanguagePackOverlays(path.join(root, '.build', 'builtInExtensions'))
					.then(() => resolve())
					.catch(reject);
			});
	});
}

if (import.meta.main) {
	getBuiltInExtensions().then(() => process.exit(0)).catch(err => {
		console.error(err);
		process.exit(1);
	});
}
