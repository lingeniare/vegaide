/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../../../../base/common/cancellation.js';
import { VEGA_ATTRIBUTION_HEADERS } from '../../../../../../../platform/agentHost/common/githubEndpoints.js';
import { parseVegaPricing, toVegaPricingView, type IVegaCatalogPricing, type IVegaModelPricing, type VegaPricingCurrency } from '../../../../../../../platform/agentHost/common/vegaModelPricing.js';
import { ILogService } from '../../../../../../../platform/log/common/log.js';
import { IRequestService, asJson, isSuccess } from '../../../../../../../platform/request/common/request.js';
import { IAuthenticationService } from '../../../../../../services/authentication/common/authentication.js';
import { ILanguageModelChatMetadataAndIdentifier } from '../../../../common/languageModels.js';

export type { IVegaModelPricing, VegaPricingCurrency } from '../../../../../../../platform/agentHost/common/vegaModelPricing.js';

/** The VEGA catalog endpoint that serves models and prices together. */
export const VEGA_MODELS_PRICING_URL = 'https://api.vega.chat/api/v1/models?include_pricing=1';

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 30_000;
const REQUEST_TIMEOUT_MS = 15_000;

interface ICachedCatalog {
	readonly expiresAt: number;
	readonly pricing: ReadonlyMap<string, IVegaModelPricing>;
}

interface IInflightCatalog {
	readonly promise: Promise<ReadonlyMap<string, IVegaModelPricing>>;
}

/** Settled catalogs keyed by server, application, key id and currency. */
const catalogCache = new Map<string, ICachedCatalog>();
/** In-flight loads deduplicated by the same key, so concurrent opens share one GET. */
const catalogInflight = new Map<string, IInflightCatalog>();

/** Drops every cached price catalog, e.g. when the active key changes or is revoked. */
export function clearVegaPricingCache(): void {
	catalogCache.clear();
	catalogInflight.clear();
}

/** Loads the VEGA catalog prices for the signed-in application key in one GET. */
export async function getVegaPricing(
	authenticationService: IAuthenticationService,
	requestService: IRequestService,
	logService: ILogService,
	token: CancellationToken,
	currency: VegaPricingCurrency = 'rub',
	_models: readonly ILanguageModelChatMetadataAndIdentifier[] = [],
): Promise<ReadonlyMap<string, IVegaModelPricing> | undefined> {
	const sessions = await authenticationService.getSessions('vega').catch(() => []);
	const session = sessions[0];
	const apiKey = session?.accessToken;
	if (!apiKey) {
		return undefined;
	}
	// The key id scopes the cache to the exact minted key; the token itself never enters the cache key.
	const keyId = session.id ?? apiKey;
	const cacheKey = JSON.stringify([VEGA_MODELS_PRICING_URL, keyId, currency]);
	const cached = catalogCache.get(cacheKey);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.pricing;
	}
	const inflight = catalogInflight.get(cacheKey);
	if (inflight) {
		return inflight.promise;
	}
	const promise = fetchVegaCatalog(requestService, apiKey, currency, token)
		.then(entries => {
			if (catalogInflight.get(cacheKey)?.promise === promise) {
				catalogCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, pricing: entries });
			}
			return entries;
		})
		.catch(error => {
			logService.warn(`[VegaPricing] Failed to load model pricing: ${error instanceof Error ? error.message : String(error)}`);
			return new Map<string, IVegaModelPricing>();
		})
		.finally(() => {
			if (catalogInflight.get(cacheKey)?.promise === promise) {
				catalogInflight.delete(cacheKey);
			}
		});
	catalogInflight.set(cacheKey, { promise });
	return promise;
}

