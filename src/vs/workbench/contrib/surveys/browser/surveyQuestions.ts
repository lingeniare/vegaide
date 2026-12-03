/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize } from '../../../../nls.js';
import { ruLabel } from '../../../../platform/product/common/vegaBranding.js';

export const enum SurveyQuestionType {
	Segment = 'segment',
	Radio = 'radio',
}

export interface ISurveyOption {
	readonly id: string;
	readonly label: string;
}

interface ISurveyQuestionBase {
	readonly id: string;
	readonly label: string;
	readonly options: readonly ISurveyOption[];
	/** When true, the question must be answered before submission. */
	readonly required?: boolean;
	/**
	 * The telemetry field name this answer maps to in the `survey/submit` event.
	 * When set, the selected option ID (or numeric index if {@link asMeasurement} is true) is emitted under this key.
	 */
	readonly telemetryKey?: string;
	/** When true, the answer is logged as a numeric index into the options array (0-based) with `isMeasurement`. */
	readonly asMeasurement?: boolean;
}

export interface ISurveySegmentQuestion extends ISurveyQuestionBase {
	readonly type: SurveyQuestionType.Segment;
}

export interface ISurveyRadioQuestion extends ISurveyQuestionBase {
	readonly type: SurveyQuestionType.Radio;
	readonly columns?: number;
	/** When true, randomize all options except the final option. */
	readonly shuffleOptions?: boolean;
}

export type ISurveyQuestion = ISurveySegmentQuestion | ISurveyRadioQuestion;

export interface ISurveyDefinition {
	readonly id: string;
	readonly title: string;
	readonly description: string;
	readonly questions: readonly ISurveyQuestion[];
}

/**
 * Product-Market Fit survey for VEGA IDE.
 * Based on the Sean Ellis "very disappointed" test.
 */
