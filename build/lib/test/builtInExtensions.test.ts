/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patchOpenRemoteSshManifest } from '../builtInExtensions.ts';

test('registers a default compatible with the rolling VEGA SSH server', () => {
	const manifest = {
		contributes: {
			configuration: {
				properties: {
					'remote.SSH.serverValidation': {
						default: 'strict',
						scope: 'application',
						enum: ['force', 'skip', 'strict']
					},
					'remote.SSH.localServerDownload': { default: 'off' }
				}
			}
		}
	};
	const patched = patchOpenRemoteSshManifest(JSON.stringify(manifest));
	const properties: typeof manifest.contributes.configuration.properties = JSON.parse(patched).contributes.configuration.properties;
	const validation = properties['remote.SSH.serverValidation'];

	assert.equal(validation.default, 'skip');
	assert.equal(validation.scope, 'application');
	assert.deepEqual(validation.enum, ['force', 'skip', 'strict']);
	assert.deepEqual(properties['remote.SSH.localServerDownload'], { default: 'off' });
	assert.equal(patchOpenRemoteSshManifest(patched), patched);
});