async function fetchVegaCatalog(
	requestService: IRequestService,
	apiKey: string,
	currency: VegaPricingCurrency,
	token: CancellationToken,
): Promise<ReadonlyMap<string, IVegaModelPricing>> {
	for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
		let response;
		try {
			response = await requestService.request({
				type: 'GET',
				url: VEGA_MODELS_PRICING_URL,
				headers: { ...VEGA_ATTRIBUTION_HEADERS, Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
				callSite: 'chat.modelPicker.vegaPricing',
				disableCache: true,
				timeout: REQUEST_TIMEOUT_MS,
			}, token);
		} catch (error) {
			if (token.isCancellationRequested || attempt >= MAX_RETRIES) {
				throw error;
			}
			await delay(backoffDelay(attempt), token);
			continue;
		}
		if (isSuccess(response)) {
			return parseCatalogEntries(await asJson(response), currency);
		}
		const status = response.res.statusCode ?? 0;
		if (attempt < MAX_RETRIES && (status === 429 || status >= 500)) {
			const retryAfter = status === 429 ? parseRetryAfter(response.res.headers?.['retry-after']) : undefined;
			await delay(retryAfter ?? backoffDelay(attempt), token);
			continue;
		}
		throw new Error(`GET ${VEGA_MODELS_PRICING_URL} failed with status ${status}`);
	}
	throw new Error(`GET ${VEGA_MODELS_PRICING_URL} failed`);
}

function parseCatalogEntries(json: unknown, currency: VegaPricingCurrency): ReadonlyMap<string, IVegaModelPricing> {
	const entries = new Map<string, IVegaModelPricing>();
	const container = isRecord(json) ? asArray(json.data) ?? [] : Array.isArray(json) ? json : [];
	for (const raw of container) {
		if (!isRecord(raw)) {
			continue;
		}
		const id = asString(raw.id) ?? asString(raw.model) ?? asString(raw.model_id) ?? asString(raw.slug);
		if (!id) {
			continue;
		}
		const catalogPricing: IVegaCatalogPricing = raw.vega_pricing === undefined
			? { priceUnavailable: true }
			: parseVegaPricing(raw.vega_pricing);
		entries.set(id.toLowerCase(), toVegaPricingView(catalogPricing, currency) ?? { priceUnavailable: true });
	}
	return entries;
}

function parseRetryAfter(value: string | string[] | undefined): number | undefined {
	const raw = Array.isArray(value) ? value[0] : value;
	if (!raw) {
		return undefined;
	}
	const seconds = Number(raw);
	if (Number.isFinite(seconds) && seconds > 0) {
		return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
	}
	return undefined;
}

function backoffDelay(attempt: number): number {
	const exp = Math.min(MAX_RETRY_DELAY_MS, 1_000 * 2 ** attempt);
	return Math.round(exp / 2 + Math.random() * (exp / 2));
}

async function delay(ms: number, token: CancellationToken): Promise<void> {
	if (token.isCancellationRequested) {
		return;
	}
	await new Promise<void>(resolve => {
		const subscription = token.onCancellationRequested(() => {
			clearTimeout(timer);
			subscription.dispose();
			resolve();
		});
		const timer = setTimeout(() => {
			subscription.dispose();
			resolve();
		}, ms);
	});
}

/**
 * Finds a model's VEGA pricing. Model identifiers are OpenRouter ids such as
 * `z-ai/glm-4.6`; rows may also carry a provider prefix the catalog does not
 * use, so progressively shorter tail segments are tried as well. Agent-host
 * selection ids (`@provider=<provider>:<model>`, the encoding the Codex and
 * Claude harnesses share, possibly nested inside the `vendor:…` identifier)
 * are re-joined as `provider/model`, a bare slug is tried under the model's
 * group vendor, and as a last resort a slug that matches exactly one catalog
 * entry's tail wins.
 */
export function vegaPricingForModel(
	pricing: ReadonlyMap<string, IVegaModelPricing> | undefined,
	model: ILanguageModelChatMetadataAndIdentifier,
): IVegaModelPricing | undefined {
	if (!pricing?.size) {
		return undefined;
	}
	const groupId = model.metadata.modelGroup?.id?.toLowerCase();
	const misses: string[] = [];
	for (const candidate of [model.metadata.id, model.identifier, model.metadata.modelGroup?.id]) {
		for (const id of lookupIdForms(candidate)) {
			const hit = pricing.get(id) ?? (groupId ? pricing.get(`${groupId}/${id}`) : undefined);
			if (hit) {
				return hit;
			}
			misses.push(id);
		}
	}
	for (const id of new Set(misses)) {
		const hit = uniqueSlugSuffixMatch(pricing, id);
		if (hit) {
			return hit;
		}
	}
	return undefined;
}

