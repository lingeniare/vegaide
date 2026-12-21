/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { VEGA_API_BASE_URL } from '../../authentication/common/vega';
import { VEGA_COMPLETION_ENGINE_ID, VEGA_COMPLETION_MODEL_ID } from '../../endpoint/common/vegaModelAdapter';
import { Completion } from '../common/completionsAPI';
import { Completions } from '../common/completionsFetchService';

/**
 * Chat Completions request body sent to the VEGA gateway for inline code
 * completions. The gateway exposes no Copilot engines endpoint, so the
 * legacy completions request (`prompt`/`suffix`) is translated into a
 * fill-in-the-middle chat prompt and the streamed SSE deltas are converted
 * back into legacy `Completion` chunks for the completions pipeline.
 */
export interface IVegaChatCompletionRequest {
	model: string;
	messages: { role: string; content: string }[];
	max_tokens?: number;
	temperature?: number;
	top_p?: number;
	stop?: string[];
	reasoning?: { enabled: false };
	stream: true;
	stream_options?: { include_usage: true };
}

const FIM_SYSTEM_PROMPT = 'You are a code completion engine. Continue the code exactly where the cursor is. Output only the code that follows the cursor, with no explanation, no markdown fences, and no repetition of the preceding code.';

function fimUserPrompt(params: Completions.ModelParams): string {
	const parts = [
		'Complete the code at the cursor marker <CURSOR>.',
		'',
		'Code before the cursor:',
		'```',
		params.prompt,
		'```',
	];
	if (params.suffix) {
		parts.push('', 'Code after the cursor (do not repeat it):', '```', params.suffix, '```');
	}
	parts.push('', 'Code before the cursor with the cursor marker:', '```', `${params.prompt}<CURSOR>`, '```');
	return parts.join('\n');
}

/**
 * Translates a legacy completions request into a VEGA chat completions
 * request. The engine id advertised to the completions provider
 * ({@link VEGA_COMPLETION_ENGINE_ID}) is mapped back to the catalog model id
 * ({@link VEGA_COMPLETION_MODEL_ID}); any other model id is passed through.
 */
export function toVegaChatCompletionRequest(params: Completions.ModelParams): IVegaChatCompletionRequest {
	const model = params.model === VEGA_COMPLETION_ENGINE_ID || params.model === undefined
		? VEGA_COMPLETION_MODEL_ID
		: params.model;
	const request: IVegaChatCompletionRequest = {
		model,
		messages: [
			{ role: 'system', content: FIM_SYSTEM_PROMPT },
			{ role: 'user', content: fimUserPrompt(params) },
		],
		stream: true,
		stream_options: { include_usage: true },
	};
	if (model === VEGA_COMPLETION_MODEL_ID) {
		// Reserve Inkling's short inline completion budget for visible code.
		request.reasoning = { enabled: false };
	}
	if (params.max_tokens !== undefined) {
		request.max_tokens = params.max_tokens;
	}
	if (params.temperature !== undefined) {
		request.temperature = params.temperature;
	}
	if (params.top_p !== undefined) {
		request.top_p = params.top_p;
	}
	if (params.stop?.length) {
		request.stop = params.stop;
	}
	return request;
}

/** URL of the VEGA chat completions endpoint used by the adapter. */
export function getVegaChatCompletionsUrl(): string {
	return `${VEGA_API_BASE_URL}/chat/completions`;
}

interface IVegaChatChunk {
	choices?: {
		index?: number;
		delta?: { content?: string | null };
		finish_reason?: string | null;
	}[];
	usage?: {
		prompt_tokens?: number;
		completion_tokens?: number;
		total_tokens?: number;
	} | null;
	system_fingerprint?: string;
	error?: { message?: string };
}

function toCompletionUsage(usage: IVegaChatChunk['usage']): Completion.Usage | undefined {
	if (!usage) {
		return undefined;
	}
	const promptTokens = usage.prompt_tokens ?? 0;
	const completionTokens = usage.completion_tokens ?? 0;
	return {
		prompt_tokens: promptTokens,
		completion_tokens: completionTokens,
		total_tokens: usage.total_tokens ?? promptTokens + completionTokens,
		prompt_tokens_details: { audio_tokens: 0, reasoning_tokens: 0 },
		completion_tokens_details: { audio_tokens: 0, reasoning_tokens: 0 },
	};
}

