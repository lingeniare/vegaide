//!!! DO NOT modify, this file was COPIED from 'microsoft/vscode'

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/** The currency VEGA prices are shown in: rubles for the Russian UI, dollars otherwise. */
export type VegaPricingCurrency = 'rub' | 'usd';

/** Prices for one model in a single currency, as the model picker renders them. */
export interface IVegaModelPricing {
	/** Currency per 1M prompt tokens. */
	readonly promptPer1M?: number;
	/** Currency per 1M completion tokens. */
	readonly completionPer1M?: number;
	/** Currency per 1M cached prompt tokens read back. */
	readonly cacheReadPer1M?: number;
	/** Currency per 1M prompt tokens written to the cache. */
	readonly cacheWritePer1M?: number;
	/** Currency per 1M image output tokens. */
	readonly imagePer1M?: number;
	/** Currency per 1M image input tokens. */
	readonly imageInputPer1M?: number;
	/** Currency per 1M audio input tokens. */
	readonly audioInputPer1M?: number;
	/** Currency per 1M audio output tokens. */
	readonly audioOutputPer1M?: number;
	/** Flat fee per request. */
	readonly requestFee?: number;
	/** Flat fee per generated image. */
	readonly imageFee?: number;
	/** The catalog carried no local tariff (`vega_pricing: null`) for this model. */
	readonly priceUnavailable?: boolean;
}

/** VEGA's per-1M-token prices for one model, in both currencies, as returned by `vega_pricing`. */
export interface IVegaCatalogPricing {
	readonly promptRubPer1M?: number;
	readonly completionRubPer1M?: number;
	readonly cacheReadRubPer1M?: number;
	readonly cacheWriteRubPer1M?: number;
	readonly imageRubPer1M?: number;
	readonly imageInputRubPer1M?: number;
	readonly audioInputRubPer1M?: number;
	readonly audioOutputRubPer1M?: number;
	readonly requestRub?: number;
	readonly imageRub?: number;
	readonly promptUsdPer1M?: number;
	readonly completionUsdPer1M?: number;
	readonly cacheReadUsdPer1M?: number;
	readonly cacheWriteUsdPer1M?: number;
	readonly imageUsdPer1M?: number;
	readonly imageInputUsdPer1M?: number;
	readonly audioInputUsdPer1M?: number;
	readonly audioOutputUsdPer1M?: number;
	readonly requestUsd?: number;
	readonly imageUsd?: number;
	readonly priceUnavailable?: boolean;
}

/**
 * Parses the `vega_pricing` object embedded in `GET /api/v1/models?include_pricing=1`.
 * `null`/missing fields mean the tariff has no local price in that unit; a missing
 * or `null` object marks the model as having no available price.
 */
