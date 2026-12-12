# Суммаризатор по умолчанию выбирал флагманскую модель

## Проблема

Фоновые utility-запросы (заголовки размышлений, суммаризация чата, сообщения коммитов и т.п.) уходили на дорогую флагманскую модель `openai/gpt-6.3-astra` вместо маленькой дешёвой модели.

Серверные логи подтвердили: клиент сам отправлял `openai/gpt-6.3-astra` в запросах `POST /api/v1/chat/completions` (короткие ответы на 8–19 токенов, `User-Agent: GitHubCopilotChat/0.77.0`). Подмены модели на сервере не было: в `billing_holds` запрошенная модель (`model_id`) совпадает с оплаченной, статус `settled`, источник цены `authoritative`.

## Причина

Путь запроса: `ChatThinkingTitleService` → алиас `copilot-utility-small` → резолверы в расширении Copilot и в agent host. Конкретная модель за алиасом выбирается из каталога VEGA (`GET /api/v1/models`), где `openai/gpt-6.3-astra` стоит **первой записью**.

В обоих местах выбора utility-модели был последний резервный вариант «первая подходящая запись каталога»:

- расширение: `selectVegaUtilityModel` — `?? toolCapable[0] ?? chatModels[0]`;
- agent host: `markVegaFallbackModel` — `?? models.find(supportsTools) ?? models[0]`, плюс `?? models[0]` в `_resolveUtilityModel`.

Стоило списку предпочтительных маленьких моделей не совпасть с каталогом (модель отсутствует или у неё нет флага `tools`), как выбиралась первая запись каталога — флагман astra примерно в 80 раз дороже `gpt-6-luna`.

Исторически (до коммита от 8 декабря) баг был ещё жёстче: `capabilities.family` содержал полный id вида `openai/gpt-4o-mini`, поэтому поиск по семейству `gpt-4o-mini` всегда промахивался, а fallback помечал первую chat-модель каталога — ту же astra. Коммит от 8 декабря исправил семейство и добавил список предпочтительных моделей, коммит от 11 декабря добавил `gpt-6-luna` наверх списка, но резервный выбор первой записи каталога остался.

## Исправление

В обоих дублирующихся местах (расширение и agent host) сделано одинаково:

1. Список предпочтительных маленьких моделей расширен проверенными по живому каталогу кандидатами: `openai/gpt-5.4-nano`, `anthropic/claude-haiku-5.5`, `google/gemini-3.5-flash-lite`, `openai/gpt-5.4-mini`, `deepseek/deepseek-v4.1-flash` (все с поддержкой `tools` и эндпоинтом chat completions). `openai/gpt-6-luna` осталась первой.
2. Убран резервный выбор первой записи каталога. Если ни одной маленькой модели нет, выбор возвращает `undefined` / ничего не помечает, и utility-запрос завершается ошибкой (fail closed), а не молча тратит деньги на флагмане. Все вызывающие места уже обрабатывают эту ошибку: заголовки размышлений, суммаризатор и agent-host utility service имеют `catch`-обработчики.

Изменённые файлы:

- `extensions/copilot/src/platform/endpoint/common/vegaModelAdapter.ts` — `preferredUtilityModelIds`, `selectVegaUtilityModel`;
- `src/vs/platform/agentHost/node/shared/copilotApiService.ts` — `markVegaFallbackModel`, `_resolveUtilityModel`;
- `extensions/copilot/src/platform/endpoint/node/test/vegaModelAdapter.spec.ts` — обновлён тест на пропуск моделей без tools, добавлен регрессионный тест «каталог с astra первым не выбирается»;
- `src/vs/platform/agentHost/test/node/shared/copilotApiService.test.ts` — аналогично.

## Проверка

- `vegaModelAdapter.spec.ts`: 19/19 passed.
- `copilotApiService.test.ts` (полный файл): 154/154 passed.
- В папке `endpoint/node/test` один посторонний провал в `responsesApi.spec.ts` (ожидался бренд «VEGA IDE», получен «GitHub Copilot») — к этому изменению не относится.
- `oxlint` по изменённым файлам: только предсуществующие предупреждения, новых нет.

## Что проверить на машинах, где astra уже ходила в логах

- Дату сборки клиента: сборка до 8 декабря полностью объясняет поведение (старый баг с семейством и первой записью каталога).
- Настройку `chat.utilitySmallModel`: если там вручную выбран astra, это не баг, а пользовательский override.
