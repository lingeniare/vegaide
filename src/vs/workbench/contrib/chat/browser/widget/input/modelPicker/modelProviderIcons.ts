/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../../../../base/common/codicons.js';
import { ThemeIcon } from '../../../../../../../base/common/themables.js';
import { localize } from '../../../../../../../nls.js';
import { registerIcon } from '../../../../../../../platform/theme/common/iconRegistry.js';
import { ILanguageModelChatMetadata, ILanguageModelChatMetadataAndIdentifier, isAutoLanguageModel } from '../../../../common/languageModels.js';
import { getCompactCodicon } from '../../../chatIcons.js';
import { isHydraFusionModel, isModelRouter } from './modelPickerPresentation.js';

const copilotModelProviderIcon = registerIcon('chat-model-provider-copilot', Codicon.copilotCompact, localize('chatModelProviderCopilotIcon', "Icon for Copilot models."));
export const vegaModelProviderIcon = registerIcon('chat-model-provider-vega', Codicon.copilotCompact, localize('chatModelProviderVegaIcon', "Icon for VEGA IDE models."));
const openAIModelProviderIcon = registerIcon('chat-model-provider-openai', Codicon.openai, localize('chatModelProviderOpenAIIcon', "Icon for OpenAI models."));
const claudeModelProviderIcon = registerIcon('chat-model-provider-claude', Codicon.claude, localize('chatModelProviderClaudeIcon', "Icon for Claude models."));
const geminiModelProviderIcon = registerIcon('chat-model-provider-gemini', Codicon.googleGemini, localize('chatModelProviderGeminiIcon', "Icon for Gemini models."));
const kimiModelProviderIcon = registerIcon('chat-model-provider-kimi', Codicon.kimi, localize('chatModelProviderKimiIcon', "Icon for Kimi models."));
const microsoftModelProviderIcon = registerIcon('chat-model-provider-microsoft', Codicon.microsoft, localize('chatModelProviderMicrosoftIcon', "Icon for Microsoft models."));
const xAIModelProviderIcon = registerIcon('chat-model-provider-xai', Codicon.xai, localize('chatModelProviderXAIIcon', "Icon for xAI models."));
const genericModelProviderIcon = registerIcon('chat-model-provider-generic', Codicon.sparkle, localize('chatModelProviderGenericIcon', "Icon for other model providers."));
const genericModelProviderCompactIcon = registerIcon('chat-model-provider-generic-compact', Codicon.sparkleCompact, localize('chatModelProviderGenericCompactIcon', "Compact icon for other model providers."));
export const modelRouterIcon = registerIcon('chat-model-router', Codicon.typeHierarchySub, localize('chatModelRouterIcon', "Icon for model routers."));

/**
 * The provider icon matching a free-form identity string (vendor, family, model
 * or provider name). Falls back to a generic icon when nothing matches.
 */
export function getProviderIconForIdentity(identity: string, copilotIdentity: string = identity): ThemeIcon {
	const normalized = identity.toLowerCase();
	if (normalized.includes('grok') || normalized.includes('xai')) {
		return xAIModelProviderIcon;
	}
	if (normalized.includes('claude') || normalized.includes('anthropic')) {
		return claudeModelProviderIcon;
	}
	if (normalized.includes('gemini') || normalized.includes('google')) {
		return geminiModelProviderIcon;
	}
	if (normalized.includes('kimi') || normalized.includes('moonshot')) {
		return kimiModelProviderIcon;
	}
	if (normalized.includes('microsoft') || /\bmai\b/.test(normalized)) {
		return microsoftModelProviderIcon;
	}
	if (normalized.includes('openai') || normalized.includes('chatgpt') || normalized.includes('gpt') || normalized.includes('codex') || /\bo[134]\b/.test(normalized)) {
		return openAIModelProviderIcon;
	}
	// Checked last, so a more specific match always wins.
	if (copilotIdentity.toLowerCase().includes('copilot')) {
		return copilotModelProviderIcon;
	}
	return genericModelProviderIcon;
}

