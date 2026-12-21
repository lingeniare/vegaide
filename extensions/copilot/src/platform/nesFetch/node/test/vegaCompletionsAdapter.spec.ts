/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, test } from 'vitest';
import { VEGA_COMPLETION_ENGINE_ID, VEGA_COMPLETION_MODEL_ID } from '../../../endpoint/common/vegaModelAdapter';
import { Completion } from '../../common/completionsAPI';
import { Completions } from '../../common/completionsFetchService';
import { getVegaChatCompletionsUrl, stripLeadingCodeFence, toVegaChatCompletionRequest, truncateAtSuffix, vegaChatChunkToCompletion, vegaSseStreamToCompletions } from '../vegaCompletionsAdapter';

function makeParams(overrides: Partial<Completions.ModelParams> = {}): Completions.ModelParams {
	return {
		prompt: 'function add(a, b) {\n\treturn ',
		suffix: ';\n}',
		max_tokens: 128,
		temperature: 0.2,
		top_p: 0.95,
		stop: ['\n\n'],
		stream: true,
		...overrides,
	};
}

describe('toVegaChatCompletionRequest', () => {
	test('maps the synthetic engine id to the catalog model and builds a FIM prompt', () => {
		const request = toVegaChatCompletionRequest(makeParams({ model: VEGA_COMPLETION_ENGINE_ID }));
		expect(request.model).toBe(VEGA_COMPLETION_MODEL_ID);
		expect(request.stream).toBe(true);
		expect(request.max_tokens).toBe(128);
		expect(request.reasoning).toEqual({ enabled: false });
		expect(request.temperature).toBe(0.2);
		expect(request.top_p).toBe(0.95);
		expect(request.stop).toEqual(['\n\n']);
		expect(request.messages).toHaveLength(2);
		expect(request.messages[0].role).toBe('system');
		expect(request.messages[1].content).toContain('<CURSOR>');
		expect(request.messages[1].content).toContain('function add(a, b)');
	});

	test('defaults to Inkling 2 Mini when no model is given', () => {
		const request = toVegaChatCompletionRequest(makeParams());
		expect(request.model).toBe('thinkingmachines/inkling-2-mini');
	});

	test('passes through an explicit catalog model id', () => {
		const request = toVegaChatCompletionRequest(makeParams({ model: 'openai/gpt-4o-mini' }));
		expect(request.model).toBe('openai/gpt-4o-mini');
		expect(request.reasoning).toBeUndefined();
	});

	test('omits optional fields when absent', () => {
		const request = toVegaChatCompletionRequest({ prompt: 'x', stream: true });
		expect(request.max_tokens).toBeUndefined();
		expect(request.temperature).toBeUndefined();
		expect(request.top_p).toBeUndefined();
		expect(request.stop).toBeUndefined();
	});
});

describe('getVegaChatCompletionsUrl', () => {
	test('points at the gateway chat completions endpoint', () => {
		expect(getVegaChatCompletionsUrl()).toBe('https://api.vega.chat/api/v1/chat/completions');
	});
});

describe('vegaChatChunkToCompletion', () => {
	test('converts a content delta into a legacy completion chunk', () => {
		const completion = vegaChatChunkToCompletion({
			choices: [{ index: 0, delta: { content: 'a + b' }, finish_reason: null }],
		});
		expect(completion?.choices[0].text).toBe('a + b');
		expect(completion?.choices[0].index).toBe(0);
		expect(completion?.choices[0].finish_reason).toBeNull();
	});

	test('maps finish reasons', () => {
		expect(vegaChatChunkToCompletion({ choices: [{ delta: {}, finish_reason: 'stop' }] })?.choices[0].finish_reason).toBe(Completion.FinishReason.Stop);
		expect(vegaChatChunkToCompletion({ choices: [{ delta: {}, finish_reason: 'length' }] })?.choices[0].finish_reason).toBe(Completion.FinishReason.Length);
		expect(vegaChatChunkToCompletion({ choices: [{ delta: {}, finish_reason: 'content_filter' }] })?.choices[0].finish_reason).toBe(Completion.FinishReason.ContentFilter);
	});

	test('returns undefined for role-only deltas', () => {
		expect(vegaChatChunkToCompletion({ choices: [{ delta: { role: 'assistant' } as never, finish_reason: null }] })).toBeUndefined();
	});

	test('maps usage into the legacy shape', () => {
		const completion = vegaChatChunkToCompletion({
			choices: [{ delta: {}, finish_reason: 'stop' }],
			usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
		});
		expect(completion?.usage?.prompt_tokens).toBe(10);
		expect(completion?.usage?.completion_tokens).toBe(5);
		expect(completion?.usage?.total_tokens).toBe(15);
	});

	test('throws on error chunks', () => {
		expect(() => vegaChatChunkToCompletion({ error: { message: 'boom' } })).toThrow('boom');
	});
});

describe('stripLeadingCodeFence', () => {
	test('strips a leading fence with a language tag', () => {
		expect(stripLeadingCodeFence('```typescript\nconst x = 1;')).toBe('const x = 1;');
	});

	test('leaves plain text untouched', () => {
		expect(stripLeadingCodeFence('const x = 1;')).toBe('const x = 1;');
	});
});

describe('truncateAtSuffix', () => {
	test('truncates at the document suffix', () => {
		expect(truncateAtSuffix('a + b;\n}', ';\n}', undefined)).toBe('a + b');
	});

	test('truncates at stop sequences', () => {
		expect(truncateAtSuffix('a + b\n\nrest', undefined, ['\n\n'])).toBe('a + b');
	});

	test('leaves text without boundaries untouched', () => {
		expect(truncateAtSuffix('a + b', ';\n}', ['\n\n'])).toBe('a + b');
	});
});

describe('vegaSseStreamToCompletions', () => {
	async function collect(lines: string[], params: Completions.ModelParams): Promise<Completion[]> {
		async function* stream(): AsyncGenerator<string> {
			for (const line of lines) {
				yield line;
			}
		}
		const results: Completion[] = [];
		for await (const completion of vegaSseStreamToCompletions(stream(), params)) {
			results.push(completion);
		}
		return results;
	}

	test('converts SSE deltas and skips the DONE sentinel', async () => {
		const completions = await collect([
			'data: {"choices":[{"delta":{"role":"assistant"},"finish_reason":null}]}',
			'data: {"choices":[{"delta":{"content":"a + b"},"finish_reason":null}]}',
			'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
			'data: [DONE]',
		], makeParams());
		const text = completions.map(c => c.choices[0]?.text ?? '').join('');
		expect(text).toBe('a + b');
		expect(completions[completions.length - 1].choices[0].finish_reason).toBe(Completion.FinishReason.Stop);
	});

	test('strips a leading code fence from the first chunk', async () => {
		const completions = await collect([
			'data: {"choices":[{"delta":{"content":"```ts\\nconst x = 1;"},"finish_reason":null}]}',
			'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
		], makeParams());
		expect(completions[0].choices[0].text).toBe('const x = 1;');
	});

	test('truncates generated text at the document suffix', async () => {
		const completions = await collect([
			'data: {"choices":[{"delta":{"content":"a + b"},"finish_reason":null}]}',
			'data: {"choices":[{"delta":{"content":";\\n} trailing"},"finish_reason":null}]}',
			'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
		], makeParams());
		const text = completions.map(c => c.choices[0]?.text ?? '').join('');
		expect(text).toBe('a + b');
	});
});
