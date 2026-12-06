/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DeferredPromise } from '../../../../../base/common/async.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { VegaDictationSession } from '../../browser/speechToText/vegaDictationSession.js';

suite('VegaDictationSession', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	const speech = new Float32Array(16_000).fill(0.1);
	const silence = new Float32Array(16_000);
	const pcm = new Uint8Array(32_000);

	test('sends ordered WAV segments and flushes the last utterance', async () => {
		const requests: RequestInit[] = [];
		const updates: string[] = [];
		const session = new VegaDictationSession('test-key', text => updates.push(text), error => assert.fail(String(error)), async (_url, init) => {
			requests.push(init!);
			return new Response(JSON.stringify({ text: requests.length === 1 ? 'Привет' : 'мир' }), { status: 200 });
		});
		session.push(silence, pcm);
		session.push(speech, pcm);
		session.push(silence, pcm);
		session.push(speech, pcm);
		assert.strictEqual(await session.finish(), 'Привет мир');
		assert.deepStrictEqual(updates, ['Привет', 'Привет мир']);
		assert.strictEqual(requests.length, 2);
		const body = JSON.parse(requests[0].body as string);
		assert.strictEqual(body.model, 'microsoft/mai-transcribe-2.5');
		assert.strictEqual(body.input_audio.format, 'wav');
		const wav = atob(body.input_audio.data);
		assert.strictEqual(wav.slice(0, 4), 'RIFF');
		assert.strictEqual(wav.slice(8, 12), 'WAVE');
		assert.strictEqual((requests[0].headers as Record<string, string>).Authorization, 'Bearer test-key');
		session.cancel();
	});

	test('does not send silence', async () => {
		let requests = 0;
		const session = new VegaDictationSession('key', () => { }, () => { }, async () => {
			requests++;
			return new Response('{}');
		});
		session.push(silence, pcm);
		session.push(silence, pcm);
		assert.strictEqual(await session.finish(), '');
		assert.strictEqual(requests, 0);
		session.cancel();
	});

	test('discards a response after cancellation', async () => {
		const response = new DeferredPromise<Response>();
		const updates: string[] = [];
		const session = new VegaDictationSession('key', text => updates.push(text), error => assert.fail(String(error)), async () => response.p);
		session.push(speech, pcm);
		const finish = session.finish();
		await Promise.resolve();
		session.cancel();
		response.complete(new Response(JSON.stringify({ text: 'late' })));
		assert.strictEqual(await finish, '');
		assert.deepStrictEqual(updates, []);
	});

	test('reports failures rather than silently losing a segment', async () => {
		const errors: unknown[] = [];
		const session = new VegaDictationSession('key', () => { }, error => errors.push(error), async () => new Response('', { status: 402 }));
		session.push(speech, pcm);
		await assert.rejects(session.finish(), /HTTP 402/);
		assert.strictEqual(errors.length, 1);
		session.cancel();
	});

	test('uses the fixed MAI model and the account key with the VEGA API', async () => {
		let url = '';
		let request: RequestInit | undefined;
		const session = new VegaDictationSession('user-account-key', () => { }, error => assert.fail(String(error)), async (input, init) => {
			url = String(input);
			request = init;
			return new Response(JSON.stringify({ text: 'test' }), { status: 200 });
		});
		session.push(speech, pcm);
		assert.strictEqual(await session.finish(), 'test');
		assert.strictEqual(url, 'https://api.vega.chat/api/v1/audio/transcriptions');
		assert.strictEqual(JSON.parse(request!.body as string).model, 'microsoft/mai-transcribe-2.5');
		assert.strictEqual((request!.headers as Record<string, string>).Authorization, 'Bearer user-account-key');
		session.cancel();
	});
});
