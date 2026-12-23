/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IGitHubEndpoints } from '../../github/common/githubEndpoints.js';
import { ProtectedResourceMetadata } from './state/protocol/state.js';

/** OpenAI-compatible API base served by the VEGA gateway. */
export const VEGA_API_BASE_URL = 'https://api.vega.chat/api/v1';

/**
 * Catalog id of the model VEGA IDE selects for new chats when the user has not
 * chosen one. The gateway exposes it as `Auto Router`.
 */
export const VEGA_DEFAULT_CHAT_MODEL_ID = 'openrouter/auto';

/** The VEGA site origin; also the authorization-server URI for VEGA sessions. */
export const VEGA_AUTH_SERVER_URL = 'https://api.vega.chat';

/**
 * OpenRouter-style app attribution headers sent with requests to the VEGA
 * gateway. api.vega.chat is an OpenRouter-compatible proxy; these identify the
 * calling application for the gateway's app attribution and rankings.
 */
export const VEGA_ATTRIBUTION_HEADERS: Record<string, string> = {
	'HTTP-Referer': VEGA_AUTH_SERVER_URL,
	'X-OpenRouter-Title': 'VEGA',
	'X-OpenRouter-Categories': 'general-chat',
};

/**
 * Opt-in header telling the VEGA gateway which OpenRouter server tools
 * (https://openrouter.ai/docs/guides/features/server-tools) it may inject
 * into the `tools` array of chat completions / responses requests before
 * forwarding them upstream. Server tools are declared with the canonical
 * `openrouter:*` type spelling, which every API format accepts — including
 * the chat completions wire format VEGA sessions use — so neither the client
 * nor the Copilot runtime needs to know how to build or execute them:
 * OpenRouter runs the inner tool loop server-side and bills the usage
 * (`usage.server_tool_use_details`) to the request's application key, which
 * is the caller's own `sk-apivega-...` key.
 */
export const VEGA_SERVER_TOOLS_HEADERS: Record<string, string> = {
	'X-VEGA-Server-Tools': 'openrouter:web_search,openrouter:web_fetch',
};

/**
 * The VEGA protected resource. Under the VEGA product configuration the agent
 * host authenticates against `api.vega.chat` instead of VEGA IDE: the
 * `vega` authentication provider resolves a device-flow session whose access
 * token is the `sk-apivega-...` application key.
 */
export function vegaChatResource(): ProtectedResourceMetadata {
	return {
		resource: VEGA_API_BASE_URL,
		resource_name: 'VEGA',
		authorization_servers: [VEGA_AUTH_SERVER_URL],
		scopes_supported: ['api'],
		required: true,
	};
}

/**
 * The VEGA IDE protected resource for the given endpoints. Shared by the
 * endpoint service and tests so the resource identity is defined once.
 */
export function gitHubCopilotResource(endpoints: IGitHubEndpoints): ProtectedResourceMetadata {
	return {
		resource: endpoints.apiBaseUri,
		resource_name: 'VEGA IDE',
		authorization_servers: [endpoints.oauthServer],
		scopes_supported: ['read:user', 'user:email'],
		required: true,
	};
}

/** The GitHub repository protected resource for the given endpoints. */
export function gitHubRepoResource(endpoints: IGitHubEndpoints): ProtectedResourceMetadata {
	return {
		resource: `${endpoints.apiBaseUri}/repos`,
		resource_name: 'GitHub Repository',
		authorization_servers: [endpoints.oauthServer],
		scopes_supported: ['repo'],
		required: false,
	};
}