export const CopilotPMFSurvey: ISurveyDefinition = {
	id: 'copilot-pmf',
	title: ruLabel(localize('survey.copilotPmf.title', "Help Us Improve VEGA IDE"), "Помогите нам улучшить ВЕГА IDE"),
	description: ruLabel(localize('survey.copilotPmf.description', "This short survey helps us understand how well Copilot fits into your workflow."), "Этот короткий опрос помогает нам понять, насколько Copilot вписывается в ваш рабочий процесс."),
	questions: [
		{
			type: SurveyQuestionType.Segment,
			id: 'disappointment',
			required: true,
			telemetryKey: 'score',
			asMeasurement: true,
			label: ruLabel(localize('survey.copilotPmf.q1', "How disappointed would you be if you could no longer use Copilot?"), "Насколько вы были бы разочарованы, если бы больше не могли пользоваться Copilot?"),
			options: [
				{ id: 'not-at-all', label: ruLabel(localize('survey.copilotPmf.q1.notAtAll', "Not at all"), "Нисколько") },
				{ id: 'slightly', label: ruLabel(localize('survey.copilotPmf.q1.slightly', "Slightly"), "Немного") },
				{ id: 'somewhat', label: ruLabel(localize('survey.copilotPmf.q1.somewhat', "Somewhat"), "Отчасти") },
				{ id: 'very', label: ruLabel(localize('survey.copilotPmf.q1.very', "Very"), "Сильно") },
				{ id: 'extremely', label: ruLabel(localize('survey.copilotPmf.q1.extremely', "Extremely"), "Крайне сильно") },
			],
		},
		{
			type: SurveyQuestionType.Radio,
			id: 'primary-benefit',
			telemetryKey: 'primaryBenefit',
			label: ruLabel(localize('survey.copilotPmf.q2', "What has Copilot helped you with most recently?"), "С чем Copilot помог вам в последнее время?"),
			columns: 2,
			shuffleOptions: true,
			options: [
				{ id: 'shipping-faster', label: ruLabel(localize('survey.copilotPmf.q2.shippingFaster', "Shipping changes faster"), "Быстрее выпускать изменения") },
				{ id: 'getting-unstuck', label: ruLabel(localize('survey.copilotPmf.q2.gettingUnstuck', "Getting unstuck on bugs"), "Выходить из затруднений с ошибками") },
				{ id: 'multi-file', label: ruLabel(localize('survey.copilotPmf.q2.multiFile', "Making multi-file changes"), "Вносить изменения в несколько файлов") },
				{ id: 'automating', label: ruLabel(localize('survey.copilotPmf.q2.automating', "Automating repetitive work"), "Автоматизировать рутинную работу") },
				{ id: 'understanding', label: ruLabel(localize('survey.copilotPmf.q2.understanding', "Understanding the codebase"), "Понимать кодовую базу") },
				{ id: 'planning', label: ruLabel(localize('survey.copilotPmf.q2.planning', "Planning an approach"), "Планировать подход") },
				{ id: 'reviewing', label: ruLabel(localize('survey.copilotPmf.q2.reviewing', "Improving or reviewing code"), "Улучшать или проверять код") },
				{ id: 'no-clear-value', label: ruLabel(localize('survey.copilotPmf.q2.noClearValue', "I haven't gotten clear value yet"), "Я пока не вижу явной пользы") },
				{ id: 'other', label: ruLabel(localize('survey.copilotPmf.q2.other', "None of the above"), "Ничего из перечисленного") },
			],
		},
		{
			type: SurveyQuestionType.Radio,
			id: 'primary-friction',
			telemetryKey: 'primaryFriction',
			label: ruLabel(localize('survey.copilotPmf.q3', "What most gets in your way?"), "Что больше всего вам мешает?"),
			columns: 2,
			shuffleOptions: true,
			options: [
				{ id: 'trust', label: ruLabel(localize('survey.copilotPmf.q3.trust', "Output is hard to trust"), "Сложно доверять результату") },
				{ id: 'context', label: ruLabel(localize('survey.copilotPmf.q3.context', "Missing repo or project context"), "Не хватает контекста репозитория или проекта") },
				{ id: 'bigger-tasks', label: ruLabel(localize('survey.copilotPmf.q3.biggerTasks', "Struggles with bigger tasks"), "Трудности с большими задачами") },
				{ id: 'reviewing-time', label: ruLabel(localize('survey.copilotPmf.q3.reviewingTime', "Too much time reviewing"), "Слишком много времени уходит на проверку") },
				{ id: 'steering', label: ruLabel(localize('survey.copilotPmf.q3.steering', "Too much steering needed"), "Слишком много ручного управления") },
				{ id: 'slow', label: ruLabel(localize('survey.copilotPmf.q3.slow', "Too slow / breaks flow"), "Слишком медленно / сбивает поток работы") },
				{ id: 'setup', label: ruLabel(localize('survey.copilotPmf.q3.setup', "Setup or integrations are hard"), "Сложная настройка или интеграции") },
				{ id: 'security', label: ruLabel(localize('survey.copilotPmf.q3.security', "Security or permissions friction"), "Проблемы с безопасностью или разрешениями") },
				{ id: 'cost', label: ruLabel(localize('survey.copilotPmf.q3.cost', "Limits, cost, or billing"), "Лимиты, стоимость или оплата") },
				{ id: 'other', label: ruLabel(localize('survey.copilotPmf.q3.other', "None of the above"), "Ничего из перечисленного") },
			],
		},
		{
			type: SurveyQuestionType.Segment,
			id: 'programming-experience',
			telemetryKey: 'programmingExperience',
			asMeasurement: true,
			label: ruLabel(localize('survey.copilotPmf.q4', "How long have you been programming?"), "Как долго вы занимаетесь программированием?"),
			options: [
				{ id: 'less-than-3', label: ruLabel(localize('survey.copilotPmf.q4.lessThan3', "<3 yr"), "Менее 3 лет") },
				{ id: '3-to-5', label: ruLabel(localize('survey.copilotPmf.q4.3to5', "3-5 yr"), "3-5 лет") },
				{ id: '6-to-9', label: ruLabel(localize('survey.copilotPmf.q4.6to9', "6-9 yr"), "6-9 лет") },
				{ id: '10-to-19', label: ruLabel(localize('survey.copilotPmf.q4.10to19', "10-19 yr"), "10-19 лет") },
				{ id: '20-plus', label: ruLabel(localize('survey.copilotPmf.q4.20plus', "20+ yr"), "20+ лет") },
			],
		},
	],
};
