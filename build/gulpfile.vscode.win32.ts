/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/
import assert from 'assert';
import * as cp from 'child_process';
import * as fs from 'fs';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { gulp } from './lib/gulp/facade.ts';
import * as path from 'path';
import rcedit from 'rcedit';
import vfs from 'vinyl-fs';
import pkg from '../package.json' with { type: 'json' };
import product from '../product.json' with { type: 'json' };
import { getVersion } from './lib/getVersion.ts';
import * as task from './lib/gulp/task.ts';
import * as util from './lib/util.ts';

import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const repoPath = path.dirname(import.meta.dirname);
const commit = getVersion(repoPath);
const buildPath = (arch: string) => path.join(path.dirname(repoPath), `VSCode-win32-${arch}`);
const setupDir = (arch: string, target: string) => path.join(repoPath, '.build', `win32-${arch}`, `${target}-setup`);
const innoSetupPath = path.join(path.dirname(path.dirname(require.resolve('innosetup'))), 'bin', 'ISCC.exe');
const signWin32Path = path.join(repoPath, 'build', 'azure-pipelines', 'common', 'sign-win32.ts');
const execFile = promisify(cp.execFile);

function packageInnoSetup(iss: string, options: { definitions?: Record<string, unknown> }, cb: (err?: Error | null) => void) {
	const definitions = options.definitions || {};

	if (process.argv.some(arg => arg === '--debug-inno')) {
		definitions['Debug'] = 'true';
	}

	if (process.argv.some(arg => arg === '--sign')) {
		definitions['Sign'] = 'true';
	}

	const keys = Object.keys(definitions);

	keys.forEach(key => assert(typeof definitions[key] === 'string', `Missing value for '${key}' in Inno Setup package step`));

	const defs = keys.map(key => `/d${key}=${definitions[key]}`);
	const args = [
		iss,
		...defs,
		`/sesrp=node ${signWin32Path} $f`
	];

	cp.spawn(innoSetupPath, args, { stdio: ['ignore', 'inherit', 'inherit'] })
		.on('error', cb)
		.on('exit', code => {
			if (code === 0) {
				cb(null);
			} else {
				cb(new Error(`InnoSetup returned exit code: ${code}`));
			}
		});
}

function buildWin32Setup(arch: string, target: string): task.CallbackTask {
	if (target !== 'system' && target !== 'user') {
		throw new Error('Invalid setup target');
	}

	return (cb) => {
		const x64AppId = target === 'system' ? product.win32x64AppId : product.win32x64UserAppId;
		const arm64AppId = target === 'system' ? product.win32arm64AppId : product.win32arm64UserAppId;

		const sourcePath = buildPath(arch);
		const outputPath = setupDir(arch, target);
		fs.mkdirSync(outputPath, { recursive: true });

		const quality = (product as typeof product & { quality?: string }).quality || 'dev';
		const useVersionedUpdate = (product as typeof product & { win32VersionedUpdate?: boolean })?.win32VersionedUpdate;
		const versionedResourcesFolder = useVersionedUpdate ? commit!.substring(0, 10) : '';
		const issPath = path.join(import.meta.dirname, 'win32', 'code.iss');
		const productJsonRelativePath = path.join(versionedResourcesFolder, 'resources/app/product.json');
		const originalProductJsonPath = path.join(sourcePath, productJsonRelativePath);
		const productJsonPath = path.join(outputPath, 'product.json');
		const productJson = JSON.parse(fs.readFileSync(originalProductJsonPath, 'utf8'));
		productJson['target'] = target;

		const definitions: Record<string, unknown> = {
			NameLong: product.nameLong,
			NameShort: product.nameShort,
			DirName: product.win32DirName,
			Version: pkg.version,
			RawVersion: pkg.version.replace(/-\w+$/, ''),
			Commit: commit,
			NameVersion: product.win32NameVersion + (target === 'user' ? ' (User)' : ''),
			ExeBasename: product.nameShort,
			RegValueName: product.win32RegValueName,
			ShellNameShort: product.win32ShellNameShort,
			AppMutex: product.win32MutexName,
			TunnelMutex: product.win32TunnelMutex,
			TunnelServiceMutex: product.win32TunnelServiceMutex,
			TunnelApplicationName: product.tunnelApplicationName,
			ApplicationName: product.applicationName,
			Arch: arch,
			AppId: { 'x64': x64AppId, 'arm64': arm64AppId }[arch],
			IncompatibleTargetAppId: { 'x64': product.win32x64AppId, 'arm64': product.win32arm64AppId }[arch],
			AppUserId: product.win32AppUserModelId,
			ArchitecturesAllowed: { 'x64': 'x64', 'arm64': 'arm64' }[arch],
			ArchitecturesInstallIn64BitMode: { 'x64': 'x64', 'arm64': 'arm64' }[arch],
			SourceDir: sourcePath,
			RepoDir: repoPath,
			OutputDir: outputPath,
			InstallTarget: target,
			ProductJsonRelativePath: productJsonRelativePath,
			ProductJsonPath: productJsonPath,
			VersionedResourcesFolder: versionedResourcesFolder,
			Quality: quality
		};

		if (quality === 'stable' || quality === 'insider') {
			definitions['AppxPackage'] = `${quality === 'stable' ? 'code' : 'code_insider'}_${arch}.appx`;
			definitions['AppxPackageDll'] = `${quality === 'stable' ? 'code' : 'code_insider'}_explorer_command_${arch}.dll`;
			definitions['AppxPackageName'] = `${product.win32AppUserModelId}`;
			const ctxMenu = (product as { win32ContextMenu?: Record<string, { clsid: string }> }).win32ContextMenu;
			if (ctxMenu && ctxMenu[arch]) {
				definitions['FileExplorerContextMenuCLSID'] = ctxMenu[arch].clsid;
			}
		}

		if (fs.existsSync(path.join(sourcePath, 'bin', 'copilot-shim', 'copilot.exe'))) {
			definitions['CopilotShim'] = 'true';
			if (fs.existsSync(path.join(sourcePath, 'bin', 'copilot-shim', 'copilot'))) {
				definitions['CopilotShimLauncher'] = 'true';
			}
		}

		fs.writeFileSync(productJsonPath, JSON.stringify(productJson, undefined, '\t'));

		packageInnoSetup(issPath, { definitions }, cb as (err?: Error | null) => void);
	};
}