export function getModelProviderIcon(model: ILanguageModelChatMetadataAndIdentifier): ThemeIcon {
	const identity = `${model.metadata.vendor} ${model.metadata.family} ${model.metadata.id} ${model.metadata.name}`;
	// A router is named by its author, so its name says nothing about a provider.
	if (isModelRouter(model)) {
		return modelRouterIcon;
	}
	if (/grok|xai/i.test(identity)) {
		return xAIModelProviderIcon;
	}
	if (model.metadata.isBYOK) {
		return genericModelProviderIcon;
	}
	if (isAutoLanguageModel(model) || isHydraFusionModel(model)) {
		return copilotModelProviderIcon;
	}
	// The Copilot fallback reads the model's own name only: the vendor is `copilot` for
	// every first-party model, so including it would brand the whole catalogue.
	return getProviderIconForIdentity(identity, `${model.metadata.id} ${model.metadata.name}`);
}

/**
 * The logo of the provider of a model that is reported by name and may not be registered,
 * such as a subagent's model. Undefined when the provider has no logo of its own.
 */
export function getModelProviderLogo(modelName: string, modelId: string | undefined, metadata: ILanguageModelChatMetadata | undefined): ThemeIcon | undefined {
	// An agent host registers its models under a vendor of its own, which also starts their identifiers.
	// That vendor can hold the name of a remote host, which says nothing about a model's provider.
	// As in `getModelProviderIcon`, the Copilot fallback reads the model's own name only.
	const icon = modelId && metadata
		? getModelProviderIcon({ identifier: modelId, metadata: metadata.targetChatSessionType ? { ...metadata, vendor: '' } : metadata })
		: getProviderIconForIdentity(modelId ? `${modelId.substring(modelId.indexOf(':') + 1)} ${modelName}` : modelName, modelName);
	return icon.id === genericModelProviderIcon.id ? undefined : icon;
}

export function getModelPickerIcon(model: ILanguageModelChatMetadataAndIdentifier): ThemeIcon {
	return model.metadata.statusIcon ?? getModelProviderIcon(model);
}

export function getCompactModelPickerIcon(model: ILanguageModelChatMetadataAndIdentifier): ThemeIcon {
	const icon = getModelPickerIcon(model);
	return icon.id === genericModelProviderIcon.id ? genericModelProviderCompactIcon : getCompactCodicon(icon);
}

/** Strips agent-host qualifiers and OpenRouter's `~` "latest" alias marker from a model id. */
function stripModelIdQualifiers(id: string): string {
	return id.replace(/^@[^=]+=/, '').replace(/^~+/, '');
}

/**
 * Vendor segment of a model id before the `/`, lowercased
 * (`~anthropic/claude-sonnet-latest` -> `anthropic`).
 */
function getModelVendorPrefix(id: string): string | undefined {
	const slash = id.indexOf('/');
	return slash > 0 ? id.slice(0, slash).toLowerCase() : undefined;
}

/**
 * Maps the vendor prefixes OpenRouter/VEGA catalogues use to the slug of a bundled
 * icon in `media/lobehub`. Keep in sync with the rules in `lobeModelIcons.css`.
 */
const VENDOR_ICON_SLUGS: Readonly<Record<string, string>> = {
	'anthropic': 'claude',
	'openai': 'openai',
	'google': 'gemini',
	'deepseek': 'deepseek',
	'qwen': 'qwen',
	'z-ai': 'zai',
	'zai': 'zai',
	'x-ai': 'xai',
	'xai': 'xai',
	'mistralai': 'mistral',
	'mistral': 'mistral',
	'moonshotai': 'moonshot',
	'moonshot': 'moonshot',
	'meta-llama': 'meta',
	'meta': 'meta',
	'minimax': 'minimax',
	'microsoft': 'microsoft',
	'cohere': 'cohere',
	'perplexity': 'perplexity',
	'nvidia': 'nvidia',
	'stepfun': 'stepfun',
	'xiaomi': 'xiaomi',
	'bytedance': 'bytedance',
	'bytedance-seed': 'bytedance',
	'prime-intellect': 'primeintellect',
	'ibm-granite': 'ibm',
	'rekaai': 'reka',
	'aion-labs': 'aionlabs',
	'typesafe': 'typesafeai',
	'arcee': 'arcee',
	'arcee-ai': 'arcee',
	'thinkingmachines': 'thinkingmachines',
	'inclusionai': 'inclusionai',
	'baidu': 'baidu',
	'baidu-brand': 'brand-baidu',
	'amazon': 'amazon',
	'tencent': 'tencent',
	'tencent-cloud': 'tencentcloud',
	'tencentcloud': 'tencentcloud',
	'liquid': 'liquid',
	'upstage': 'upstage',
	'nousresearch': 'nousresearch',
	'morph': 'morph',
	'perceptron': 'perceptron',
	'relace': 'relace',
	'reflection': 'reflection',
	'fireworks': 'fireworks',
	'writer': 'writer',
	'inference-net': 'inferencenet',
	'prism-ml': 'prismml',
	'particle-ai': 'particleai',
	'radixark': 'radixark',
	'juice': 'juice',
	'elorian': 'elorian',
	'nex-agi': 'nexagi',
	'motif-technologies': 'motiftechnologies',
	'kt': 'kt',
	'recursive': 'recursive',
	'ricursiveai': 'ricursiveai',
	'cognitivecomputations': 'cognitivecomputations',
	'thedrummer': 'thedrummer',
	'scaledown': 'scaledown',
	'gryphe': 'gryphe',
	'tngtech': 'tngtech',
};

