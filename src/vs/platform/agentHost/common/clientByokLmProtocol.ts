/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { vArray, vBoolean, vNumber, vObj, vOptionalProp, vString } from '../../../base/common/validation.js';
import type { IByokLmStreamDelta } from './agentHostByokLm.js';

/**
 * VS Code-private reverse BYOK language-model RPCs. These methods intentionally
 * live outside the public Agent Host Protocol command/notification maps: they
 * connect a VS Code remote host to the client renderer's LM API and are not a
 * contract for alternate hosts.
 */

/** Host → client: run one BYOK language-model request in the client renderer. */
export const ClientByokLmChatExtensionMethod = 'vscode/byokLmChat';

/** Client → host: the client renderer's current BYOK model snapshot. */
export const ClientByokLmModelsChangedNotification = 'vscode/byokLmModelsChanged';

/** Client → host: one streamed delta for a BYOK request tagged by `requestId`. */
export const ClientByokLmDeltaNotification = 'vscode/byokLmDelta';

export const clientByokLmModelInfoValidator = vObj({
	vendor: vString(),
	id: vString(),
	name: vOptionalProp(vString()),
	modelIdentifier: vOptionalProp(vString()),
	maxContextWindowTokens: vOptionalProp(vNumber()),
	maxPromptTokens: vOptionalProp(vNumber()),
	maxOutputTokens: vOptionalProp(vNumber()),
	supportsVision: vOptionalProp(vBoolean()),
	supportedReasoningEfforts: vOptionalProp(vArray(vString())),
	defaultReasoningEffort: vOptionalProp(vString()),
});

export const clientByokLmModelsChangedParamsValidator = vObj({
	models: vArray(clientByokLmModelInfoValidator),
});

/** Structural validation for the private streaming delta union. */
export function isClientByokLmStreamDelta(value: unknown): value is IByokLmStreamDelta {
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	const candidate = value as { readonly requestId?: unknown; readonly kind?: unknown; readonly delta?: unknown; readonly newSummaryPart?: unknown; readonly callId?: unknown; readonly name?: unknown; readonly isCustom?: unknown; readonly value?: unknown };
	if (typeof candidate.requestId !== 'string') {
		return false;
	}
	switch (candidate.kind) {
		case 'text':
			return typeof candidate.delta === 'string';
		case 'reasoning':
			return typeof candidate.delta === 'string' && typeof candidate.newSummaryPart === 'boolean';
		case 'toolCall':
			return typeof candidate.callId === 'string'
				&& typeof candidate.name === 'string'
				&& typeof candidate.isCustom === 'boolean'
				&& typeof candidate.value === 'string';
		default:
			return false;
	}
}
