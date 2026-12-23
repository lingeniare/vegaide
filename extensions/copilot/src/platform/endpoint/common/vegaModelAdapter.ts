/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { TokenizerType } from '../../../util/common/tokenizer';
import { VEGA_DEFAULT_CHAT_MODEL_ID } from '../../authentication/common/vega';
import { parseVegaPricing, toVegaTokenPrices } from '../../../util/vs/platform/agentHost/common/vegaModelPricing';
import { IChatModelInformation, ICompletionModelInformation, IEmbeddingModelInformation, IModelAPIResponse, ModelSupportedEndpoint } from './endpointProvider';

/**
 * Entry shape returned by the VEGA `/api/v1/models` endpoint
 * (OpenRouter-compatible). VEGA is an OpenRouter proxy, so the model list
 * uses the OpenRouter schema rather than the Copilot (CAPI) schema.
 */
export interface IVegaModelEntry {
	readonly id: string;
	readonly name?: string;
	readonly description?: string;
	readonly context_length?: number;
	readonly architecture?: {
		readonly modality?: string;
		readonly input_modalities?: readonly string[];
		readonly output_modalities?: readonly string[];
		readonly tokenizer?: string;
	};
	readonly top_provider?: {
		readonly context_length?: number;
		readonly max_completion_tokens?: number;
		readonly is_moderated?: boolean;
	};
	readonly per_request_limits?: {
		readonly completion_tokens?: number | null;
	} | null;
	readonly supported_parameters?: readonly string[];
	readonly endpoints?: readonly string[];
	readonly reasoning?: {
		readonly mandatory?: boolean;
		readonly default_enabled?: boolean;
		readonly supported_efforts?: readonly string[] | null;
		readonly default_effort?: string;
	};
	readonly pricing?: { readonly prompt?: string; readonly completion?: string };
	/** VEGA's client-facing tariff in RUB and USD per 1M tokens; `null` when no local tariff exists. */
	readonly vega_pricing?: unknown;
}

const DEFAULT_CONTEXT_WINDOW = 128000;
const DEFAULT_MAX_OUTPUT_TOKENS = 4096;
const VEGA_CHAT_COMPLETIONS_ENDPOINT = '/api/v1/chat/completions';
const VEGA_EMBEDDINGS_ENDPOINT = '/api/v1/embeddings';

/**
 * Catalog id of the model used for inline code completions
 * (ghost text). The gateway has no Copilot engines endpoint, so completions
 * are served by translating the request to `/chat/completions` client-side
 * (see `CompletionsFetchService`), which maps the synthetic engine id to
 * this chat model id.
 */
export const VEGA_COMPLETION_MODEL_ID = 'thinkingmachines/inkling-2-mini';

/** Synthetic engine id advertised to the completions provider for VEGA. */
export const VEGA_COMPLETION_ENGINE_ID = 'vega-completion';

/** Detects an OpenRouter-shaped model entry (i.e. not a CAPI `capabilities` payload). */
export function isVegaModelEntry(model: unknown): model is IVegaModelEntry {
	return typeof model === 'object'
		&& model !== null
		&& typeof (model as { id?: unknown }).id === 'string'
		&& (model as { capabilities?: unknown }).capabilities === undefined;
}

function supportsParameter(entry: IVegaModelEntry, parameter: string): boolean {
	return !!entry.supported_parameters?.includes(parameter);
}

function inputModalities(entry: IVegaModelEntry): readonly string[] {
	if (entry.architecture?.input_modalities?.length) {
		return entry.architecture.input_modalities;
	}
	const modality = entry.architecture?.modality ?? 'text->text';
	return modality.split('->')[0].split('+');
}

function outputModalities(entry: IVegaModelEntry): readonly string[] {
	if (entry.architecture?.output_modalities?.length) {
		return entry.architecture.output_modalities;
	}
	const modality = entry.architecture?.modality ?? 'text->text';
	return modality.split('->')[1].split('+');
}

function hasEndpoint(entry: IVegaModelEntry, endpoint: string): boolean {
	// Older catalog snapshots did not publish `endpoints`; preserve the
	// historical assumption for those entries. When the field is present it is
	// authoritative — batch-only and image/video/extraction models must not be
	// advertised as interactive chat models.
	return entry.endpoints === undefined || entry.endpoints.includes(endpoint);
}

/** Whether the OpenRouter entry can serve interactive Chat Completions traffic. */
export function isVegaChatModelEntry(entry: IVegaModelEntry): boolean {
	return hasEndpoint(entry, VEGA_CHAT_COMPLETIONS_ENDPOINT) && outputModalities(entry).includes('text');
}