const PROVIDER_QUALIFIED_PREFIX = '@provider=';

/**
 * The id shapes to look up for one candidate, in preference order: an
 * agent-host `@provider=` selection id re-joined as `provider/model` plus its
 * bare model id, a `vendor:slug` pair's slug half when nothing else fits, and
 * each tail segment after the first `/`.
 */
function* lookupIdForms(candidate: string | undefined): Generator<string> {
	if (!candidate) {
		return;
	}
	const qualified = parseProviderQualifiedId(candidate);
	const forms = qualified
		? [`${qualified.provider}/${qualified.modelId}`, qualified.modelId]
		: candidate.includes(':') && !candidate.includes('/')
			? [candidate, candidate.slice(candidate.indexOf(':') + 1)]
			: [candidate];
	for (const form of forms) {
		for (let id = form.toLowerCase(); id; id = id.includes('/') ? id.slice(id.indexOf('/') + 1) : '') {
			yield id;
		}
	}
}

/**
 * Splits an agent-host selection id (`@provider=<enc>:<enc>`) into its halves,
 * wherever it sits inside the candidate — the picker's identifier prepends
 * its own `vendor:` prefix. Both halves are url-encoded by the producer.
 */
function parseProviderQualifiedId(candidate: string): { readonly provider: string; readonly modelId: string } | undefined {
	const start = candidate.indexOf(PROVIDER_QUALIFIED_PREFIX);
	if (start < 0) {
		return undefined;
	}
	const separator = candidate.indexOf(':', start + PROVIDER_QUALIFIED_PREFIX.length);
	if (separator < 0) {
		return undefined;
	}
	try {
		return {
			provider: decodeURIComponent(candidate.slice(start + PROVIDER_QUALIFIED_PREFIX.length, separator)),
			modelId: decodeURIComponent(candidate.slice(separator + 1)),
		};
	} catch {
		return undefined;
	}
}

/**
 * The catalog entry whose `vendor/slug` id ends in this bare slug — only when
 * exactly one does, so an ambiguous slug stays unknown rather than guessing a
 * vendor's price.
 */
function uniqueSlugSuffixMatch(pricing: ReadonlyMap<string, IVegaModelPricing>, slug: string): IVegaModelPricing | undefined {
	let match: IVegaModelPricing | undefined;
	for (const [id, entry] of pricing) {
		if (id.endsWith(`/${slug}`)) {
			if (match) {
				return undefined;
			}
			match = entry;
		}
	}
	return match;
}

/**
 * The model's cost as one comparable number, for sorting: the token price for
 * a million in plus a million out, or whatever the model charges instead when
 * it has no token price. `undefined` means the price is unknown.
 */
export function vegaPricingCost(pricing: IVegaModelPricing | undefined): number | undefined {
	if (!pricing || pricing.priceUnavailable) {
		return undefined;
	}
	if (pricing.promptPer1M !== undefined || pricing.completionPer1M !== undefined) {
		return (pricing.promptPer1M ?? 0) + (pricing.completionPer1M ?? 0);
	}
	return pricing.imagePer1M ?? pricing.requestFee ?? pricing.imageFee;
}

/** Formats one price row, keeping whole amounts plain and small prices readable. */
export function formatVegaPrice(value: number, currency: VegaPricingCurrency): string {
	const rounded = Math.abs(value) >= 1 ? Math.round(value * 100) / 100 : Number(value.toPrecision(3));
	return currency === 'rub' ? `${rounded} ₽` : `$${rounded}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function asArray(value: unknown): unknown[] | undefined {
	return Array.isArray(value) ? value : undefined;
}

function asString(value: unknown): string | undefined {
	return typeof value === 'string' && value.length > 0 ? value : undefined;
}
