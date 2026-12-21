/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { expect, test, vi } from 'vitest';
import { commands, languages } from 'vscode';
import { IAuthenticationService } from '../../../platform/authentication/common/authentication';
import { IConfigurationService } from '../../../platform/configuration/common/configurationService';
import { IExperimentationService } from '../../../platform/telemetry/common/nullExperimentationService';
import { Event } from '../../../util/vs/base/common/event';
import { Disposable } from '../../../util/vs/base/common/lifecycle';
import { constObservable } from '../../../util/vs/base/common/observableInternal';
import { ICopilotInlineCompletionItemProviderService } from '../common/copilotInlineCompletionItemProviderService';
import { CompletionsCoreContribution } from './completionsCoreContribution';

vi.mock('vscode', () => ({
	commands: { executeCommand: vi.fn() },
	languages: { registerInlineCompletionItemProvider: vi.fn() },
}));
vi.mock('../../completions-core/vscode-node/completionsServiceBridges', () => ({ registerUnificationCommands: vi.fn() }));

test.each([
	{ sku: 'vega', enabled: true, registered: true },
	{ sku: 'vega', enabled: false, registered: false },
	{ sku: 'free', enabled: true, registered: false },
])('registers inline completions without unification for $sku when enabled=$enabled', ({ sku, enabled, registered }) => {
	vi.mocked(languages.registerInlineCompletionItemProvider).mockReset().mockReturnValue(Disposable.None);
	vi.mocked(commands.executeCommand).mockResolvedValue(undefined);
	const provider = {} as ReturnType<ICopilotInlineCompletionItemProviderService['getOrCreateProvider']>;
	const contribution = new CompletionsCoreContribution(
		{ getOrCreateProvider: () => provider } as ICopilotInlineCompletionItemProviderService,
		{
			getExperimentBasedConfigObservable: () => constObservable(false),
			getConfigObservable: () => constObservable(enabled),
		} as unknown as IConfigurationService,
		{} as IExperimentationService,
		{
			copilotToken: { sku, isNoAuthUser: false },
			onDidCopilotTokenChange: Event.None,
		} as unknown as IAuthenticationService,
	);
	try {
		expect(languages.registerInlineCompletionItemProvider).toHaveBeenCalledTimes(registered ? 1 : 0);
	} finally {
		contribution.dispose();
	}
});
