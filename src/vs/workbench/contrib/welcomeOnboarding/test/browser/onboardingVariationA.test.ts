/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import sinon from 'sinon';
import { $ } from '../../../../../base/browser/dom.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { DeferredPromise } from '../../../../../base/common/async.js';
import { toDisposable } from '../../../../../base/common/lifecycle.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { TestConfigurationService } from '../../../../../platform/configuration/test/common/testConfigurationService.js';
import { IDefaultAccountService } from '../../../../../platform/defaultAccount/common/defaultAccount.js';
import { IExtensionGalleryService, IExtensionManagementService } from '../../../../../platform/extensionManagement/common/extensionManagement.js';
import { ILayoutService } from '../../../../../platform/layout/browser/layoutService.js';
import { INotification, INotificationService } from '../../../../../platform/notification/common/notification.js';
import product from '../../../../../platform/product/common/product.js';
import { TestNotificationService } from '../../../../../platform/notification/test/common/testNotificationService.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { NullTelemetryService } from '../../../../../platform/telemetry/common/telemetryUtils.js';
import { ColorThemeData } from '../../../../services/themes/common/colorThemeData.js';
import { IWorkbenchThemeService } from '../../../../services/themes/common/workbenchThemeService.js';
import { workbenchInstantiationService } from '../../../../test/browser/workbenchTestServices.js';
import { OnboardingVariationA } from '../../browser/onboardingVariationA.js';

suite('OnboardingVariationA', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();
	teardown(() => sinon.restore());

	function createOnboarding(configuration = new TestConfigurationService(), settingsUrl?: string, signIn: sinon.SinonStub = sinon.stub().resolves(null)) {
		const container = mainWindow.document.body.appendChild($('div'));
		store.add(toDisposable(() => container.remove()));
		store.add(configuration.onDidChangeConfigurationEmitter);
		const instantiationService = workbenchInstantiationService(undefined, store);
		instantiationService.stub(ILayoutService, { activeContainer: container });
		instantiationService.stub(IWorkbenchThemeService, { getColorTheme: () => ColorThemeData.createLoadedEmptyTheme('test', '') });
		instantiationService.stub(IExtensionGalleryService, {});
		instantiationService.stub(IExtensionManagementService, {});
		instantiationService.stub(IDefaultAccountService, { resolveGitHubUrl: () => settingsUrl, signIn });
		instantiationService.stub(IConfigurationService, configuration);
		const logged: string[] = [];
		instantiationService.stub(ITelemetryService, {
			...NullTelemetryService,
			publicLog2: (name: string, data?: object) => {
				const event: Partial<Record<'action' | 'argument' | 'installResult' | 'provider', string>> = { ...data };
				if (name === 'welcomeOnboarding.actionExecuted') {
					logged.push(`action ${event.action}${event.argument ? ` ${event.argument}` : ''}`);
				} else if (name === 'commandCenter.chatInstall') {
					logged.push(`install ${event.installResult} ${event.provider}`);
				}
			},
		});
		const notifications: INotification['message'][] = [];
		instantiationService.stub(INotificationService, new class extends TestNotificationService {
			override notify(notification: INotification) {
				notifications.push(notification.message);
				return super.notify(notification);
			}
		}());
		const commandInvoked = new DeferredPromise<void>();
		const executeCommand = sinon.stub().callsFake(async () => {
			await commandInvoked.complete();
			return false;
		});
		instantiationService.stub(ICommandService, { executeCommand });
		const onboarding = store.add(instantiationService.createInstance(OnboardingVariationA));
		onboarding.show();
		return { onboarding, container, executeCommand, commandInvoked: commandInvoked.p, logged, notifications, signIn };
	}

	test('sign-in step offers only the VEGA provider', () => {
		const { container } = createOnboarding();
		const providerName = product.defaultChatAgent?.provider.default.name;

		assert.strictEqual(container.querySelector('.onboarding-a-signin-title')?.textContent, 'Welcome to VEGA IDE');
		assert.strictEqual(container.querySelector('.onboarding-a-signin-subtitle')?.textContent, `Sign in to use ${providerName}.`);

		const buttons = Array.from(container.querySelectorAll<HTMLElement>('.onboarding-a-signin-actions button'));
		assert.deepStrictEqual(buttons.map(button => button.getAttribute('aria-label')), ['Sign in with VEGA']);
	});

	test('VEGA button runs the default account sign-in and triggers chat setup', async () => {
		const signIn = sinon.stub().resolves({});
		const { container, executeCommand, commandInvoked } = createOnboarding(undefined, undefined, signIn);

		const button = container.querySelector<HTMLElement>('.onboarding-a-signin-actions button[aria-label="Sign in with VEGA"]');
		assert.ok(button);
		button.click();
		await commandInvoked;

		assert.ok(signIn.calledOnce);
		assert.strictEqual(executeCommand.firstCall.args[0], 'workbench.action.chat.triggerSetup');
	});
});
