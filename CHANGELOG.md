# Changelog

Все значимые изменения VEGA IDE. Формат основан на [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/),
версионирование — [SemVer](https://semver.org/lang/ru/).

## [1.151.2] — 2026-12-28

Патч-релиз **VEGA IDE 1.151.2** с исправлением блокирующей ошибки отправки сообщений,
появившейся после синхронизации с upstream/main в 1.151.1.

### Исправлено (баг-фикс)

- **`Error: (sendFailed) Canceled` у всех моделей разных провайдеров.** После слияния
  upstream-коммита `18f8238d25d5` (Next Action Prediction) сверка GitHub-токена
  (`_queueGitHubReconcile` / `_reconcileSessionGitHubToken` в Agent Host) запускалась
  при каждой регистрации и подключении SDK-сессии Copilot. Для сессий с ключом VEGA
  (`sk-apivega-...`) ключ передаётся в runtime через конфиг провайдера
  (`inference.providers` / `bearerToken`, без GitHub-авторизации), поэтому
  `wrapper.githubToken` (`heldGitHubToken`) всегда оставался `undefined` и не
  совпадал с ключом VEGA. Сверка вызывала `updateGitHubCredentials`, который
  намеренно отклоняет ключи VEGA (`{ success: false }` — сигнал перезапустить клиент
  для применения нового ключа). В результате каждая открытая сессия вызывала
  перезапуск всего `CopilotClient`, рвала повторяющиеся попытки восстановления
  (restore loop) и обрывала `sendMessage`/`changeModel` ошибкой `Canceled`
  (`(sendFailed) Canceled`) — не работали ни модели шлюза VEGA (OpenAI, Anthropic,
  Google, Moonshot и др.), ни BYOK-модели на этом же агент-хосте.
  Теперь `_reconcileSessionGitHubToken` для ключей VEGA (`isVegaApiKey`) сравнивает
  ключ из credentials запуска сессии (`launchCredentialToken`) с текущим ключом и
  перезапускает клиент только при реальной смене или появлении ключа, которого не
  было при запуске. Поведение GitHub-токенов не изменилось.
- **Remote SSH.** Linux x64 сервер (`ssh-latest`) пересобран из этого же коммита,
  поэтому удалённый Agent Host на SSH-хостах также получает исправление. Новый
  коммит клиента обеспечивает установку сервера в новый каталог `bin/<commit>`
  даже там, где ранее уже стоял сервер `4e382ce4` от 1.151.1.

### Проверено

- Регрессионные тесты `copilotAgent.test.ts` для запуска сессии с VEGA-ключом без
  перезапусков и ротации VEGA-ключа ровно одним перезапуском клиента (до исправления
  воспроизводили `error: Canceled` и 6 перезапусков клиента).
- Наборы unit-тестов `copilotAgentSession` (1903), `copilotGitHubCredentials`,
  `copilotSessionLauncher` и `agentSideEffects` (643) — все зелёные.

## [1.151.1] — 2026-12-24

Комбинированный релиз **VEGA IDE 1.151.1** на базе Microsoft VS Code **1.151/1.151.1**.
Включает изменения стабильных VS Code 1.150–1.151 и security-релиз 1.151.1, а также
собственные доработки VEGA IDE, накопленные после 1.152.1: Auto Router по умолчанию,
цены из каталога VEGA, новые иконки провайдеров, модель автодополнения и синхронизацию
с upstream/main.

### Microsoft VS Code 1.151 и 1.151.1

Ключевое из release notes Microsoft
[1.151](https://code.visualstudio.com/updates/v1_151):

- **Agents и Sessions.** GitHub Environments — GA (общая машина разработки для продолжения
  агентских сессий с другого устройства); Automations (Preview) на GitHub Environments и
  запуск scheduled automations без подключённого клиента (`chat.automations.runInBackground`);
  «Mark All as Done» для quick chats; computer use и port forwarding в cloud sessions (Preview).
- **Новые сценарии агентов.** Apple container для Dev Containers на Apple silicon (эксперимент,
  macOS 26+); custom agent handoffs в Agent Host (эксперимент,
  `chat.agentHost.handoffs.enabled`); programmatic tool calling (preview,
  `chat.copilot.programmaticToolCalling.enabled`, инструмент `run_program`);
  image generation в Copilot — GA.
- **Markdown и редактор.** Вставка таблиц, code blocks и Mermaid-диаграмм из gutter
  Markdown-редактора (`markdown.editor.insertActions.enabled`); редактирование Mermaid
  flowchart прямо в редакторе (эксперимент, `markdown-mermaid.interactiveEditing.enabled`);
  открытие ссылок в боковой или модальный редактор (Alt+click / middle-click);
  Rust-WebAssembly diff (`@vscode/diff`) по умолчанию; agent-assisted testing из
  Test Explorer («Add to Chat», «Fix Test Failure»).
- **Отладка.** In-browser remote debugging (`edge://inspect`/`chrome://inspect`) и снижение
  накладных расходов на старт отладчика (~45%).
- **Платформы.** Прекращена поддержка macOS Ventura/Sonoma и 32-bit ARM Linux (armhf),
  последняя версия для них — VS Code 1.150. Local harness объявлен устаревшим (удаление в феврале 2027).
- **Security-релиз 1.151.1.** Восстановительный релиз с патченным Electron и исправлением
  CVE-2026-143945 (Node.js JSON parse, декабрь 2026); кандидатных issue-фич в нём нет.

### VEGA IDE

- **Auto Router — модель по умолчанию для новых чатов.** VEGA IDE выбирает `openrouter/auto`
  (`Auto Router`) как chat-default: `VEGA_DEFAULT_CHAT_MODEL_ID`, `is_chat_default` для
  Auto Router в каталоге и Agent Host (`markVegaFallbackModel`), declared default для
  `ChatAgentLocation.Chat` в Agent Host model provider (только для VEGA-провайдера).
  Маленькая utility-модель остаётся `is_chat_fallback`, но больше не занимает слот
  chat-default при наличии Auto Router. Сохранённый выбор `z-ai/glm-5.3-flash` автоматически
  мигрируется на `openrouter/auto` (в storage и черновике нового чата); явно выбранные
  BYOK-модели не затрагиваются.
- **Цены моделей из каталога VEGA.** Единый источник — `GET /api/v1/models?include_pricing=1`
  с `vega_pricing` (рубли и доллары за 1M токенов, cached/cache write, image, image input,
  audio input/output, per-request/per-image fee). Общий модуль `vegaModelPricing.ts`
  (`parseVegaPricing`, `toVegaTokenPrices`, `toVegaPricingView`) используют model picker,
  Agent Host (`copilotApiService`) и Copilot extension. Model picker кэширует каталог
  5 минут по key id и валюте, дедуплицирует in-flight-запросы, повторяет 429/5xx с
  `Retry-After`/экспоненциальной задержкой (до 2 попыток), таймаут 15 с и сбрасывает кэш
  при смене/выходе VEGA-сессии. При `vega_pricing: null` показывается «Цена недоступна»
  вместо подмены ценой базовой модели или нулём. В карточке модели добавлены строки
  Image input, Audio input, Audio output. Agent Host берёт цены и стоимость генераций
  (`vegaGenerationCostUsd`, `vegaModelPricing`) из того же кэшированного каталога.
- **Автодополнение VEGA.** Модель inline-подсказок переведена с `openrouter/free` на
  `thinkingmachines/inkling-2-mini` (`VEGA_COMPLETION_MODEL_ID`); для неё отключается
  reasoning, чтобы уложиться в короткий бюджет completions.
- **Иконки провайдеров моделей.** Расширен набор vendor-иконок LobeHub (amazon, aws, baidu,
  doubao, fireworks, gemma, hunyuan, ibm, inclusionai, ling, morph, nova, perceptron,
  primeintellect, reflection, reka, relace, tencent, thinkingmachines, typesafeai, upstage,
  wenxin, cognitivecomputations, elorian, kt, motiftechnologies, nexagi, particleai, prismml,
  radixark, recursive, writer и др.); карта vendor-префиксов → иконки получила брендовые
  overrides (ERNIE, gemma, nova, hunyuan, kimi, grok, ling и др.) и OpenRouter для
  auto/router/free-моделей; неизвестный vendor больше не заимствует чужой бренд.
  Описания — в `MODEL-PROVIDER-ICONS.md` и обновлённом `connect-app.md`.
- **Синхронизация с upstream/main.** 439 коммитов после прошлого обновления: Electron 45.8.2,
  Copilot SDK, обновлённые `@vscode/sqlite3`, `@vscode/codicons` и `@vscode/proxy-agent`;
  перенесены доработки форка (вход VEGA, каталог/цены, автодополнение, серверный
  web-search/fetch, русская локализация и брендинг), исправлены merge-регрессии в чате,
  model picker, Agent Host и тестах.
- **Проверено.** `pnpm run build-fast --client-only`, клиентские unit-тесты (207),
  copilot vitest `vegaModelAdapter` (21), тесты Auto Router, `valid-layers-check` и
  oxlint по изменённым файлам.

## [1.152.1] — 2026-12-22

Синхронизация кодовой базы с `upstream/main` (439 коммитов после прошлого обновления,
включая Electron 45.8.2, Copilot SDK, обновлённые `@vscode/sqlite3`, `@vscode/codicons`
и `@vscode/proxy-agent`). Наши доработки перенесены поверх: вход VEGA, каталог и цены
моделей, автодополнение, серверный web-search/fetch, русская локализация и брендинг.
Исправлены конфликты в чате, model picker, Agent Host и тестах после слияния.

## [1.152.0] — 2026-12-16

Обновление кодовой базы до **Microsoft VS Code 1.152.0-dev** (`upstream/main` после
стабильного выпуска 1.151). Релиз включает изменения стабильных VS Code **1.150** и
**1.151**, первые post-1.151 исправления upstream, а также серию собственных улучшений
VEGA IDE: точную стоимость генераций, автодополнение через VEGA, серверные web-инструменты,
remote BYOK, переработанный выбор модели и обновлённую русскую локализацию.

### Обновление базы VS Code 1.150–1.151

Ключевое из release notes Microsoft
[1.150](https://code.visualstudio.com/updates/v1_150) и
[1.151](https://code.visualstudio.com/updates/v1_151):

- **Agents и Sessions.** Экспериментальные multi-root sessions и reusable workspaces;
  фильтрация, commit/discard изменений и создание worktree по репозиториям; продолжение
  активных агентских сессий после перезапуска VS Code; QR/веб/mobile handoff для сессий;
  пометка сессий, которым нужен ответ пользователя; контекст debug-сессии в чате;
  sandbox profiles и поддержка SHA-256 Git-репозиториев.
- **Remote agents.** BYOK-модели и model routers клиента становятся доступны удалённым
  agent host'ам (SSH, WSL, dev tunnel) через direct endpoints; удалённые хосты получают
  только публично достижимые HTTPS endpoints и не хранят ключи на диске.
- **GitHub Environments и Automations.** GitHub Environments переведены в GA;
  добавлены предпросмотр Automations, управление автоматизациями на удалённом host и
  запуск scheduled automations без подключённого клиента.
- **Новые сценарии агентов.** Computer use и port forwarding в cloud sessions,
  Apple container для Dev Containers на Apple silicon (эксперимент), custom agent
  handoffs в Agent Host (эксперимент), programmatic tool calling (preview) и GA
  image generation в Copilot.
- **Markdown и редактор.** Быстрая вставка таблиц, code blocks и Mermaid-диаграмм из
  Markdown gutter; экспериментальное прямое редактирование Mermaid flowchart; множество
  исправлений редактора, терминала, SCM, Explorer, webview, доступности и работы на Linux.
- **Post-1.151 upstream.** Дополнительно включены ранние исправления ветки 1.152:
  улучшения reconnect/reconnect budget Agent Host, session command approval,
  производительность Keep All, защита Explorer от oversized directories, исправления
  git/SCM/debug UI и другие изменения upstream-main по коммит включительно.

### VEGA IDE

- **Точная стоимость генераций VEGA.** Agent Host считывает `usage.cost` непосредственно
  из ответа `api.vega.chat` на chat completion и суммирует реальную стоимость OpenRouter
  по generation id для каждого хода. Показ «Total cost» в статистике ответа больше не
  зависит от экспериментального multiplier-поля SDK; endpoint `/generation` используется
  только как ограниченный fallback из-за eventual consistency.
- **Utility-модель больше не выбирает флагмана.** Для суммаризации, заголовков размышлений
  и других фоновых запросов используется список маленьких tool-capable моделей (`gpt-6-luna`,
  `gpt-5.4-nano`, `claude-haiku-5.5`, `gemini-3.5-flash-lite` и т.п.). Если подходящей
  маленькой модели нет, выбор завершается ошибкой fail closed вместо молчаливого
  переключения на первую — потенциально в десятки раз более дорогую — модель каталога.
- **Автодополнение кода через VEGA.** Добавлен `vegaCompletionsAdapter`, преобразующий
  запросы inline completions в вызовы VEGA. При наличии `openrouter/free` в каталоге
  регистрируется скрытая completions-модель; настройка
  `github.copilot.completions.vega.enabled` включена по умолчанию.
- **Серверный веб-поиск и fetch.** Запросы к VEGA помечаются
  `X-VEGA-Server-Tools: openrouter:web_search,openrouter:web_fetch`, чтобы gateway мог
  делегировать web search/fetch серверным инструментам OpenRouter вместо локальной
  реализации в клиенте.
- **Язык ответа.** Агентские prompt'ы теперь требуют отвечать на языке пользовательского
  сообщения; локаль интерфейса используется только как fallback, поэтому русский UI не
  заставляет модель отвечать по-русски на английский запрос.
- **Remote BYOK.** Добавлен client-side BYOK LM bridge в Agent Host protocol для SSH/WSL
  и remote agent host'ов; регистрация моделей и повторное использование bridge учитывают
  удалённый host. Устаревшее предупреждение о недоступности remote BYOK удалено.
- **Выбор модели.** Обновлены tabs/card UI, trailing indicator и кнопка закрытия фильтра;
  добавлены читаемые display names и набор vendor-иконок LobeHub (OpenAI, Anthropic,
  Google, DeepSeek, Qwen, Kimi, MiniMax, Xiaomi, Zhipu и др.); уточнены состояния загрузки,
  router details и отображение цен.
- **Copilot/Claude/Codex session metadata.** В session state и response stats передаются
  usage/cost данные для отображения стоимости в чате; Claude proxy и Codex agent получили
  сопутствующие исправления подсчёта и обработки usage.
- **Вход и API VEGA.** Улучшены device-flow sign-in, повторные запросы и обработка ошибок
  `api.vega.chat`; сетевые вызовы получили timeout'ы, чтобы TCP-connect/blackhole не
  выглядел как завершившийся или зависший вход.
- **Русская локализация.** Существенно расширены `ru.main.i18n.overlay.json`, upstream
  Russian strings и `extensions/copilot/l10n/bundle.l10n.ru.json` для fork-specific
  интерфейсов chat, sessions, agentHost, onboarding и model picker.
- **Шрифты.** Editor font metrics пересчитываются после загрузки webfont'ов, поэтому
  Google Sans Code не оставляет неправильную ширину символов и ломающиеся outline/border
  измерения после первого рендера.
- **Open VSX и расширения.** Исправлены сценарии установки/проверки расширений и
  checksum handling встроенных компонентов; удалён внутренний `vscode-pr-pinger` fixture.
- **Ссылки и лицензия.** Пользовательские ссылки, EULA и trusted domains переведены с
  `vega.codes` на `getmyaio.io`; добавлено проектное описание update channel и release-site.
- **Remote SSH.** Исправлена бинарная нормализация VSIX языкового пакета (`*.vsix`
  помечены binary в `.gitattributes`), из-за которой checksum ломал публикацию сервера.
  Клиент скачивает rolling `ssh-latest`; сборка также сохраняет per-commit fallback
  `ssh-<commit>`. Несовпадение commit клиента и сервера теперь логируется как warning,
  а не блокирует подключение.
- **Onboarding.** Начальный экран упрощён и переведён на актуальный VEGA sign-in flow;
  устаревшие вариации и неиспользуемые стили удалены.

### Безопасность и зависимости

- Обновлены зависимости по critical/high Dependabot alerts: `tar` 8.0.2, `semver` 7.8.6,
  `undici` 7.30.5, `ws` 8.23.1, `zod` 4.6.7, `braces` 3.0.3, `postcss` 8.5.34,
  `decode-uri-component` 0.5.1, `cross-spawn` 7.1.2, `body-parser` 2.4.0,
  `proxy-addr` 2.0.8, `@modelcontextprotocol/sdk` 1.32.2, Claude Agent SDK 0.3.348.
- Emmet переведён на promise-based `image-size` 2.x; CLI обновлён до Rust `zip` 9.x
  с адаптацией `zipper.rs`.
- Осознанно оставлены upstream-aligned исключения без безопасного фикса в этой кодовой
  базе: `@azure/msal-node` 5.x (custom loopback API удалён в 7.x), zod 3 внутри upstream
  Copilot extension, git-форк `russh`, build-time `extract-zip` для trusted archives.
- Базовый Copilot SDK обновлён до `2.0.13-preview.4`, Copilot runtime — до `1.0.126-4`;
  package manager — pnpm 12.26.0.

### Проверено

- `pnpm run compile` — 0 ошибок (клиент + расширение Copilot).

## [1.149.1] — 2026-12-08

Патч-релиз поверх **VEGA IDE 1.149.0**: исправления интеграции с VEGA/OpenRouter,
публикации Remote SSH-сервера и отображения цен в выборе модели.

### Исправлено

- **Каталог моделей VEGA.** Поле `endpoints` ответа `/api/v1/models` теперь считается
  авторитетным: в интерактивный выбор попадают только текстовые модели с
  `/api/v1/chat/completions`. Batch-only, image/video и extraction-модели больше не
  появляются как чат-модели. Embeddings регистрируются только при наличии подходящей
  строки каталога с `/api/v1/embeddings`.
- **Параметры запросов.** Список `supported_parameters` применяется при сборке запроса:
  корректно выбираются `max_tokens`/`max_completion_tokens`, отсекаются неподдерживаемые
  sampling- и tool-параметры, а лимит output tokens ограничивается данными каталога и
  `per_request_limits`. Это устраняет ошибки HTTP 400 у провайдеров, которые отклоняют
  неизвестные поля, включая завышенный лимит MiniMax M4.
- **Reasoning.** Учитываются опубликованные каталогом уровни `reasoning_effort` и их
  default; для OpenRouter-провайдеров reasoning из tool-call ходов возвращается в
  provider-native полях (`reasoning_content`/`reasoning`), а не в проприетарном формате CAPI.
- **Copilot Auto скрыт для VEGA.** Псевдомодель Auto требует CAPI `/auto`, которого нет
  у OpenRouter-совместимого шлюза VEGA; вместо гарантированного 404 используется обычная
  модель по умолчанию. Внутренняя utility-модель выбирается детерминированно среди маленьких
  tool-capable моделей, а не по порядку строк каталога.
- **Agent Host.** VEGA-модели передают в Copilot runtime реальные capabilities
  (vision, tool calls, reasoning effort), регистрируются по vendor-prefix'ам и сохраняют
  правильный behavior id для суффиксных идентификаторов. При пустом списке интерактивных
  моделей VEGA больше не подставляется нерабочий Auto.
- **Ошибки API.** HTML-страницы 404 от gateway заменяются понятным сообщением об отсутствии
  API endpoint вместо вывода сырой разметки в чат и журналы.
- **Цены в выборе модели.** Каталог `/pricing` больше не читается постранично целиком:
  цены запрашиваются точечно для показанных моделей (`model`/`search`), обновляются при
  смене списка моделей и не зависят от первых десяти страниц полного каталога.
- **Copilot Free signup.** Если у текущего chat provider нет signup endpoint, поток завершается
  как unsupported без попытки POST в пустой URL.
- **Remote SSH.** Добавлена публикация Linux x64 remote extension host в GitHub Releases
  по тегу `ssh-<commit>`; встроенный Open Remote SSH получает патч, который определяет commit
  в dev-запуске и скачивает сервер ровно того же коммита, что и клиент.

### Сборка

- Workflow **VEGA IDE SSH server** запускается для `damaged-dolphin` и версионных тегов,
  проверяет glibc-требования и публикует `vegaide-reh-linux-x64.tar.gz`.
- Скачивание встроенных расширений стало воспроизводимее: стейджинг Open Remote SSH
  патчится и переиспользуется без потери изменений.

### Проверено

- `pnpm run compile` — 0 ошибок (клиент + расширение Copilot).
- `vitest` расширения copilot по изменённым endpoint/fetch-областям — 86/86.
- `scripts\test.bat` по затронутым областям — 461 passing, 1 pending
  (`copilotApiService`, `copilotSessionLauncher`, `modelPickerVegaPricing`, `chatEntitlementService`).

## [1.149.0] — 2026-12-07

Обновление базы до **Microsoft VS Code 1.149.0** через `upstream/release/1.148` и
`upstream/release/1.149`. Подробности об upstream-изменениях: release notes VS Code
[1.148](https://code.visualstudio.com/updates/v1_148) и
[1.149](https://code.visualstudio.com/updates/v1_149).

### Обновление до VS Code 1.148–1.149

- Обновления Agents и Sessions: Inbox, draft requests, Send Later, управление сессиями
  и интеграция с Copilot Agent Host.
- HTML preview и нативные визуальные ответы агентов, улучшения Integrated Browser.
- Улучшения терминала, поиска, webview service worker, редактора и встроенных расширений.
- Обновления Model Routers, model picker и BYOK-инфраструктуры upstream.

### VEGA IDE

- Исправлены welcome/sign-in тексты и русская локализация бренда VEGA IDE.
- Исправлена сборка Windows: значок баннера Agents использует актуальную иконку приложения.
- Добавлены облачный dictation backend VEGA и вкладка VEGA в выборе модели.
- Выполнен порт VEGA BYOK-интеграции на multi-provider архитектуру Copilot SDK 2.x.
- Усилены проверки checksum встроенных расширений и воспроизводимость `export-policy-data`.
- Исправления Agent Host, MCP permissions, HTML preview, terminal cwd trust,
  chat session index, Quick Open memory и webview cache из пост-merge серии.

## [1.147.0] — 2026-11-23

Обновление базы до **Microsoft VS Code 1.147.0** (ветка `upstream/release/1.147`, тег `1.147.0`,
коммит `8a14f0cc1b0`).

### Обновление до VS Code 1.147

Ключевое из [release notes 1.147](https://code.visualstudio.com/updates/v1_147):

- **Агент-сессии**
  - Send Later (эксп.) — отложенная отправка запросов и follow-up'ов по расписанию из окна Agents.
  - Draft requests (эксп.) — несколько неотправленных запросов с собственным контекстом и конфигурацией,
    переживают перезапуск.
  - Шаринг удалённых окружений как GitHub Environments — поднять сессии SSH/WSL/Dev Tunnel с другого
    устройства.
  - Сохранение чат-сессий при пересборке Dev Container (эксп., state volume).
  - Inbox mode: подтверждение (acknowledge) сессий, фильтры по workspace и окружению.
- **Агенты**
  - Model routers (эксп.) — YAML-роутеры в `~/.agents/model-routers/` выбирают модель под тип задачи.
  - HTML-превью и нативные визуалы (отчёты, мокапы, графики) прямо в ответах агента.
  - Automations и настраиваемые assisted permissions — свои правила, что безопасно, а что требует
    одобрения.
  - Панель Details можно переставлять вокруг редактора (эксп.); информация о расширениях в окне Agents.
- **Чат** — скриншоты других приложений как вложения (эксп.), захват и разметка изображений,
  inline attachment pills (эксп.).
- **MCP** — Skills over MCP.
- **Интеграция браузера (preview)** — агенты управляют браузером (Browser Use), превью удалённых
  HTML-файлов без копирования, открытие не-localhost ссылок, отключение димминга.
- **Песочница** — повтор действия с обновлёнными разрешениями внутри sandbox.
- **Редактор** — настройка скруглений и отступов панелей, connected panel tabs (эксп.),
  редактирование Markdown-таблиц по ячейкам, сворачиваемые details-секции.
- **Enterprise** — Claude и Codex рядом с managed settings; регулярные выражения в правилах
  managed shell permissions.
- **Устаревает** — десктоп на macOS Ventura/Sonoma и 32-bit ARM Linux; Local harness будет удалён
  в феврале 2027.

### VEGA IDE

- **OpenRouter-атрибуция для всех запросов к api.vega.chat.** Заголовки `HTTP-Referer:
  https://api.vega.chat`, `X-OpenRouter-Title: VEGA`, `X-OpenRouter-Categories: general-chat`
  объявлены один раз как `VEGA_ATTRIBUTION_HEADERS` в каждом пакете и теперь применяются везде:
  `vega-authentication`, расширение `copilot` (fetch и WebSocket через `FetcherService`), agent host
  (`CopilotApiService`, `ProviderConfig.headers` Copilot SDK) и загрузка каталога `/pricing` в
  workbench.
- **`isVegaApiKey` стал type guard** (`token is string`) — после проверки ключ доступен компилятору
  как `string` без повторных проверок.
- **Адаптация к API upstream 1.147** — обновлена сигнатура `getChatSetupDialogButtons` в фикстуре
  `sessionsSignInDialog`.
- **Тесты**: новые `vegaAttributionHeaders.spec.ts` (copilot, vitest) и кейсы атрибуции в
  `copilotApiService`/`copilotGitHubCredentials` (agentHost); `chatSetup` ожидает единственный
  провайдер `vega` в диалоге входа — социальные кнопки не показываются независимо от результата
  Microsoft sign-in пробы.

### Проверено

- `pnpm run compile` — 0 ошибок (клиент + расширение Copilot).
- `scripts\test.bat` по затронутым областям — 220 тестов зелёные (copilotApiService,
  copilotGitHubCredentials, githubEndpoints, chatSetup, modelPickerVegaPricing,
  onboardingVariationA, defaultThemeColors, account.contribution).
- `vitest` расширения copilot — 14/14 (vegaAttributionHeaders, vega, vegaModelAdapter).

## [1.146.0] — 2026-11-15

Первый публичный релиз VEGA IDE на базе **Microsoft VS Code 1.146.0** (ветка `release/1.146`, коммит `69047191fc4`).

### Обновление до VS Code 1.146

Полный merge ветки `upstream/release/1.146` в форк: 1447 коммитов, 3271 изменённый файл,
48 конфликтов разрешено вручную (product.json, package.json, agentHost, модель-пикер, чат/сессии).

Ключевое из [release notes 1.146](https://code.visualstudio.com/updates/v1_146):

- **Agents**
  - Inbox mode для сессий (эксп.) — единый список сессий, требующих внимания, с отложкой и сноузом.
  - Inline actions в списке сессий (эксп.) — исправление проверок и ответы на комментарии прямо из строки.
  - Chat windows (preview) — чат в отдельном окне, перетаскивание частей, вкладок и терминала.
  - Управление расширениями прямо из окна Agents (эксп.) — установка и удаление без переключения на редактор.
  - Сравнение моделей (preview): судья и синтезатор без workspace, поддержка Copilot Fusion, запуск оценок агентом.
  - Canvases (preview): права для canvas-расширений, восстановление холстов без повторного запроса.
  - Agent Host теперь работает в виртуальных репозиториях.
- **Chat**
  - Продолжение сессии GitHub Copilot CLI прямо в IDE (эксп. команда `/code`).
  - Настраиваемый шорткат фоновой отправки сообщения.
- **MCP**
  - Skills over MCP (preview, SEP-2640) — MCP-серверы могут отдавать навыки модели.
- **Безопасность и корпоративная среда**
  - Более гранулярные запросы разрешений: по умолчанию — конкретные домены, команды и каталоги.
  - Маскирование переменных окружения в песочнице (`chat.agent.sandbox.credentials.envVars`).
  - Индикатор «(sandbox enabled)» в поле ввода чата.
  - Корпоративные прокси (PAC и Kerberos) для агент-сессий.
  - `communication.support.url` — свои ссылки «Contact Admin» при блокировках политиками.
  - `strictPluginOnlyCustomization` теперь блокирует и standalone canvas-расширения.
- **Редактор и доступность**
  - Mermaid 12 (новые типы диаграмм, обновлённый авто-лейаут).
  - Копирование `file://`-адреса локального HTML в Integrated Browser.
  - Видимый фокус клавиатуры на странице Welcome.
- **Устаревает**
  - Local harness объявлен устаревшим и будет удалён в феврале 2027 (Copilot harness — с 1.143).

### VEGA IDE

- **Брендинг.** Продукт называется VEGA IDE во всех пользовательских строках: окно, диалоги входа,
  категории команд, названия выходных каналов. Технические идентификаторы (`github.copilot*`,
  `provider.id: 'vega'`, пути `~/.vegaide`) сохранены.
- **Только VEGA-вход.** Знак входа в аккаунт выполняет device flow (RFC 8628) через `api.vega.chat`;
  расширение `vega-authentication` заменяет GitHub-аутентификацию в чате.
- **Agent Host работает с VEGA API.** Ключ `sk-apivega-…` распознаётся по `isVegaApiKey`, запросы идут
  в `https://api.vega.chat/api/v1`, список моделей нормализуется из формата OpenRouter, GitHub-ресурсы
  остаются без credential (репозитории/PR в VEGA не работают — это осознанное ограничение).
- **Своя модель подписки в модель-пикере** (`modelPickerVegaPricing`): цены и тарифы VEGA.
- **Темы VEGA Dark и VEGA Light** — собственные цветовые схемы, включены по умолчанию
  (акценты переопределяют унаследованные синие).
- **Google Sans** — шрифт по умолчанию, встроен в сборку (включая markdown и notebooks).
- **Русский язык по умолчанию.** Встроенный языковой пакет `MS-CEINTL.vscode-language-pack-ru`,
  `defaultLocale: "ru"`, брендинг переводится через `ruLabel` / `withRuBrandNames`.
- **Open VSX** как источник расширений; `linkProtectionTrustedDomains` для api.vega.chat, getmyaio.io,
  context7.com, deepwiki.com.
- **Своя лицензия.** EULA VEGA IDE (`getmyaio.io/offer`) вместо MIT; `ThirdPartyNotices` обновлён.
- **Иконка приложения** — растр `vegaide.png` (терминальное окно на тёмном скруглённом квадрате)
  во всех потребителях: workbench, title bar, onboarding, задачи Windows, веб-манифест.

### Сборка и репозиторий

- Миграция на **pnpm 12.16.0** (следствие перехода upstream 1.146): `package-lock.json` удалены,
  `overrides` / `allowBuilds` перенесены в `pnpm-workspace.yaml`, инструкции `AGENTS.md` обновлены.
- Требуется **Node.js 24.22.1** (`.nvmrc`); сборка идёт через fnm.
- Исправлен конфликт импортов в `chatContinueInAction.ts` (после удаления форком экшена
  «Continue Chat in…» остались неиспользуемые импорты от upstream).

### Проверено

- `pnpm run typecheck-client` — 0 ошибок.
- `pnpm run compile` — 0 ошибок (клиент + расширение Copilot).
- `pnpm run valid-layers-check`, ESLint по изменённым файлам — ок.

[1.151.1]: https://github.com/lingeniare/vegaide/releases/tag/v1.151.1
[1.152.0]: https://github.com/lingeniare/vegaide/releases/tag/v1.152.0
[1.149.1]: https://github.com/lingeniare/vegaide/releases/tag/v1.149.1
[1.149.0]: https://github.com/lingeniare/vegaide/releases/tag/v1.149.0
[1.147.0]: https://github.com/lingeniare/vegaide/releases/tag/v1.147.0
[1.146.0]: https://github.com/lingeniare/vegaide/releases/tag/v1.146.0
