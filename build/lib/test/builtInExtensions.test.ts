/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patchOpenRemoteSshManifest, patchOpenRemoteSshSetup } from '../builtInExtensions.ts';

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

test('removes unused server installs before starting the server, and is idempotent', () => {
	const script = [
		'SERVER_DIR="$SERVER_DATA_DIR/bin/$DISTRO_COMMIT"',
		'# Try to find if server is already running',
		'$SERVER_SCRIPT --start-server --accept-server-license-terms &> $SERVER_LOGFILE &',
		''
	].join('\n');
	const patched = patchOpenRemoteSshSetup(script);

	assert.ok(patched.indexOf('remove_unused_server_installs()') < patched.indexOf('# Try to find if server is already running'));
	assert.equal(patchOpenRemoteSshSetup(patched), patched);
});
