/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CopilotRequestHandler, type CopilotRequestContext } from '@microsoft/copilot-sdk';
import { VEGA_API_BASE_URL } from '../../common/githubEndpoints.js';

const MAX_GENERATION_COST_ENTRIES = 1024;

/** Bounded generation-id → exact USD cost cache populated while responses stream through the SDK request handler. */
export class VegaGenerationCostStore {
	private readonly _costsByGenerationId = new Map<string, number>();

	record(generationId: string, costUsd: number): void {
		if (!Number.isFinite(costUsd) || costUsd < 0) {
			return;
		}
		this._costsByGenerationId.delete(generationId);
		this._costsByGenerationId.set(generationId, costUsd);
		while (this._costsByGenerationId.size > MAX_GENERATION_COST_ENTRIES) {
			const oldest = this._costsByGenerationId.keys().next().value;
			if (oldest === undefined) {
				break;
			}
			this._costsByGenerationId.delete(oldest);
		}
	}

	read(generationId: string): number | undefined {
		return this._costsByGenerationId.get(generationId);
	}
}

export interface IRequestHandlerDelegate {
	handleRequest(request: Request, ctx: CopilotRequestContext): Promise<Response>;
}

function isVegaChatCompletionRequest(url: string): boolean {
	try {
		const parsed = new URL(url);
		const vega = new URL(VEGA_API_BASE_URL);
		return parsed.origin === vega.origin && parsed.pathname.replace(/\/+$/, '').endsWith('/chat/completions');
	} catch {
		return false;
	}
}

/**
 * Observes VEGA/OpenRouter completion responses without changing their bytes.
 *
 * The runtime forwards every model request through this host callback when it
 * is installed. Only VEGA chat-completion responses are cloned and parsed; all
 * other traffic returns untouched. SSE is read incrementally, so large streamed
 * responses are never buffered just to find the terminal usage object.
 */
export class VegaGenerationCostRequestHandler extends CopilotRequestHandler {
	constructor(
		private readonly _costs: VegaGenerationCostStore,
		private readonly _delegate?: CopilotRequestHandler | IRequestHandlerDelegate,
	) {
		super();
	}

	/** The wrapped client-level handler this pass-through delegates to, when one was composed. */
	get delegate(): CopilotRequestHandler | IRequestHandlerDelegate | undefined {
		return this._delegate;
	}

	protected override async sendRequest(request: Request, ctx: CopilotRequestContext): Promise<Response> {
		const delegateHandleRequest = (this._delegate as IRequestHandlerDelegate | undefined)?.handleRequest;
		const delegateSendRequest = (this._delegate as { sendRequest?(request: Request, ctx: CopilotRequestContext): Promise<Response> } | undefined)?.sendRequest;
		const response = typeof delegateHandleRequest === 'function'
			? await delegateHandleRequest.call(this._delegate, request, ctx)
			: this._delegate && typeof delegateSendRequest === 'function'
				? await delegateSendRequest.call(this._delegate, request, ctx)
				: await super.sendRequest(request, ctx);
		if (response.ok && isVegaChatCompletionRequest(request.url)) {
			void this._capture(response.clone()).catch(() => undefined);
		}
		return response;
	}

	private async _capture(response: Response): Promise<void> {
		if ((response.headers.get('content-type') ?? '').includes('text/event-stream')) {
			await this._captureSse(response);
			return;
		}
		const json = await response.json() as { readonly id?: unknown; readonly usage?: { readonly cost?: unknown } };
		this._record(json);
	}

	private async _captureSse(response: Response): Promise<void> {
		if (!response.body) {
			return;
		}
		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		let buffer = '';
		let recorded = false;
		let generationId: string | undefined;
		const processLine = (line: string): void => {
			const trimmed = line.trim();
			if (!trimmed.startsWith('data:') || trimmed === 'data: [DONE]') {
				return;
			}
			// Content deltas dominate large completions. Once the generation id is
			// known, only terminal frames that can carry usage are worth parsing.
			if (generationId !== undefined && !trimmed.includes('"usage"')) {
				return;
			}
			try {
				const event = JSON.parse(trimmed.slice('data:'.length)) as { readonly id?: unknown; readonly usage?: { readonly cost?: unknown } };
				if (typeof event.id === 'string') {
					generationId = event.id;
				}
				if (this._record(event, generationId)) {
					recorded = true;
				}
			} catch {
				// Partial or provider-specific events are irrelevant to cost accounting.
			}
		};
		try {
			while (!recorded) {
				const { done, value } = await reader.read();
				if (done) {
					break;
				}
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split('\n');
				buffer = lines.pop() ?? '';
				for (const line of lines) {
					processLine(line);
					if (recorded) {
						break;
					}
				}
			}
			if (!recorded && buffer.trim()) {
				processLine(buffer);
			}
		} finally {
			if (recorded) {
				await reader.cancel().catch(() => undefined);
			}
			reader.releaseLock();
		}
	}

	/** Returns whether both the generation id and a numeric cost were captured. */
	private _record(value: { readonly id?: unknown; readonly usage?: { readonly cost?: unknown } }, fallbackGenerationId?: string): boolean {
		const generationId = typeof value.id === 'string' ? value.id : fallbackGenerationId;
		if (!generationId || typeof value.usage?.cost !== 'number') {
			return false;
		}
		this._costs.record(generationId, value.usage.cost);
		return true;
	}
}
