/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, test } from 'vitest';
import { IChatModelInformation, ModelSupportedEndpoint } from '../../common/endpointProvider';
import { isVegaChatModelEntry, isVegaModelEntry, selectVegaUtilityModel, shouldIncludeVegaModelEntry, toVegaCompletionModelInformation, toVegaModelInformation, VEGA_COMPLETION_ENGINE_ID, type IVegaModelEntry } from '../../common/vegaModelAdapter';

describe('isVegaModelEntry', () => {
	test('accepts OpenRouter-shaped entries', () => {
		expect(isVegaModelEntry({ id: 'openai/gpt-4o' })).toBe(true);
	});

	test('rejects CAPI-shaped entries and non-models', () => {
		expect(isVegaModelEntry({ id: 'gpt-4o', capabilities: {} })).toBe(false);
		expect(isVegaModelEntry({})).toBe(false);
		expect(isVegaModelEntry(undefined)).toBe(false);
		expect(isVegaModelEntry(null)).toBe(false);
		expect(isVegaModelEntry('gpt-4o')).toBe(false);
	});
});

describe('toVegaModelInformation', () => {
	test('maps context limits, vision, tools and reasoning flags', () => {
		const entry: IVegaModelEntry = {
			id: 'openai/gpt-4o',
			name: 'GPT-4o',
			context_length: 128000,
			architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
			top_provider: { max_completion_tokens: 16384 },
			supported_parameters: ['tools', 'reasoning'],
		};
		const model = toVegaModelInformation(entry) as IChatModelInformation;

		expect(model.id).toBe('openai/gpt-4o');
		expect(model.vendor).toBe('openai');
		expect(model.name).toBe('GPT-4o');
		expect(model.capabilities.type).toBe('chat');
		expect(model.capabilities.limits?.max_context_window_tokens).toBe(128000);
		expect(model.capabilities.limits?.max_output_tokens).toBe(16384);
		expect(model.capabilities.supports?.vision).toBe(true);
		expect(model.capabilities.supports?.tool_calls).toBe(true);
		expect(model.capabilities.supports?.thinking).toBe(true);
		expect(model.supported_endpoints).toEqual([ModelSupportedEndpoint.ChatCompletions]);
		expect(model.model_picker_enabled).toBe(true);
	});

	test('marks Auto Router as the chat default without making it the utility fallback', () => {
		const auto = toVegaModelInformation({ id: 'openrouter/auto' });
		const other = toVegaModelInformation({ id: 'openai/gpt-4o-mini' });
		expect(auto).toMatchObject({ is_chat_default: true, is_chat_fallback: false });
		expect(other).toMatchObject({ is_chat_default: false, is_chat_fallback: false });
	});

	test('derives modalities from the compact modality string', () => {
		const model = toVegaModelInformation({ id: 'vendor/multimodal', architecture: { modality: 'text+image->text' } }) as IChatModelInformation;
		expect(model.capabilities.supports?.vision).toBe(true);

		const textOnly = toVegaModelInformation({ id: 'vendor/text-only', architecture: { modality: 'text->text' } }) as IChatModelInformation;
		expect(textOnly.capabilities.supports?.vision).toBe(false);
	});

	test('falls back to defaults and top_provider context length', () => {
		const model = toVegaModelInformation({ id: 'vendor/m', top_provider: { context_length: 64000 } }) as IChatModelInformation;
		expect(model.capabilities.limits?.max_context_window_tokens).toBe(64000);
		expect(model.capabilities.limits?.max_output_tokens).toBe(4096);
		expect(model.name).toBe('vendor/m');
	});

	test('limits completion tokens independently of the context window', () => {
		const entry = { id: 'minimax/minimax-m4', context_length: 1_000_000, top_provider: { max_completion_tokens: 524_288 } };
		const limits = (model: IVegaModelEntry) => (toVegaModelInformation(model) as IChatModelInformation).capabilities.limits;
		expect(limits(entry)).toMatchObject({ max_context_window_tokens: 1_000_000, max_output_tokens: 262_144 });
		expect(limits({ ...entry, per_request_limits: { completion_tokens: 100_000 } })?.max_output_tokens).toBe(100_000);
		expect(limits({ ...entry, id: 'vendor/other' })?.max_output_tokens).toBe(524_288);
	});

	test('marks embedding models out of the picker', () => {
		const model = toVegaModelInformation({ id: 'openai/text-embedding-3', architecture: { output_modalities: ['embeddings'] }, endpoints: ['/api/v1/embeddings'] });
		expect(model.model_picker_enabled).toBe(false);
		expect(model.capabilities.type).toBe('embeddings');
		expect(model.capabilities.family).toBe('text-embedding-3');
	});

	test('maps vega_pricing into CAPI token_prices and leaves unavailable prices empty', () => {
		const priced = toVegaModelInformation({
			id: 'openai/gpt-4o',
			vega_pricing: { prompt_usd_per_1m: 2.5, completion_usd_per_1m: 10, input_cache_read_usd_per_1m: 0.25 },
		});
		expect(priced.billing?.token_prices).toEqual({
			batch_size: 1_000_000,
			default: { input_price: 2.5, output_price: 10, cache_read_price: 0.25 },
		});

		const unavailable = toVegaModelInformation({ id: 'pseudo/latest', vega_pricing: null });
		expect(unavailable.billing?.token_prices).toBeUndefined();
	});

	test('uses the unqualified model slug as the CAPI family', () => {
		const model = toVegaModelInformation({ id: 'openai/gpt-5.2-codex' }) as IChatModelInformation;
		expect(model.capabilities.family).toBe('gpt-5.2-codex');
	});

	test('preserves supported parameters and chooses max_completion_tokens when required', () => {
		const entry: IVegaModelEntry = {
			id: 'openai/gpt-5.2-codex',
			supported_parameters: ['tools', 'max_completion_tokens', 'reasoning_effort'],
			reasoning: { supported_efforts: ['low', 'medium', 'high'], default_effort: 'medium' },
		};
		const model = toVegaModelInformation(entry) as IChatModelInformation;
		expect(model.supportedParameters).toEqual(entry.supported_parameters);
		expect(model.chatCompletionsTokenParameter).toBe('max_completion_tokens');
		expect(model.capabilities.supports?.reasoning_effort).toEqual(['low', 'medium', 'high']);
		expect(model.defaultReasoningEffort).toBe('medium');
		expect(model.echoReasoningContent).toBe(false);
	});

	test('uses none as the picker default when catalog reasoning is off by default', () => {
		const model = toVegaModelInformation({
			id: 'upstage/solar-mini-4-5',
			supported_parameters: ['reasoning', 'reasoning_effort'],
			reasoning: {
				mandatory: false,
				default_enabled: false,
				supported_efforts: ['high', 'medium', 'none'],
				default_effort: 'medium',
			},
		}) as IChatModelInformation;
		expect(model.defaultReasoningEffort).toBe('none');
	});

	test('expands a null reasoning effort allowlist to the gateway levels', () => {
		const model = toVegaModelInformation({
			id: 'vendor/reasoning',
			reasoning: { mandatory: false, supported_efforts: null },
		}) as IChatModelInformation;
		expect(model.capabilities.supports?.reasoning_effort).toEqual(['max', 'xhigh', 'high', 'medium', 'low', 'minimal', 'none']);
	});

	test('does not treat file-only input as vision support', () => {
		const model = toVegaModelInformation({
			id: 'mistralai/codestral-2508',
			architecture: { input_modalities: ['text', 'file'], output_modalities: ['text'] },
		}) as IChatModelInformation;
		expect(model.capabilities.supports?.vision).toBe(false);
	});

	test('marks models with no token limit parameter', () => {
		const model = toVegaModelInformation({ id: 'vendor/m', supported_parameters: ['tools'] }) as IChatModelInformation;
		expect(model.chatCompletionsTokenParameter).toBe('none');
	});

	test('filters batch-only and non-text endpoints when endpoints are published', () => {
		const batch: IVegaModelEntry = { id: 'openai/gpt-5:batch', endpoints: ['/api/v1/batches'] };
		const image: IVegaModelEntry = { id: 'openai/image-1', endpoints: ['/api/v1/images'], architecture: { output_modalities: ['image'] } };
		const chat: IVegaModelEntry = { id: 'openai/gpt-4o', endpoints: ['/api/v1/chat/completions'], architecture: { output_modalities: ['text'] } };

		expect(isVegaChatModelEntry(batch)).toBe(false);
		expect(shouldIncludeVegaModelEntry(batch)).toBe(false);
		expect(isVegaChatModelEntry(image)).toBe(false);
		expect(shouldIncludeVegaModelEntry(image)).toBe(false);
		expect(isVegaChatModelEntry(chat)).toBe(true);
		expect(shouldIncludeVegaModelEntry(chat)).toBe(true);
	});
});

