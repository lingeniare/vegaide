/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { CopilotRequestContext } from '@microsoft/copilot-sdk';
import { timeout } from '../../../../base/common/async.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';
import { VegaGenerationCostRequestHandler, VegaGenerationCostStore } from '../../node/copilot/vegaGenerationCost.js';

class TestableVegaGenerationCostRequestHandler extends VegaGenerationCostRequestHandler {
	send(request: Request, ctx: CopilotRequestContext): Promise<Response> {
		return this.sendRequest(request, ctx);
	}
}

function requestContext(): CopilotRequestContext {
	return {
		requestId: 'request-1',
		transport: 'http',
		url: 'https://api.vega.chat/api/v1/chat/completions',
		headers: {},
		signal: new AbortController().signal,
	} as CopilotRequestContext;
}

async function waitForCost(store: VegaGenerationCostStore, generationId: string): Promise<number | undefined> {
	for (let attempt = 0; attempt < 20; attempt++) {
		const cost = store.read(generationId);
		if (cost !== undefined) {
			return cost;
		}
		await timeout(5);
	}
	return undefined;
}

suite('VegaGenerationCostRequestHandler', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('captures exact usage cost from a VEGA SSE completion without changing the response bytes', async () => {
		const store = new VegaGenerationCostStore();
		const payload = [
			'data: {"id":"gen-sse-test","choices":[{"delta":{"content":"ok"}}]}\n\n',
			'data: {"id":"gen-sse-test","usage":{"prompt_tokens":10,"completion_tokens":1,"cost":0.0000048}}\n\n',
			'data: [DONE]\n\n',
		].join('');
		// Split the terminal usage event across chunks; the observer must reassemble
		// SSE lines rather than buffering the whole response.
		const splitAt = payload.indexOf('"cost"') - 3;
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new TextEncoder().encode(payload.slice(0, splitAt)));
				controller.enqueue(new TextEncoder().encode(payload.slice(splitAt)));
				controller.close();
			},
		});
		const upstream = new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
		const handler = new TestableVegaGenerationCostRequestHandler(store, {
			handleRequest: async () => upstream,
		});

		const response = await handler.send(new Request('https://api.vega.chat/api/v1/chat/completions', { method: 'POST' }), requestContext());

		assert.strictEqual(await waitForCost(store, 'gen-sse-test'), 0.0000048);
		assert.strictEqual(await response.text(), payload);
	});

	test('captures exact usage cost from a buffered VEGA completion', async () => {
		const store = new VegaGenerationCostStore();
		const upstream = new Response(JSON.stringify({
			id: 'gen-json-test',
			usage: { prompt_tokens: 10, completion_tokens: 1, cost: 0.00125 },
		}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		const handler = new TestableVegaGenerationCostRequestHandler(store, {
			handleRequest: async () => upstream,
		});

		await handler.send(new Request('https://api.vega.chat/api/v1/chat/completions', { method: 'POST' }), requestContext());

		assert.strictEqual(await waitForCost(store, 'gen-json-test'), 0.00125);
	});

	test('does not inspect completion-shaped responses for non-VEGA endpoints', async () => {
		const store = new VegaGenerationCostStore();
		const upstream = new Response(JSON.stringify({
			id: 'gen-other-endpoint',
			usage: { cost: 1 },
		}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		const handler = new TestableVegaGenerationCostRequestHandler(store, {
			handleRequest: async () => upstream,
		});

		await handler.send(new Request('https://example.com/api/v1/chat/completions', { method: 'POST' }), requestContext());
		await timeout(10);

		assert.strictEqual(store.read('gen-other-endpoint'), undefined);
	});
});
