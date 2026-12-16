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

const LOBE_MODEL_ICON_RULES: readonly { readonly pattern: RegExp; readonly slug: string }[] = [
	{ pattern: /\bclaude\b|anthropic/i, slug: 'claude' },
	{ pattern: /\b(gpt|chatgpt|codex|o[134])\b|openai/i, slug: 'openai' },
	{ pattern: /\bgemini\b/i, slug: 'gemini' },
	{ pattern: /\b(gemma|google)\b/i, slug: 'google' },
	{ pattern: /\bgrok\b/i, slug: 'grok' },
	{ pattern: /\bxai\b|x-ai|spacexsi/i, slug: 'xai' },
	{ pattern: /\bkimi\b/i, slug: 'kimi' },
	{ pattern: /\bmoonshot\b/i, slug: 'moonshot' },
	{ pattern: /\bdeepseek\b/i, slug: 'deepseek' },
	{ pattern: /\b(qwen|qwq)\b|alibaba/i, slug: 'qwen' },
	{ pattern: /\b(microsoft|phi|mai)\b/i, slug: 'microsoft' },
	{ pattern: /\b(llama|meta)\b/i, slug: 'meta' },
	{ pattern: /\b(mistral|mixtral|codestral|devstral|pixtral)\b/i, slug: 'mistral' },
	{ pattern: /\b(cohere|command)\b/i, slug: 'cohere' },
	{ pattern: /\b(perplexity|sonar)\b/i, slug: 'perplexity' },
	{ pattern: /\b(glm|z-ai|z\.ai)\b/i, slug: 'zai' },
	{ pattern: /\bzhipu\b/i, slug: 'zhipu' },
	{ pattern: /\bminimax\b/i, slug: 'minimax' },
	{ pattern: /\b(xiaomi|mimo)\b/i, slug: 'xiaomi' },
	{ pattern: /\b(doubao|bytedance|seed)\b/i, slug: 'bytedance' },
	{ pattern: /\b(nvidia|nemotron)\b/i, slug: 'nvidia' },
	{ pattern: /\b(stepfun|step-)\b/i, slug: 'stepfun' },
	{ pattern: /\b(openrouter|free\s+models\s+router)\b/i, slug: 'openrouter' },
];

/**
 * CSS classes for a `@lobehub/icons` brand mark matching `model`,
 * or `undefined` when no brand is recognised.
 */
export function getModelLobeIconClasses(model: ILanguageModelChatMetadataAndIdentifier): string[] | undefined {
	if (isAutoLanguageModel(model) || isHydraFusionModel(model)) {
		return undefined;
	}
	const identity = `${model.metadata.id} ${model.metadata.family} ${model.metadata.name} ${model.metadata.vendor}`;
	for (const rule of LOBE_MODEL_ICON_RULES) {
		if (rule.pattern.test(identity)) {
			return ['chat-model-lobe-icon', `chat-model-lobe-icon-${rule.slug}`];
		}
	}
	if (isModelRouter(model)) {
		return ['chat-model-lobe-icon', 'chat-model-lobe-icon-openrouter'];
	}
	return undefined;
}