describe('toVegaCompletionModelInformation', () => {
	test('builds a hidden completion-type entry for ghost text', () => {
		const model = toVegaCompletionModelInformation({ id: 'thinkingmachines/inkling-2-mini', name: 'Thinking Machines: Inkling 2 Mini' });
		expect(model.id).toBe(VEGA_COMPLETION_ENGINE_ID);
		expect(model.capabilities.type).toBe('completion');
		expect(model.capabilities.family).toBe(VEGA_COMPLETION_ENGINE_ID);
		expect(model.model_picker_enabled).toBe(false);
		expect(model.is_chat_default).toBe(false);
		expect(model.is_chat_fallback).toBe(false);
		expect(model.name).toBe('Thinking Machines: Inkling 2 Mini');
	});
});

describe('selectVegaUtilityModel', () => {
	const chatModel = (id: string, tools = true) => toVegaModelInformation({
		id,
		endpoints: ['/api/v1/chat/completions'],
		architecture: { output_modalities: ['text'] },
		supported_parameters: tools ? ['tools'] : [],
	}) as IChatModelInformation;

	test('prefers the stable small utility model independent of catalog order', () => {
		const selected = selectVegaUtilityModel([
			chatModel('stealth/tinsel-alpha'),
			chatModel('openai/gpt-4o-mini'),
		]);
		expect(selected?.id).toBe('openai/gpt-4o-mini');
	});

	test('prefers gpt-6-luna over gpt-4o-mini when both are present', () => {
		const selected = selectVegaUtilityModel([
			chatModel('openai/gpt-4o-mini'),
			chatModel('openai/gpt-6-luna'),
		]);
		expect(selected?.id).toBe('openai/gpt-6-luna');
	});

	test('skips preferred models that do not support tools', () => {
		const selected = selectVegaUtilityModel([
			chatModel('first/no-tools', false),
			chatModel('openai/gpt-4o-mini', false),
			chatModel('openai/gpt-4.1-mini'),
		]);
		expect(selected?.id).toBe('openai/gpt-4.1-mini');
	});

	test('does not fall back to the first catalog entry when no preferred model is available', () => {
		const selected = selectVegaUtilityModel([
			chatModel('openai/gpt-6.3-astra-20261211'),
			chatModel('vendor/tool-capable'),
		]);
		expect(selected).toBeUndefined();
	});
});