/**
 * Brand overrides keyed by a model id fragment, applied before the vendor prefix
 * so a model that carries a sub-brand of its vendor gets that mark: Baidu's ERNIE
 * models are Wenxin, Tencent's Hunyuan models are Hunyuan, Google's Gemma models
 * are Gemma, Amazon's Nova models are Nova, Moonshot's Kimi models are Kimi, xAI's
 * Grok models are Grok, and inclusionAI's Ling models are Ling.
 */
const MODEL_ICON_SLUG_OVERRIDES: readonly { readonly pattern: RegExp; readonly slug: string }[] = [
	{ pattern: /(?:^|\/)(?:baidu\/)?ernie(?:\b|[-_.])/i, slug: 'wenxin' },
	{ pattern: /(?:^|\/)(?:google\/)?gemma(?:\b|[-_.])/i, slug: 'gemma' },
	{ pattern: /(?:^|\/)(?:amazon\/)?nova(?:\b|[-_.])/i, slug: 'nova' },
	{ pattern: /(?:^|\/)(?:tencent\/)?(?:hunyuan|hy\d|hy-)/i, slug: 'hunyuan' },
	{ pattern: /(?:^|\/)(?:moonshotai\/)?kimi(?:\b|[-_.])/i, slug: 'kimi' },
	{ pattern: /(?:^|\/)(?:x-ai\/)?grok(?:\b|[-_.])/i, slug: 'grok' },
	{ pattern: /(?:^|\/)(?:inclusionai\/)?lingsante/i, slug: 'inclusionai' },
	{ pattern: /(?:^|\/)(?:inclusionai\/)?ling(?:\b|[-_.])/i, slug: 'ling' },
];

/**
 * Rules for names when a model has no vendor prefix (Copilot first-party models,
 * BYOK entries or agent-host ids without a slash). Ordered from the most specific
 * brand to the broadest vendor name.
 */
