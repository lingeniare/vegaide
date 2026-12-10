/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Color } from '../../../../../../../base/common/color.js';
import { localize } from '../../../../../../../nls.js';
import { darken, registerColor } from '../../../../../../../platform/theme/common/colorRegistry.js';
import { menuBackground } from '../../../../../../../platform/theme/common/colors/menuColors.js';
import { editorWidgetBorder } from '../../../../../../../platform/theme/common/colors/editorColors.js';

export const chatModelPickerHeaderBackground = registerColor(
	'chat.modelPickerHeaderBackground',
	{ dark: darken(menuBackground, 0.04), light: darken(menuBackground, 0.025), hcDark: menuBackground, hcLight: menuBackground },
	localize('chat.modelPickerHeaderBackground', "Background color of the model picker's header."));

export const chatModelPickerHeaderBorder = registerColor(
	'chat.modelPickerHeaderBorder',
	editorWidgetBorder,
	localize('chat.modelPickerHeaderBorder', "Border color of the model picker's header."));

// The VEGA IDE brand gradient, from mint to purple, drawn as the badge's border.
// High contrast themes drop it, so the badge takes the contrast border instead.

export const chatFusionBadgeGradientStart = registerColor(
	'chat.fusionBadgeGradientStart',
	{ dark: '#94f6ed', light: '#94f6ed', hcDark: Color.transparent, hcLight: Color.transparent },
	localize('chat.fusionBadgeGradientStart', "Start color of the gradient border of the Copilot Fusion badge (discount or Recommended) in the model picker."));

export const chatFusionBadgeGradientEnd = registerColor(
	'chat.fusionBadgeGradientEnd',
	{ dark: '#a685f3', light: '#a685f3', hcDark: Color.transparent, hcLight: Color.transparent },
	localize('chat.fusionBadgeGradientEnd', "End color of the gradient border of the Copilot Fusion badge (discount or Recommended) in the model picker."));
