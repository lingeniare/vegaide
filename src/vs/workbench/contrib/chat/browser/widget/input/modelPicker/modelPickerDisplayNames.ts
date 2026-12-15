/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Removes the vendor prefix catalogues such as OpenRouter prepend to model
 * names, e.g. "Anthropic: Claude Sonnet" becomes "Claude Sonnet". Names that
 * have no such prefix are returned unchanged.
 */
export function stripModelVendorPrefix(name: string): string {
	const separator = name.indexOf(':');
	if (separator <= 0 || separator > 48) {
		return name;
	}
	const unprefixed = name.slice(separator + 1).trim();
	return unprefixed || name;
}