/** Whether the OpenRouter entry can serve embeddings traffic. */
export function isVegaEmbeddingModelEntry(entry: IVegaModelEntry): boolean {
	return hasEndpoint(entry, VEGA_EMBEDDINGS_ENDPOINT) && outputModalities(entry).some(m => m === 'embeddings' || m === 'embedding');
}

/** Whether the catalog entry belongs in the client-side model metadata at all. */
export function shouldIncludeVegaModelEntry(entry: IVegaModelEntry): boolean {
	return isVegaChatModelEntry(entry) || isVegaEmbeddingModelEntry(entry);
}

function tokenizerType(entry: IVegaModelEntry): TokenizerType {
	switch (entry.architecture?.tokenizer) {
		case 'Llama3':
			return TokenizerType.Llama3;
		case 'GPT':
		default:
			// OpenRouter does not expose exact tokenizer implementations for most
			// vendors. O200K is the closest common approximation; Llama3 is the
			// only non-OpenAI tokenizer this client can count exactly.
			return TokenizerType.O200K;
	}
}

function modelFamily(id: string): string {
	return id.includes('/') ? id.slice(id.indexOf('/') + 1) : id;
}

const GATEWAY_REASONING_EFFORTS = ['max', 'xhigh', 'high', 'medium', 'low', 'minimal', 'none'] as const;

function supportedReasoningEfforts(entry: IVegaModelEntry): readonly string[] | undefined {
	const efforts = entry.reasoning?.supported_efforts;
	if (efforts === null) {
		// OpenRouter publishes null when the model accepts every gateway effort level.
		return GATEWAY_REASONING_EFFORTS;
	}
	return efforts;
}

function defaultReasoningEffort(entry: IVegaModelEntry, supportedEfforts: readonly string[] | undefined): string | undefined {
	const declaredDefault = entry.reasoning?.default_effort;
	if (entry.reasoning?.default_enabled === false && !entry.reasoning.mandatory && supportedEfforts?.includes('none')) {
		// `reasoning_effort` enables reasoning as a side effect. A catalog row whose
		// default state is explicitly off must not be turned on merely because the
		// picker populated its declared default effort.
		return 'none';
	}
	return declaredDefault;
}

function tokenParameter(entry: IVegaModelEntry): 'max_tokens' | 'max_completion_tokens' | 'none' | undefined {
	if (!entry.supported_parameters) {
		return undefined;
	}
	if (entry.supported_parameters.includes('max_tokens')) {
		return 'max_tokens';
	}
	if (entry.supported_parameters.includes('max_completion_tokens')) {
		return 'max_completion_tokens';
	}
	return 'none';
}

const preferredUtilityModelIds = [
	'openai/gpt-6-luna',
	'openai/gpt-4o-mini',
	'openai/gpt-4.1-mini',
	'openai/gpt-5-mini',
	'anthropic/claude-haiku-4.5',
	'openai/gpt-5.4-nano',
	'anthropic/claude-haiku-5.5',
	'google/gemini-3.5-flash-lite',
	'openai/gpt-5.4-mini',
	'deepseek/deepseek-v4.1-flash',
];

/**
 * Builds the synthetic completion-type model entry that backs inline code
 * completions (ghost text) for VEGA sessions. The gateway catalog contains
 * chat/embeddings models, so this entry supplies the metadata for the
 * synthetic engine id.
 * The entry is hidden from the model picker; the completions fetch adapter
 * maps {@link VEGA_COMPLETION_ENGINE_ID} back to {@link VEGA_COMPLETION_MODEL_ID}.
 */
export function toVegaCompletionModelInformation(entry: IVegaModelEntry): ICompletionModelInformation {
	return {
		id: VEGA_COMPLETION_ENGINE_ID,
		vendor: 'vega',
		name: entry.name ?? VEGA_COMPLETION_MODEL_ID,
		model_picker_enabled: false,
		is_chat_default: false,
		is_chat_fallback: false,
		version: '1',
		billing: { is_premium: false, multiplier: 1 },
		supported_endpoints: [ModelSupportedEndpoint.ChatCompletions],
		capabilities: {
			type: 'completion',
			family: VEGA_COMPLETION_ENGINE_ID,
			tokenizer: tokenizerType(entry),
		},
	};
}