export function parseVegaPricing(raw: unknown): IVegaCatalogPricing {
	if (!isRecord(raw)) {
		return { priceUnavailable: true };
	}
	const promptRubPer1M = readNumber(raw, 'prompt_rub_per_1m');
	const completionRubPer1M = readNumber(raw, 'completion_rub_per_1m');
	const cacheReadRubPer1M = readNumber(raw, 'input_cache_read_rub_per_1m', 'cache_read_rub_per_1m');
	const cacheWriteRubPer1M = readNumber(raw, 'input_cache_write_rub_per_1m', 'cache_write_rub_per_1m');
	const imageRubPer1M = readNumber(raw, 'image_rub_per_1m');
	const imageInputRubPer1M = readNumber(raw, 'image_input_rub_per_1m');
	const audioInputRubPer1M = readNumber(raw, 'audio_input_rub_per_1m');
	const audioOutputRubPer1M = readNumber(raw, 'audio_output_rub_per_1m');
	const requestRub = readNumber(raw, 'request_rub');
	const imageRub = readNumber(raw, 'image_rub');
	const promptUsdPer1M = readNumber(raw, 'prompt_usd_per_1m');
	const completionUsdPer1M = readNumber(raw, 'completion_usd_per_1m');
	const cacheReadUsdPer1M = readNumber(raw, 'input_cache_read_usd_per_1m', 'cache_read_usd_per_1m');
	const cacheWriteUsdPer1M = readNumber(raw, 'input_cache_write_usd_per_1m', 'cache_write_usd_per_1m');
	const imageUsdPer1M = readNumber(raw, 'image_usd_per_1m');
	const imageInputUsdPer1M = readNumber(raw, 'image_input_usd_per_1m');
	const audioInputUsdPer1M = readNumber(raw, 'audio_input_usd_per_1m');
	const audioOutputUsdPer1M = readNumber(raw, 'audio_output_usd_per_1m');
	const requestUsd = readNumber(raw, 'request_usd');
	const imageUsd = readNumber(raw, 'image_usd');
	const pricing: IVegaCatalogPricing = {
		...(promptRubPer1M !== undefined ? { promptRubPer1M } : {}),
		...(completionRubPer1M !== undefined ? { completionRubPer1M } : {}),
		...(cacheReadRubPer1M !== undefined ? { cacheReadRubPer1M } : {}),
		...(cacheWriteRubPer1M !== undefined ? { cacheWriteRubPer1M } : {}),
		...(imageRubPer1M !== undefined ? { imageRubPer1M } : {}),
		...(imageInputRubPer1M !== undefined ? { imageInputRubPer1M } : {}),
		...(audioInputRubPer1M !== undefined ? { audioInputRubPer1M } : {}),
		...(audioOutputRubPer1M !== undefined ? { audioOutputRubPer1M } : {}),
		...(requestRub !== undefined ? { requestRub } : {}),
		...(imageRub !== undefined ? { imageRub } : {}),
		...(promptUsdPer1M !== undefined ? { promptUsdPer1M } : {}),
		...(completionUsdPer1M !== undefined ? { completionUsdPer1M } : {}),
		...(cacheReadUsdPer1M !== undefined ? { cacheReadUsdPer1M } : {}),
		...(cacheWriteUsdPer1M !== undefined ? { cacheWriteUsdPer1M } : {}),
		...(imageUsdPer1M !== undefined ? { imageUsdPer1M } : {}),
		...(imageInputUsdPer1M !== undefined ? { imageInputUsdPer1M } : {}),
		...(audioInputUsdPer1M !== undefined ? { audioInputUsdPer1M } : {}),
		...(audioOutputUsdPer1M !== undefined ? { audioOutputUsdPer1M } : {}),
		...(requestUsd !== undefined ? { requestUsd } : {}),
		...(imageUsd !== undefined ? { imageUsd } : {}),
	};
	return hasPricingValue(pricing) ? pricing : { priceUnavailable: true };
}

/** Projects the catalog tariff into the single-currency view the model picker renders. */
export function toVegaPricingView(pricing: IVegaCatalogPricing | undefined, currency: VegaPricingCurrency): IVegaModelPricing | undefined {
	if (!pricing) {
		return undefined;
	}
	if (pricing.priceUnavailable && !hasPricingValue(pricing)) {
		return { priceUnavailable: true };
	}
	const view: IVegaModelPricing = currency === 'rub' ? {
		...(pricing.promptRubPer1M !== undefined ? { promptPer1M: pricing.promptRubPer1M } : {}),
		...(pricing.completionRubPer1M !== undefined ? { completionPer1M: pricing.completionRubPer1M } : {}),
		...(pricing.cacheReadRubPer1M !== undefined ? { cacheReadPer1M: pricing.cacheReadRubPer1M } : {}),
		...(pricing.cacheWriteRubPer1M !== undefined ? { cacheWritePer1M: pricing.cacheWriteRubPer1M } : {}),
		...(pricing.imageRubPer1M !== undefined ? { imagePer1M: pricing.imageRubPer1M } : {}),
		...(pricing.imageInputRubPer1M !== undefined ? { imageInputPer1M: pricing.imageInputRubPer1M } : {}),
		...(pricing.audioInputRubPer1M !== undefined ? { audioInputPer1M: pricing.audioInputRubPer1M } : {}),
		...(pricing.audioOutputRubPer1M !== undefined ? { audioOutputPer1M: pricing.audioOutputRubPer1M } : {}),
		...(pricing.requestRub !== undefined ? { requestFee: pricing.requestRub } : {}),
		...(pricing.imageRub !== undefined ? { imageFee: pricing.imageRub } : {}),
	} : {
		...(pricing.promptUsdPer1M !== undefined ? { promptPer1M: pricing.promptUsdPer1M } : {}),
		...(pricing.completionUsdPer1M !== undefined ? { completionPer1M: pricing.completionUsdPer1M } : {}),
		...(pricing.cacheReadUsdPer1M !== undefined ? { cacheReadPer1M: pricing.cacheReadUsdPer1M } : {}),
		...(pricing.cacheWriteUsdPer1M !== undefined ? { cacheWritePer1M: pricing.cacheWriteUsdPer1M } : {}),
		...(pricing.imageUsdPer1M !== undefined ? { imagePer1M: pricing.imageUsdPer1M } : {}),
		...(pricing.imageInputUsdPer1M !== undefined ? { imageInputPer1M: pricing.imageInputUsdPer1M } : {}),
		...(pricing.audioInputUsdPer1M !== undefined ? { audioInputPer1M: pricing.audioInputUsdPer1M } : {}),
		...(pricing.audioOutputUsdPer1M !== undefined ? { audioOutputPer1M: pricing.audioOutputUsdPer1M } : {}),
		...(pricing.requestUsd !== undefined ? { requestFee: pricing.requestUsd } : {}),
		...(pricing.imageUsd !== undefined ? { imageFee: pricing.imageUsd } : {}),
	};
	return Object.keys(view).length ? view : { priceUnavailable: true };
}