function defineWin32SetupTasks(arch: string, target: string) {
	const cleanTask = util.rimraf(setupDir(arch, target));
	task.task(task.define(`vscode-win32-${arch}-${target}-setup`, task.series(cleanTask, verifyOpenVSX(arch), buildWin32Setup(arch, target))));
}

function verifyOpenVSX(arch: string) {
	return async function verifyPackagedOpenVSX() {
		const sourcePath = buildPath(arch);
		const appPath = path.join(sourcePath, util.getVersionedResourcesFolder('win32', commit!), 'resources', 'app');
		const packagedProduct = JSON.parse(await fs.promises.readFile(path.join(appPath, 'product.json'), 'utf8'));
		assert.deepStrictEqual(packagedProduct.extensionsGallery, product.extensionsGallery, 'Packaged extension gallery configuration differs from product.json. Rebuild VEGA IDE before creating the installer.');
		assert.strictEqual(packagedProduct.extensionsGallery.serviceUrl, 'https://open-vsx.org/vscode/gallery', 'VEGA IDE installers must use Open VSX.');
		assert.strictEqual(packagedProduct.commit, commit, 'The packaged app was built from a different commit. Rebuild VEGA IDE before creating the installer.');

		if (process.platform !== 'win32' || (arch === 'arm64' && process.arch !== 'arm64')) {
			console.log(`Open VSX configuration verified. The ${arch} CLI installation check requires Windows with support for that architecture.`);
			return;
		}

		const profile = await fs.promises.mkdtemp(path.join(tmpdir(), 'vegaide-openvsx-'));
		try {
			const exe = path.join(sourcePath, `${product.nameShort}.exe`);
			const args = [path.join(appPath, 'out', 'cli.js'), '--user-data-dir', path.join(profile, 'data'), '--extensions-dir', path.join(profile, 'extensions')];
			const options = { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', VSCODE_DEV: undefined, VSCODE_PORTABLE: profile }, timeout: 600_000, windowsHide: true };
			const extension = 'redhat.vscode-yaml';
			await execFile(exe, [...args, '--install-extension', extension], options);
			const codex = 'openai.chatgpt';
			await execFile(exe, [...args, '--install-extension', `${codex}@prerelease`], options);
			const { stdout } = await execFile(exe, [...args, '--list-extensions'], options);
			const installed = new Set(stdout.toLowerCase().split(/\r?\n/).map(line => line.trim()));
			for (const id of [extension, codex]) {
				assert.ok(installed.has(id), `Open VSX CLI check did not install ${id}`);
			}
		} catch (error) {
			const { stdout, stderr } = error as { stdout?: string; stderr?: string };
			throw new Error(`Open VSX installation check failed for the packaged VEGA IDE.\n${stdout ?? ''}\n${stderr ?? ''}`, { cause: error });
		} finally {
			await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 3 });
		}
	};
}

defineWin32SetupTasks('x64', 'system');
defineWin32SetupTasks('arm64', 'system');
defineWin32SetupTasks('x64', 'user');
defineWin32SetupTasks('arm64', 'user');

function copyInnoUpdater(arch: string) {
	return () => {
		return gulp.src('build/win32/{inno_updater.exe,vcruntime140.dll}', { base: 'build/win32' })
			.pipe(vfs.dest(path.join(buildPath(arch), 'tools')));
	};
}

function updateIcon(executablePath: string): task.CallbackTask {
	return cb => {
		const icon = path.join(repoPath, 'resources', 'win32', 'code.ico');
		rcedit(executablePath, { icon }, cb);
	};
}

task.task(task.define('vscode-win32-x64-inno-updater', task.series(copyInnoUpdater('x64'), updateIcon(path.join(buildPath('x64'), 'tools', 'inno_updater.exe')))));
task.task(task.define('vscode-win32-arm64-inno-updater', task.series(copyInnoUpdater('arm64'), updateIcon(path.join(buildPath('arm64'), 'tools', 'inno_updater.exe')))));
