/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { CancellationToken } from '../../../base/common/cancellation.js';
import { CancellationError } from '../../../base/common/errors.js';
import { join } from '../../../base/common/path.js';
import { URI } from '../../../base/common/uri.js';
import { buffer, ExtractError } from '../../../base/node/zip.js';
import { localize } from '../../../nls.js';
import { toExtensionManagementError } from '../common/abstractExtensionManagementService.js';
import { ExtensionManagementError, ExtensionManagementErrorCode, IExtensionGalleryService, IGalleryExtension, InstallOperation } from '../common/extensionManagement.js';
import { IExtensionManifest } from '../../extensions/common/extensions.js';

export function fromExtractError(e: Error): ExtensionManagementError {
	let errorCode = ExtensionManagementErrorCode.Extract;
	if (e instanceof ExtractError) {
		if (e.type === 'CorruptZip') {
			errorCode = ExtensionManagementErrorCode.CorruptZip;
		} else if (e.type === 'Incomplete') {
			errorCode = ExtensionManagementErrorCode.IncompleteZip;
		}
	}
	return toExtensionManagementError(e, errorCode);
}

export async function getManifest(vsixPath: string): Promise<IExtensionManifest> {
	let data;
	try {
		data = await buffer(vsixPath, 'extension/package.json');
	} catch (e) {
		throw fromExtractError(e);
	}

	try {
		return JSON.parse(data.toString('utf8'));
	} catch (err) {
		throw new ExtensionManagementError(localize('invalidManifest', "VSIX invalid: package.json is not a JSON file."), ExtensionManagementErrorCode.Invalid);
	}
}

export async function readGalleryManifestFromVSIX(galleryService: IExtensionGalleryService, extension: IGalleryExtension, token: CancellationToken): Promise<IExtensionManifest> {
	if (token.isCancellationRequested) {
		throw new CancellationError();
	}
	const directory = await mkdtemp(join(tmpdir(), 'vegaide-vsix-'));
	try {
		const vsixPath = join(directory, 'extension.vsix');
		await galleryService.download(extension, URI.file(vsixPath), InstallOperation.None, token);
		const manifest = await getManifest(vsixPath);
		if (token.isCancellationRequested) {
			throw new CancellationError();
		}
		return manifest;
	} finally {
		await rm(directory, { recursive: true, force: true }).catch(() => { /* best effort */ });
	}
}