function toFinishReason(reason: string | null | undefined): Completion.FinishReason | null {
	switch (reason) {
		case 'stop':
			return Completion.FinishReason.Stop;
		case 'length':
			return Completion.FinishReason.Length;
		case 'content_filter':
			return Completion.FinishReason.ContentFilter;
		default:
			return null;
	}
}

/**
 * Converts one streamed VEGA chat completions SSE chunk into a legacy
 * `Completion` chunk. Returns `undefined` for chunks that carry no text and
 * no finish reason (e.g. role-only deltas), so the caller can skip them.
 *
 * @throws if the chunk carries an `error` field.
 */
export function vegaChatChunkToCompletion(chunk: IVegaChatChunk): Completion | undefined {
	if (chunk.error) {
		throw new Error(chunk.error.message ?? 'VEGA chat completions error');
	}
	const choice = chunk.choices?.[0];
	const text = choice?.delta?.content ?? '';
	const finishReason = toFinishReason(choice?.finish_reason);
	const usage = toCompletionUsage(chunk.usage);
	if (!text && finishReason === null && !usage) {
		return undefined;
	}
	return {
		choices: [{ index: 0, finish_reason: finishReason, text }],
		system_fingerprint: chunk.system_fingerprint ?? '',
		object: 'text_completion',
		usage,
	};
}

/**
 * Strips a leading markdown code fence from generated text. Chat models
 * frequently wrap completions in ``` fences despite instructions; the
 * completions pipeline expects raw code.
 */
export function stripLeadingCodeFence(text: string): string {
	const trimmed = text.replace(/^\s+/, '');
	if (!trimmed.startsWith('```')) {
		return text;
	}
	const newlineIndex = trimmed.indexOf('\n');
	return newlineIndex >= 0 ? trimmed.slice(newlineIndex + 1) : '';
}

/**
 * Truncates generated text at the first occurrence of the document suffix
 * (or any stop sequence). Chat models do not know where the fill-in-the-middle
 * gap ends, so without this the completion would duplicate the code that
 * already follows the cursor.
 */
export function truncateAtSuffix(text: string, suffix: string | undefined, stop: readonly string[] | undefined): string {
	let result = text;
	const boundaries = [suffix, ...(stop ?? [])].filter((s): s is string => !!s);
	for (const boundary of boundaries) {
		const index = result.indexOf(boundary);
		if (index >= 0) {
			result = result.slice(0, index);
		}
	}
	return result;
}

/**
 * Converts a stream of VEGA chat completions SSE lines (`data: {...}`) into
 * legacy `Completion` chunks. Handles the `[DONE]` sentinel, skips empty
 * lines, strips a leading code fence from the first text chunk, and
 * truncates the accumulated text at the suffix/stop boundaries so the
 * aggregated completion never leaks code that already follows the cursor.
 */
export async function* vegaSseStreamToCompletions(
	sseStream: AsyncIterable<string>,
	params: Completions.ModelParams,
): AsyncGenerator<Completion> {
	let accumulated = '';
	let fenceStripped = false;
	let truncated = false;
	for await (const line of sseStream) {
		const trimmed = line.trim();
		if (!trimmed.startsWith('data:')) {
			continue;
		}
		const payload = trimmed.slice('data:'.length).trim();
		if (payload === '[DONE]') {
			continue;
		}
		const chunk = JSON.parse(payload) as IVegaChatChunk;
		const completion = vegaChatChunkToCompletion(chunk);
		if (!completion) {
			continue;
		}
		let text = completion.choices[0]?.text ?? '';
		if (!fenceStripped && text) {
			text = stripLeadingCodeFence(text);
			fenceStripped = true;
		}
		if (!truncated && text) {
			accumulated += text;
			const truncatedText = truncateAtSuffix(accumulated, params.suffix, params.stop);
			if (truncatedText.length < accumulated.length) {
				const keep = truncatedText.length - (accumulated.length - text.length);
				text = keep > 0 ? text.slice(0, keep) : '';
				truncated = true;
			}
			accumulated = truncatedText;
		}
		if (truncated && completion.choices[0]) {
			completion.choices[0].text = text;
			if (!text && completion.choices[0].finish_reason === null) {
				continue;
			}
		} else if (completion.choices[0]) {
			completion.choices[0].text = text;
		}
		yield completion;
	}
}