/**
 * Builds the CAPI-shaped `token_prices` payload from VEGA's catalog tariff (USD
 * per 1M tokens, so `batch_size` is 1M and downstream normalization scales by 1).
 * Returns `undefined` when the model has no available price.
 */
export function toVegaTokenPrices(pricing: IVegaCatalogPricing | undefined): {
	readonly batch_size: number;
	readonly default: {
		readonly input_price: number;
		readonly output_price: number;
		readonly cache_read_price?: number;
		readonly cache_write_price?: number;
	};
} | undefined {
	if (!pricing || pricing.priceUnavailable) {
		return undefined;
	}
	const input = pricing.promptUsdPer1M;
	const output = pricing.completionUsdPer1M;
	if (input === undefined || output === undefined) {
		return undefined;
	}
	return {
		batch_size: 1_000_000,
		default: {
			input_price: input,
			output_price: output,
			...(pricing.cacheReadUsdPer1M !== undefined ? { cache_read_price: pricing.cacheReadUsdPer1M } : {}),
			...(pricing.cacheWriteUsdPer1M !== undefined ? { cache_write_price: pricing.cacheWriteUsdPer1M } : {}),
		},
	};
}

/** Whether at least one price value is present. */
export function hasPricingValue(pricing: IVegaCatalogPricing): boolean {
	return pricing.promptRubPer1M !== undefined
		|| pricing.completionRubPer1M !== undefined
		|| pricing.cacheReadRubPer1M !== undefined
		|| pricing.cacheWriteRubPer1M !== undefined
		|| pricing.imageRubPer1M !== undefined
		|| pricing.imageInputRubPer1M !== undefined
		|| pricing.audioInputRubPer1M !== undefined
		|| pricing.audioOutputRubPer1M !== undefined
		|| pricing.requestRub !== undefined
		|| pricing.imageRub !== undefined
		|| pricing.promptUsdPer1M !== undefined
		|| pricing.completionUsdPer1M !== undefined
		|| pricing.cacheReadUsdPer1M !== undefined
		|| pricing.cacheWriteUsdPer1M !== undefined
		|| pricing.imageUsdPer1M !== undefined
		|| pricing.imageInputUsdPer1M !== undefined
		|| pricing.audioInputUsdPer1M !== undefined
		|| pricing.audioOutputUsdPer1M !== undefined
		|| pricing.requestUsd !== undefined
		|| pricing.imageUsd !== undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function readNumber(raw: Record<string, unknown>, ...keys: string[]): number | undefined {
	for (const key of keys) {
		const value = raw[key];
		const parsed = typeof value === 'string' ? Number(value) : value;
		if (typeof parsed === 'number' && Number.isFinite(parsed)) {
			return parsed;
		}
	}
	return undefined;
}