const LOBE_MODEL_ICON_RULES: readonly { readonly pattern: RegExp; readonly slug: string }[] = [
	{ pattern: /(?:^|[/\s])(?:baidu\/)?ernie(?:\b|[-_.])/i, slug: 'wenxin' },
	{ pattern: /\b(chatglm|zhipu)\b/i, slug: 'zhipu' },
	{ pattern: /\b(glm|z-ai|z\.ai)\b/i, slug: 'zai' },
	{ pattern: /\bdeepseek\b/i, slug: 'deepseek' },
	{ pattern: /\b(qwen|qwq)\b|alibaba/i, slug: 'qwen' },
	{ pattern: /\b(google|gemini)\b/i, slug: 'gemini' },
	{ pattern: /\bgemma\b/i, slug: 'gemma' },
	{ pattern: /\b(claude|anthropic)\b/i, slug: 'claude' },
	{ pattern: /\b(gpt|chatgpt|codex|o[134])\b|openai/i, slug: 'openai' },
	{ pattern: /\bgrok\b/i, slug: 'grok' },
	{ pattern: /\bxai\b|x-ai|spacexsi/i, slug: 'xai' },
	{ pattern: /\bkimi\b/i, slug: 'kimi' },
	{ pattern: /\bmoonshot\b/i, slug: 'moonshot' },
	{ pattern: /\b(microsoft|phi|mai)\b/i, slug: 'microsoft' },
	{ pattern: /\b(llama|meta)\b/i, slug: 'meta' },
	{ pattern: /\b(mistral|mixtral|codestral|devstral|pixtral)\b/i, slug: 'mistral' },
	{ pattern: /\b(cohere|command)\b/i, slug: 'cohere' },
	{ pattern: /\b(perplexity|sonar)\b/i, slug: 'perplexity' },
	{ pattern: /\bminimax\b/i, slug: 'minimax' },
	{ pattern: /\b(xiaomi|mimo)\b/i, slug: 'xiaomi' },
	{ pattern: /\bdoubao\b/i, slug: 'doubao' },
	{ pattern: /\b(bytedance|seed)\b/i, slug: 'bytedance' },
	{ pattern: /\b(nvidia|nemotron)\b/i, slug: 'nvidia' },
	{ pattern: /\b(stepfun|step-)/i, slug: 'stepfun' },
	{ pattern: /\b(tencent|hunyuan|hy\d)\b/i, slug: 'tencentcloud' },
	{ pattern: /\b(amazon|nova|bedrock)\b/i, slug: 'amazon' },
	{ pattern: /\b(solar|upstage)\b/i, slug: 'upstage' },
	{ pattern: /\b(arcee)\b/i, slug: 'arcee' },
	{ pattern: /\b(thinking\s*machines|inkling)\b/i, slug: 'thinkingmachines' },
	{ pattern: /\b(prime\s*intellect|intellect)\b/i, slug: 'primeintellect' },
	{ pattern: /\b(inclusion\s*ai|inclusionai|ling)\b/i, slug: 'inclusionai' },
	{ pattern: /\b(liquid|lfm)\b/i, slug: 'liquid' },
	{ pattern: /\b(upstage|solar[-\s](?:mini|pro))\b/i, slug: 'upstage' },
	{ pattern: /\b(nous|hermes)\b/i, slug: 'nousresearch' },
	{ pattern: /\bmorph\b/i, slug: 'morph' },
	{ pattern: /\bperceptron\b/i, slug: 'perceptron' },
	{ pattern: /\brelace\b/i, slug: 'relace' },
	{ pattern: /\breflection\b/i, slug: 'reflection' },
	{ pattern: /\bfireworks\b/i, slug: 'fireworks' },
	{ pattern: /\b(reka|rekaai)\b/i, slug: 'reka' },
	{ pattern: /\b(ibm|granite)\b/i, slug: 'ibm' },
	{ pattern: /\b(typesafe|jev-router)\b/i, slug: 'typesafeai' },
	{ pattern: /\b(ai21|jamba)\b/i, slug: 'ai21' },
	{ pattern: /\b(aion|aionlabs)\b/i, slug: 'aionlabs' },
	{ pattern: /\b(inception|mercury)\b/i, slug: 'inception' },
];

/**
 * CSS classes for a `@lobehub/icons` brand mark matching `model`,
 * or `undefined` when no brand is recognised.
 */
export function getModelLobeIconClasses(model: ILanguageModelChatMetadataAndIdentifier): string[] | undefined {
	if (isAutoLanguageModel(model) || isHydraFusionModel(model)) {
		return undefined;
	}
	const id = stripModelIdQualifiers(model.metadata.id);
	if (isModelRouter(model)) {
		return ['chat-model-lobe-icon', 'chat-model-lobe-icon-openrouter'];
	}
	// An `openrouter/auto`-style router entry carries the OpenRouter mark, not a model brand.
	const vendor = getModelVendorPrefix(id);
	if (vendor === 'openrouter') {
		return ['chat-model-lobe-icon', 'chat-model-lobe-icon-openrouter'];
	}
	for (const override of MODEL_ICON_SLUG_OVERRIDES) {
		if (override.pattern.test(id)) {
			return ['chat-model-lobe-icon', `chat-model-lobe-icon-${override.slug}`];
		}
	}
	const vendorSlug = vendor ? VENDOR_ICON_SLUGS[vendor] : undefined;
	if (vendorSlug) {
		return ['chat-model-lobe-icon', `chat-model-lobe-icon-${vendorSlug}`];
	}
	if (vendor) {
		// The vendor prefix is authoritative for namespaced models; a model whose vendor
		// has no icon yet must not borrow another vendor's brand from its name.
		return undefined;
	}
	const identity = `${model.metadata.family} ${model.metadata.name} ${model.metadata.vendor}`;
	if (/free\s+models\s+router/i.test(identity)) {
		return ['chat-model-lobe-icon', 'chat-model-lobe-icon-openrouter'];
	}
	for (const rule of LOBE_MODEL_ICON_RULES) {
		if (rule.pattern.test(identity)) {
			return ['chat-model-lobe-icon', `chat-model-lobe-icon-${rule.slug}`];
		}
	}
	return undefined;
}