/**
 * Selects the deterministic utility/default model for an OpenRouter-shaped
 * catalog. Utility flows may issue tool calls, so only tool-capable models
 * qualify. Returns `undefined` when no preferred small model is available so
 * callers fail closed instead of silently spending on a flagship model.
 */
export function selectVegaUtilityModel(models: readonly IModelAPIResponse[]): IChatModelInformation | undefined {
	const toolCapable = models.filter((model): model is IChatModelInformation => model.capabilities.type === 'chat' && !!model.capabilities.supports.tool_calls);
	return preferredUtilityModelIds
		.map(id => toolCapable.find(model => model.id === id))
		.find(model => model !== undefined);
}

/**
 * Normalizes a VEGA model listing entry into the CAPI `IModelAPIResponse`
 * shape consumed by the endpoint provider and model picker. Interactive models
 * are routed over the chat completions wire API (`/chat/completions`), the one
 * OpenAI-compatible wire format common to the whole catalog.
 */
export function toVegaModelInformation(entry: IVegaModelEntry): IModelAPIResponse {
	const contextWindow = entry.context_length ?? entry.top_provider?.context_length ?? DEFAULT_CONTEXT_WINDOW;
	const outputLimits = [entry.top_provider?.max_completion_tokens, entry.per_request_limits?.completion_tokens]
		.filter((limit): limit is number => typeof limit === 'number' && Number.isSafeInteger(limit) && limit > 0);
	// The gateway currently advertises a higher limit than MiniMax M4 accepts.
	if (entry.id === 'minimax/minimax-m4') {
		outputLimits.push(262_144);
	}
	const maxOutputTokens = Math.min(contextWindow, outputLimits.length ? Math.min(...outputLimits) : DEFAULT_MAX_OUTPUT_TOKENS);
	const inputs = inputModalities(entry);
	const supportsTools = supportsParameter(entry, 'tools');
	const supportsVision = inputs.includes('image');
	const supportsReasoning = supportsParameter(entry, 'reasoning') || supportsParameter(entry, 'include_reasoning');
	const reasoningEfforts = supportedReasoningEfforts(entry);
	const isEmbedding = isVegaEmbeddingModelEntry(entry) && !isVegaChatModelEntry(entry);
	const family = modelFamily(entry.id);

	// VEGA's client-facing tariff (`vega_pricing`) carries VEGA's markup and is
	// authoritative; the raw OpenRouter `pricing` field is kept only for old
	// clients and must not be shown as the customer price.
	const catalogPricing = entry.vega_pricing === undefined
		? undefined
		: parseVegaPricing(entry.vega_pricing);
	const tokenPrices = toVegaTokenPrices(catalogPricing);
	const base = {
		id: entry.id,
		vendor: entry.id.split('/')[0] ?? 'vega',
		name: entry.name ?? entry.id,
		model_picker_enabled: !isEmbedding,
		is_chat_default: !isEmbedding && entry.id === VEGA_DEFAULT_CHAT_MODEL_ID,
		is_chat_fallback: false,
		version: '1',
		billing: {
			is_premium: false,
			multiplier: 1,
			...(tokenPrices ? { token_prices: tokenPrices } : {}),
		},
		supported_endpoints: [ModelSupportedEndpoint.ChatCompletions],
	} satisfies Partial<IModelAPIResponse>;

	if (isEmbedding) {
		return {
			...base,
			capabilities: {
				type: 'embeddings',
				family,
				tokenizer: tokenizerType(entry),
				limits: { max_inputs: 1 },
			},
		} satisfies IEmbeddingModelInformation;
	}

	const chatModel: IChatModelInformation = {
		...base,
		supportedParameters: entry.supported_parameters,
		chatCompletionsTokenParameter: tokenParameter(entry),
		echoReasoningContent: supportsReasoning,
		defaultReasoningEffort: defaultReasoningEffort(entry, reasoningEfforts),
		capabilities: {
			type: 'chat',
			family,
			tokenizer: tokenizerType(entry),
			limits: {
				max_prompt_tokens: contextWindow,
				max_output_tokens: maxOutputTokens,
				max_context_window_tokens: contextWindow,
			},
			supports: {
				streaming: true,
				tool_calls: supportsTools,
				parallel_tool_calls: supportsParameter(entry, 'parallel_tool_calls'),
				vision: supportsVision,
				prediction: supportsParameter(entry, 'prediction'),
				thinking: supportsReasoning,
				reasoning_effort: reasoningEfforts ? [...reasoningEfforts] : undefined,
			},
		},
	};
	return chatModel;
}
