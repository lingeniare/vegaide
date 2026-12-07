# Команды запуска, сборки и тестирования VEGA IDE

# удобная отладка: production layout, но без minification/mangling
corepack pnpm run gulp vscode-win32-x64

# minified + private-fields mangling, как в конечной сборке
corepack pnpm run gulp vscode-win32-x64-min

$runDir = Join-Path $env:TEMP ("vegaide-packaged-debug-" + [DateTime]::Now.ToString("yyyyMMdd-HHmmss"))
$app = "C:\project\VSCode-win32-x64\VEGA IDE.exe"

$launchArgs = @(
    "--user-data-dir=$runDir\user-data",
    "--extensions-dir=$runDir\extensions",
    "--shared-data-dir=$runDir\shared-data",
    "--remote-debugging-port=9222",
    "--inspect=9229",
    "--inspect-extensions=9230",
    "--inspect-agenthost=9231"
)

& $app @launchArgs


Все команды выполняются из корня репозитория, если не указано иное. Для Windows приведены `.bat`/PowerShell-варианты; для macOS/Linux обычно используются одноимённые `.sh` скрипты и прямые слэши.

## 1. Подготовка окружения

Требования: Node.js версии из `.nvmrc` (сейчас `24.22.1`), pnpm `12.16.0`, Python и C++ Build Tools.

На этой Windows-машине `node`/`pnpm` могут отсутствовать в `PATH`. В PowerShell перед работой выполните:

```powershell
$env:PATH = "$env:APPDATA\fnm\node-versions\v24.22.1\installation;$env:PATH"
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = "0"
```

В `cmd.exe`:

```bat
set PATH=%APPDATA%\fnm\node-versions\v24.22.1\installation;%PATH%
set COREPACK_ENABLE_DOWNLOAD_PROMPT=0
```

Если используется `fnm`, можно вместо этого активировать версию через него:

```powershell
fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
fnm use
```

Установка зависимостей:

```bat
pnpm install
```

На Windows для node-gyp может понадобиться явно указать рабочий Python:

```bat
set PYTHON=C:\Users\<user>\AppData\Local\Programs\Python\Python312\python.exe
pnpm install
```

В PowerShell:

```powershell
$env:PYTHON = "C:\Users\<user>\AppData\Local\Programs\Python\Python312\python.exe"
pnpm install
```

Важно: зависимости устанавливаются только через `pnpm`, не через `npm install` или `yarn`.

## 2. Запуск приложения из исходников

### Обычный desktop dev-запуск

Windows:

```bat
scripts\code.bat
```

macOS/Linux:

```bash
./scripts/code.sh
```

Открыть конкретную папку или файл:

```bat
scripts\code.bat C:\path\to\workspace
scripts\code.bat C:\path\to\file.txt
```

Перед запуском скрипт автоматически выполняет prelaunch: скачивает Electron при необходимости, проверяет/собирает output и встроенные расширения. Чтобы пропустить prelaunch (только если output точно актуален):

```bat
set VSCODE_SKIP_PRELAUNCH=1
scripts\code.bat
```

PowerShell:

```powershell
$env:VSCODE_SKIP_PRELAUNCH = "1"
.\scripts\code.bat
```

Специальный режим управления встроенными расширениями:

```bat
scripts\code.bat --builtin
```

### Dev CLI

Windows:

```bat
scripts\code-cli.bat
```

macOS/Linux:

```bash
./scripts/code-cli.sh
```

Скрипт запускает Electron в режиме Node (`ELECTRON_RUN_AS_NODE=1`) и выполняет `out\cli.js` / `out/cli.js`.

### Web workbench без server backend

Windows:

```bat
scripts\code-web.bat
```

macOS/Linux:

```bash
./scripts/code-web.sh
```

Полезные варианты:

```bat
scripts\code-web.bat --help
scripts\code-web.bat --host localhost --port 8080
scripts\code-web.bat .
scripts\code-web.bat --playground
scripts\code-web.bat --browserType none
```

`.` открывает текущую папку как workspace, `--playground` добавляет web-playground extension. Корневой `pnpm run web` является устаревшей заглушкой и только печатает подсказку использовать `scripts/code-server` или `scripts/code-web`.

### Server mode

Windows:

```bat
scripts\code-server.bat
```

macOS/Linux:

```bash
./scripts/code-server.sh
```

Серверный запуск использует dev-конфигурацию и при необходимости скачивает Node для remote-сервера.

### Sessions Web

macOS/Linux:

```bash
./scripts/code-sessions-web.sh
./scripts/code-sessions-web.sh --host localhost --port 8081
./scripts/code-sessions-web.sh --no-open
./scripts/code-sessions-web.sh --skip-welcome
./scripts/code-sessions-web.sh --mock
./scripts/code-sessions-web.sh --mobile
```

На Windows можно запустить внутренний сервер напрямую после сборки:

```bat
node scripts\code-sessions-web.js --host localhost --port 8081
```

### Standalone Agent Host

После сборки (`out\vs\platform\agentHost\node\agentHostServerMain.js` должен существовать):

```bat
node scripts\code-agent-host.js
node scripts\code-agent-host.js --help
node scripts\code-agent-host.js --port 8081
node scripts\code-agent-host.js --host 0.0.0.0 --port 8081
node scripts\code-agent-host.js --enable-mock-agent
node scripts\code-agent-host.js --without-connection-token
node scripts\code-agent-host.js --log trace
```

macOS/Linux:

```bash
./scripts/code-agent-host.sh
```

### Component Explorer Server для component fixtures

Команда из workspace task `Component Explorer Server`:

```bat
pnpm exec component-explorer serve -p .\test\componentFixtures\component-explorer.json -vv --kill-if-running
```

После старта сервера можно использовать component-explorer MCP/tools или Playwright screenshot tests из `test\componentFixtures\playwright`.

### Изолированный запуск для UI-автоматизации и отладки

В репозитории есть launcher `.agents\skills\launch\scripts\launch.ps1` (Windows) и `.agents/skills/launch/scripts/launch.sh` (macOS/Linux). Он создаёт временный профиль, выделяет свободные порты CDP/Debugger и печатает JSON с параметрами запуска.

Windows PowerShell:

```powershell
$launch = "C:\project\vegaide\.agents\skills\launch\scripts\launch.ps1"
& $launch --session-title "Manual test"
& $launch --agents --session-title "Manual test"
& $launch --skip-prelaunch
& $launch --clone-extensions
& $launch --full
& $launch --disable-workspace-trust
& $launch --source-user-data-dir C:\path\to\profile
& $launch --repo C:\project\vegaide
```

Если политика выполнения мешает:

```powershell
powershell -ExecutionPolicy Bypass -File .agents\skills\launch\scripts\launch.ps1 --session-title "Manual test"
```

macOS/Linux:

```bash
.agents/skills/launch/scripts/launch.sh --session-title "Manual test"
.agents/skills/launch/scripts/launch.sh --agents --session-title "Manual test"
```

### Запуск собранного desktop-приложения

После Windows packaging-сборки приложение обычно находится в соседней папке `..\VSCode-win32-x64`. Имя exe берётся из `product.json nameShort` — для этого продукта `VEGA IDE.exe`:

```bat
"..\VSCode-win32-x64\VEGA IDE.exe"
```

Путь может отличаться, если сборка выполнялась в другом расположении или для другой архитектуры.

### Production-like debug-запуск локально

Обычный `scripts\code.bat` не подходит для проверки production-поведения: он ставит `VSCODE_DEV=1`, запускает loose files из `out\` и всегда даёт английский UI. Для отладки в режиме, максимально близком к приложению после сборки, используйте packaged desktop bundle.

Рекомендуемый debug-вариант — неминимизированный bundle: production layout, bundled NLS/локализация, встроенные расширения и `product.json` с commit/date, но без minification и private-fields mangling:

```bat
pnpm run gulp vscode-win32-x64
```

Для максимально точного release runtime (minified + mangled) используйте:

```bat
pnpm run gulp vscode-win32-x64-min
```

Обе задачи пишут результат в одну и ту же папку `..\VSCode-win32-x64`, поэтому последняя сборка перезаписывает предыдущую. Локально в этой папке сохраняются linked sourcemaps (`*.js.map`) — их достаточно для отладки даже minified bundle. Не запускайте packaging из shell с выставленными `CI`, `BUILD_ARTIFACTSTAGINGDIRECTORY` или `GITHUB_WORKSPACE`, если нужны локальные sourcemaps: в CI-режиме они удаляются или переписываются на CDN. Для Windows packaging `signtool.exe` всё ещё нужен в `PATH` (см. раздел пакетных сборок).

`vscode-win32-x64-min-ci`/`vscode-win32-x64-ci` только переупаковывают уже существующий `out-vscode*` и не пересобирают изменённые исходники.

Raw bundle из `..\VSCode-win32-x64` достаточно близок для UI, локализации, расширений и agent runtime, но не воспроизводит install-specific поведение: `product.json target=user/system` подставляется только при сборке Inno installer, плюс отличаются update/file-association/mutex аспекты. Для багов установки или обновления собирайте и устанавливайте `vscode-win32-x64-user-setup`/`system-setup` (см. раздел пакетных сборок).

Запуск с изолированным свежим профилем и debug-портами из PowerShell:

```powershell
$runDir = Join-Path $env:TEMP ("vegaide-packaged-debug-" + [DateTime]::Now.ToString("yyyyMMdd-HHmmss"))
$app = "C:\project\VSCode-win32-x64\VEGA IDE.exe"
$launchArgs = @(
    "--user-data-dir=$runDir\user-data",
    "--extensions-dir=$runDir\extensions",
    "--shared-data-dir=$runDir\shared-data",
    "--remote-debugging-port=9222",
    "--inspect=9229",
    "--inspect-extensions=9230",
    "--inspect-agenthost=9231"
)
& $app @launchArgs
```

Назначение портов: `9222` — renderer/CDP для Chrome DevTools или Playwright, `9229` — Electron main Node inspector, `9230` — extension host, `9231` — Agent Host. Если порт занят, выберите другой свободный. Для остановки на старте extension host/Agent Host замените соответствующие флаги на `--inspect-brk-extensions=9230` и `--inspect-brk-agenthost=9231`.

Такой timestamped `$runDir` даёт чистый first-run каждый раз, что важно для проверки русской локализации по умолчанию. Если нужно сохранить sign-in/настройки между запусками, используйте фиксированную папку вместо timestamped.

## 3. Сборка и пересборка

### Полная dev-сборка

```bat
pnpm run compile
```

Это запускает параллельно:

```bat
pnpm run compile-client
pnpm run compile-copilot
```

Отдельно:

```bat
pnpm run compile-client
pnpm -C extensions\copilot run compile
```

`compile` занимает заметно больше времени, но type-checking/client build нужен для холодного старта, после смены ветки или больших изменений.

### Быстрая сборка для итераций и тестов

Только клиентские источники `src/`:

```bat
pnpm run build-fast --client-only
```

Клиент + расширение Copilot/необходимые outputs:

```bat
pnpm run build-fast
```

Важно: fast build в основном транспилирует и не заменяет полноценный typecheck. Для широких типовых изменений используйте `pnpm run compile` или точечные typecheck-команды ниже.

Только встроенные расширения и media:

```bat
pnpm run build-fast-extensions
```

Полная чистая клиентская транспиляция:

```bat
pnpm run transpile-client
```

### Watch-режимы

Полный watch клиента, расширений и Copilot:

```bat
pnpm run watch
```

Watch без typecheck-слоя клиента:

```bat
pnpm run watch-transpile
```

Отдельные watch-команды:

```bat
pnpm run watch-client
pnpm run watch-client-transpile
pnpm run watch-extensions
pnpm run watch-copilot
pnpm run watch-web
pnpm run watch-cli
```

Фоновые/deemon-варианты:

```bat
pnpm run watchd
pnpm run watch-webd
pnpm run watch-clientd
pnpm run watch-client-transpiled
pnpm run watch-extensionsd
pnpm run watch-copilotd
```

Остановка/перезапуск deemon:

```bat
pnpm run kill-watchd
pnpm run kill-watch-webd
pnpm run kill-watch-clientd
pnpm run kill-watch-client-transpiled
pnpm run kill-watch-extensionsd
pnpm run kill-watch-copilotd
pnpm run restart-watchd
pnpm run restart-watch-webd
```

### Web, CLI и mobile outputs

```bat
pnpm run compile-web
pnpm run watch-web
pnpm run compile-cli
pnpm run watch-cli
pnpm run bundle-dev-tunnels-web
pnpm run bundle-mobile
```

### Build-output встроенных расширений

Для packaging/CI output используется отдельная команда:

```bat
pnpm run compile-extensions-build
```

Она отличается от dev-команды `pnpm run gulp compile-extensions` тем, что собирает расширения в `.build/extensions` для упаковки.

### Electron и встроенные расширения

Скачать/обновить Electron для dev-запуска:

```bat
pnpm run electron
```

Скачать встроенные расширения, включая языковой пакет:

```bat
pnpm run download-builtin-extensions
```

CG-вариант загрузки:

```bat
pnpm run download-builtin-extensions-cg
```

## 4. Пакетные сборки

Общая форма:

```bat
pnpm run gulp <task>
```

Для Windows packaging `signtool.exe` из Windows SDK должен быть в `PATH`, например:

```bat
set PATH=C:\Program Files (x86)\Windows Kits\10\bin\<sdk-version>\x64;%PATH%
```

### Windows desktop bundle и installer

Полная сборка win32-x64 в соседнюю папку `..\VSCode-win32-x64`:

```bat
pnpm run gulp vscode-win32-x64-min
```

Инкрементальная пересборка пакета при уже существующем bundle/output:

```bat
pnpm run gulp vscode-win32-x64-min-ci
```

Подготовить Inno updater:

```bat
pnpm run gulp vscode-win32-x64-inno-updater
```

User installer:

```bat
pnpm run gulp vscode-win32-x64-user-setup
```

System installer:

```bat
pnpm run gulp vscode-win32-x64-system-setup
```

Обычная последовательность локального installer build:

```bat
pnpm run gulp vscode-win32-x64-min
pnpm run gulp vscode-win32-x64-inno-updater
pnpm run gulp vscode-win32-x64-user-setup
```

Результат Inno Setup: `.build\win32-x64\user-setup\VSCodeSetup.exe` или соответствующая папка `system-setup`.

ARM64 варианты:

```bat
pnpm run gulp vscode-win32-arm64-min
pnpm run gulp vscode-win32-arm64-min-ci
pnpm run gulp vscode-win32-arm64-inno-updater
pnpm run gulp vscode-win32-arm64-user-setup
pnpm run gulp vscode-win32-arm64-system-setup
```

### Desktop bundles для других платформ

Полные задачи генерируются по шаблону `vscode-<platform>-<arch>-min` и `vscode-<platform>-<arch>-min-ci`:

```bat
pnpm run gulp vscode-win32-x64-min
pnpm run gulp vscode-win32-arm64-min
pnpm run gulp vscode-darwin-x64-min
pnpm run gulp vscode-darwin-arm64-min
pnpm run gulp vscode-linux-x64-min
pnpm run gulp vscode-linux-armhf-min
pnpm run gulp vscode-linux-arm64-min
```

Неминимизированные variants существуют без `-min`, например:

```bat
pnpm run gulp vscode-win32-x64
pnpm run gulp vscode-linux-x64
```

На текущей host-платформе также доступны короткие alias-задачи:

```bat
pnpm run gulp vscode
pnpm run gulp vscode-min
```

### Linux deb/rpm/snap

Задачи для каждой архитектуры (`x64`, `armhf`, `arm64`) имеют вид:

```bash
pnpm run gulp vscode-linux-x64-prepare-deb
pnpm run gulp vscode-linux-x64-build-deb
pnpm run gulp vscode-linux-x64-prepare-rpm
pnpm run gulp vscode-linux-x64-build-rpm
pnpm run gulp vscode-linux-x64-prepare-snap
pnpm run gulp vscode-linux-x64-build-snap
```

Обычно сначала нужен соответствующий Linux bundle `vscode-linux-<arch>-min`.

### Remote server / REH bundles

Шаблоны задач:

```bat
pnpm run gulp vscode-reh-<platform>-<arch>
pnpm run gulp vscode-reh-<platform>-<arch>-min
pnpm run gulp vscode-reh-web-<platform>-<arch>
pnpm run gulp vscode-reh-web-<platform>-<arch>-min
```

Примеры:

```bat
pnpm run gulp vscode-reh-win32-x64-min
pnpm run gulp vscode-reh-linux-x64-min
pnpm run gulp vscode-reh-linux-alpine-min
pnpm run gulp vscode-reh-web-linux-x64-min
```

Поддерживаемые server targets в `build/gulpfile.reh.ts`: `win32-x64`, `win32-arm64`, `darwin-x64`, `darwin-arm64`, `linux-x64`, `linux-arm64`, `alpine-arm64`, `linux-alpine` (legacy naming).

Скачать Node для текущей платформы или конкретной цели:

```bat
pnpm run gulp node
pnpm run gulp node-win32-x64
pnpm run gulp node-linux-x64
```

### Web bundle

```bat
pnpm run gulp vscode-web
pnpm run gulp vscode-web-min
pnpm run gulp vscode-web-ci
pnpm run gulp vscode-web-min-ci
```

### CI-style core build

```bat
pnpm run gulp core-ci-pr
pnpm run gulp core-ci
```

Обертки из `package.json`:

```bat
pnpm run core-ci-pr
pnpm run core-ci
```

`core-ci-pr` останавливается на `out-build` для PR CI, а `core-ci` дополнительно собирает минимизированные desktop/server bundles.

## 5. Юнит-тесты

Не используйте голый `pnpm test`: в корневом `package.json` это намеренная заглушка, которая печатает подсказку и завершается ошибкой. Запускайте конкретные scripts из разделов ниже.

### Electron unit tests из `src/vs`

Windows:

```bat
scripts\test.bat
```

macOS/Linux:

```bash
./scripts/test.sh
```

Важно: тесты работают против скомпилированного `out/`. Перед ними обычно нужно:

```bat
pnpm run build-fast --client-only
```

Запуск конкретного файла можно передать positional-аргументом:

```bat
scripts\test.bat src\vs\editor\test\common\model\model.test.ts
```

Или явно через `--run`:

```bat
scripts\test.bat --run src\vs\editor\test\common\model\model.test.ts
```

Несколько файлов:

```bat
scripts\test.bat --run src\vs\editor\test\common\model\model.test.ts --run src\vs\editor\test\common\core\range.test.ts
```

Фильтр по имени теста/suite:

```bat
scripts\test.bat --grep "should split lines"
scripts\test.bat --run src\vs\editor\test\common\model\model.test.ts --grep "should split lines"
```

Алиасы grep: `-g` и `-f`.

Запуск файлов по glob против скомпилированного `.js` output:

```bat
scripts\test.bat --runGlob "**/editor/test/**/*.test.js"
```

Алиасы: `--glob`, `--runGrep`.

Coverage:

```bat
scripts\test.bat --run src\vs\editor\test\common\model\model.test.ts --coverage
```

Timeout:

```bat
scripts\test.bat --run src\vs\editor\test\common\model\model.test.ts --timeout 10000
```

Parallel workers:

```bat
scripts\test.bat --workers 4
scripts\test.bat --workers 4 --runList .build\affected-tests.txt
```

Изолированный запуск каждого файла:

```bat
scripts\test.bat --isolate --run src\vs\sessions\contrib\chatWindow\test\browser\chatEditor.test.ts
scripts\test.bat --isolate --workers 4 --runList .build\affected-tests.txt
```

### Node unit tests

```bat
pnpm run test-node
```

Можно передавать аргументы runner-у, например workers:

```bat
pnpm run test-node --workers 4
```

### Browser unit tests

Первый запуск с установкой браузеров Playwright:

```bat
pnpm run test-browser
```

Без установки браузеров:

```bat
pnpm run test-browser-no-install
```

Пример с выбором браузера и workers:

```bat
pnpm run test-browser --browser chromium --workers 4
```

### Build tooling tests

```bat
pnpm run test-build-scripts
```

Эквивалент:

```bat
pnpm -C build run test
```

### Mobile tests

```bat
pnpm run test-mobile
```

### Extension test runner из корня

```bat
pnpm run test-extension
```

Это тонкая обертка над `vscode-test`; конкретная конфигурация находится в `.vscode-test.js`.

### Documentation/release tests

Windows:

```bat
scripts\test-documentation.bat
```

macOS/Linux:

```bash
./scripts/test-documentation.sh
```

Скрипт запускает `*.releaseTest.js` через обычный unit-test runner и предназначен для проверки актуальной документации/endgame-сценариев.

### Component fixture screenshot tests

Из корня репозитория:

```bat
pnpm -C test\componentFixtures\playwright test
pnpm -C test\componentFixtures\playwright run test:headed
pnpm -C test\componentFixtures\playwright run test:debug
```

Или из папки `test\componentFixtures\playwright`:

```bat
pnpm test
pnpm run test:headed
pnpm run test:debug
```

## 6. Integration tests

Integration tests делятся на node.js integration tests (`*.integrationTest.ts` под `src/`) и extension host tests в `extensions/`.

Windows:

```bat
scripts\test-integration.bat
```

macOS/Linux:

```bash
./scripts/test-integration.sh
```

Без фильтров выполняются все node.js integration tests и все extension host suites. Agent Host E2E в эту команду не входит.

### Node integration tests

Один файл:

```bat
scripts\test-integration.bat --run src\vs\workbench\services\search\test\node\search.integrationTest.ts
```

Glob по compiled `.js` paths:

```bat
scripts\test-integration.bat --runGlob "**/workbench/**/*.integrationTest.js"
```

Фильтр по имени теста:

```bat
scripts\test-integration.bat --grep "TextSearchProvider"
```

Комбинация файла и grep:

```bat
scripts\test-integration.bat --run src\vs\workbench\services\search\test\node\search.integrationTest.ts --grep "should search"
```

Использовать `out-build` вместо `out`:

```bat
scripts\test-integration.bat --build
```

Только node integration tests:

```bat
scripts\test-integration.bat --only-node-tests
```

CI-style rerun failed files:

```bat
scripts\test-integration.bat --only-node-tests --rerun-failed-files 2
```

### Extension host suites

Только extension host tests:

```bat
scripts\test-integration.bat --only-extension-host-tests
```

Один suite:

```bat
scripts\test-integration.bat --suite git
```

Несколько suites:

```bat
scripts\test-integration.bat --suite "git,typescript,emmet"
```

Grep внутри suite:

```bat
scripts\test-integration.bat --suite api-folder --grep "should open"
```

Доступные suites: `api-folder`, `api-workspace`, `colorize`, `terminal-suggest`, `typescript`, `markdown`, `emmet`, `git`, `git-base`, `ipynb`, `notebook-renderers`, `configuration-editing`, `github-authentication`, `copilot`, `css`, `html`, `json`.

На macOS/Linux extension host suites можно параллелить:

```bash
INTEGRATION_TEST_PARALLEL=2 ./scripts/test-integration.sh --only-extension-host-tests
```

Справка:

```bat
scripts\test-integration.bat --help
```

### Remote integration tests

Windows:

```bat
scripts\test-remote-integration.bat
```

macOS/Linux:

```bash
./scripts/test-remote-integration.sh
```

### Web integration tests

Windows:

```bat
scripts\test-web-integration.bat
```

macOS/Linux:

```bash
./scripts/test-web-integration.sh
```

## 7. Agent Host E2E tests

Основная команда:

```bat
scripts\test-agent-host-e2e.bat
```

Или через `package.json`:

```bat
pnpm run test-agent-host-e2e
```

macOS/Linux:

```bash
./scripts/test-agent-host-e2e.sh
```

Опции:

```bat
scripts\test-agent-host-e2e.bat --help
scripts\test-agent-host-e2e.bat --jobs 4
scripts\test-agent-host-e2e.bat --runList .build\affected-agent-host-tests.txt
scripts\test-agent-host-e2e.bat --shard 1/3
scripts\test-agent-host-e2e.bat --grep "permission"
scripts\test-agent-host-e2e.bat --build
```

PR-профиль вместо полного:

```bat
set AGENT_HOST_TEST_PROFILE=pr
pnpm run test-agent-host-e2e
```

PowerShell:

```powershell
$env:AGENT_HOST_TEST_PROFILE = "pr"
pnpm run test-agent-host-e2e
```

Coverage:

```bat
pnpm run test-agent-host-e2e-coverage
```

Пропуск suite через env:

```bat
set VSCODE_SKIP_AGENT_HOST_E2E=1
scripts\test-agent-host-e2e.bat
```

## 8. Smoke tests

Smoke tests находятся в `test/smoke/` и гоняют полноценное приложение end-to-end.

Компиляция smoke tests + запуск Electron smoke tests из исходников:

```bat
pnpm run smoketest
```

Запуск уже скомпилированных smoke tests:

```bat
pnpm run smoketest-no-compile
```

Фильтр по suite/test title:

```bat
pnpm run smoketest -g "Agents Window"
pnpm run smoketest -g "Terminal"
```

Tracing и screenshots при падениях:

```bat
pnpm run smoketest-no-compile --tracing
pnpm run smoketest -g "Agents Window" --tracing
```

Против packaged build:

```bat
pnpm run smoketest-no-compile --build "C:\path\to\VSCode-win32-x64"
```

Web smoke tests:

```bat
pnpm run smoketest --web --browser chromium
pnpm run smoketest --web --browser webkit --headless
```

Remote smoke tests:

```bat
pnpm run smoketest --remote
```

Sharding:

```bat
pnpm run smoketest-no-compile --shard 1/3
pnpm run smoketest-no-compile --shard 2/3
pnpm run smoketest-no-compile --shard 3/3
```

Verbose driver logging:

```bat
pnpm run smoketest --verbose
```

Разработка smoke tests:

```bat
cd test\smoke
pnpm run compile
pnpm run watch
```

## 9. Дополнительные test runners

### UI scenario runner с записью evidence

Scenario runner используется для одноразового воспроизведения UI-багов и записи видео/screenshots/trace/report. Это не замена smoke tests.

Подготовка:

```bat
pnpm install
pnpm -C test\scenario run compile
```

Для подписанного видео нужны `ffmpeg` и `ffprobe` в `PATH`. На Windows:

```bat
winget install Gyan.FFmpeg
```

Запуск сценария:

```bat
node test\scenario\out\runScenario.js <scenario.cjs>
```

Варианты target:

```bat
node test\scenario\out\runScenario.js <scenario.cjs> --dev
node test\scenario\out\runScenario.js <scenario.cjs> --build "C:\path\to\installed\app"
node test\scenario\out\runScenario.js <scenario.cjs> --web --headless
```

Без флагов runner ищет установленный VS Code Insiders, затем Stable. Для проверки неопубликованных изменений используйте `--dev` и актуальный `pnpm run build-fast`. Evidence пишется в `.build\vscode-playwright-mcp\evidence\<run-id>`.

Перерендерить captions для уже существующего run:

```bat
node test\scenario\out\renderEvidenceChapters.js <run-dir>
```

### Monaco Editor smoke tests

Из корня репозитория:

```bat
pnpm -C test\monaco run compile
pnpm -C test\monaco run bundle-webpack
pnpm -C test\monaco test
pnpm -C test\monaco run esm-check
```

Или из `test\monaco`:

```bat
pnpm run compile
pnpm run bundle-webpack
pnpm test
pnpm run esm-check
```

### Release sanity tests

Sanity tests проверяют опубликованные или artifact-backed сборки на целевых ОС. Многие сценарии платформо-зависимы, поэтому используйте `-g`/`-f` для фильтрации.

Подготовка:

```bat
pnpm -C test\sanity run compile
```

Windows runner через wrapper:

```bat
test\sanity\scripts\run-win32.cmd --commit <commit> --quality insider -g "cli*"
```

Прямой запуск runner после compile:

```bat
node test\sanity\out\index.js --commit <commit> --quality insider -g "cli*"
node test\sanity\out\index.js --commit <commit> --quality stable --no-headless --verbose
node test\sanity\out\index.js --commit <commit> --quality insider --artifacts-dir C:\path\to\artifacts -g "win32.*x64"
```

macOS/Linux wrappers:

```bash
bash test/sanity/scripts/run-macOS.sh --commit <commit> --quality insider -g "cli*"
bash test/sanity/scripts/run-ubuntu.sh --commit <commit> --quality insider -g "cli*"
bash test/sanity/scripts/run-docker.sh --container ubuntu-24 --arch amd64 --commit <commit> --quality insider -g "linux.*x64"
```

Linux Copilot shim checks, безопасные source-only/temp-path варианты:

```bash
cd test/sanity
pnpm run compile
pnpm run test-copilot-shim-rendering
pnpm run test-copilot-shim-helper
```

Полные package lifecycle suites:

```bash
pnpm run test-copilot-shim --fixtures ./artifacts/copilot-shim-fixtures/copilot-shim-fixtures.json --format deb --grep 'DEB (K[1-9]|OSS|warns)'
pnpm run test-copilot-shim --fixtures ./artifacts/copilot-shim-fixtures/copilot-shim-fixtures.json --format rpm --grep 'RPM (K[1-9]|OSS|warns)'
```

Эти package lifecycle suites запускайте только в специально подготовленном disposable Linux container/VM через `test/sanity/scripts/run-copilot-shim-container.sh`; они намеренно проверяют системное состояние пакетов и не предназначены для обычной dev-машины.

## 10. Тесты расширения Copilot

Из корня репозитория:

```bat
pnpm -C extensions\copilot run compile
pnpm -C extensions\copilot run typecheck
pnpm -C extensions\copilot run test:unit
pnpm -C extensions\copilot run test:extension
pnpm -C extensions\copilot run test:sanity
```

Все test scripts расширения разом:

```bat
pnpm -C extensions\copilot test
```

Напрямую Vitest:

```bat
pnpm -C extensions\copilot exec vitest --run
pnpm -C extensions\copilot run vitest
```

Benchmarks:

```bat
pnpm -C extensions\copilot run bench
```

Prompt/completions-core tests:

```bat
pnpm -C extensions\copilot run test:prompt
pnpm -C extensions\copilot run test:completions-core
```

Simulation commands после сборки extension:

```bat
pnpm -C extensions\copilot run simulate
pnpm -C extensions\copilot run simulate-require-cache
pnpm -C extensions\copilot run simulate-ci
pnpm -C extensions\copilot run simulate-update-baseline
pnpm -C extensions\copilot run simulate-gc
```

Web extension test runner:

```bat
pnpm -C extensions\copilot run web
```

## 11. Проверки типов, lint и архитектуры

Быстрый targeted lint по изменённым файлам:

```bat
pnpm run oxlint <file1> <file2>
```

Полный/project oxlint runner:

```bat
pnpm run oxlint
```

Stylelint:

```bat
pnpm run stylelint
```

Hygiene:

```bat
pnpm run hygiene
pnpm run precommit
```

Typecheck основного клиента:

```bat
pnpm run typecheck-client
```

Typecheck build tooling:

```bat
pnpm -C build run typecheck
```

Compile/typecheck встроенных расширений:

```bat
pnpm run gulp compile-extensions
```

Другие compile/type checks:

```bat
pnpm run monaco-compile-check
pnpm run tsec-compile-check
pnpm run vscode-dts-compile-check
pnpm run define-class-fields-check
pnpm run valid-layers-check
pnpm run check-cyclic-dependencies
pnpm run check-mobile-boundary
pnpm run markdown-editor-package-json-check
```

Проверки синхронизации generated/protocol artifacts:

```bat
pnpm run codex:check-protocol
pnpm run agent-host:check-copilot-meta
pnpm run export-policy-data -- --check
```

Если `pnpm run export-policy-data -- --check` показывает diff, generated `build/lib/policies/policyData.jsonc` обновляется командой:

```bat
pnpm run export-policy-data
```

## 12. Прочие полезные команды

Playwright browsers:

```bat
pnpm run playwright-install
```

Performance:

```bat
pnpm run perf
pnpm run perf:css
pnpm run perf:chat
pnpm run perf:chat-leak
```

Mock policy server:

```bat
pnpm run mock-policy-server
```

Serve `out` через rspack dev server:

```bat
pnpm run serve-out-rspack
```

Copilot auth/setup helpers:

```bat
pnpm run copilot:setup
pnpm run copilot:get_token
```

Generated artifacts/manual regeneration:

```bat
pnpm run codex:gen-protocol
pnpm run agent-host:generate-copilot-meta
pnpm run update-grammars
pnpm run update-localization-extension
pnpm run update-distro
```

## 13. Быстрые типовые сценарии

Холодный старт на Windows:

```bat
set PATH=%APPDATA%\fnm\node-versions\v24.22.1\installation;%PATH%
set COREPACK_ENABLE_DOWNLOAD_PROMPT=0
pnpm install
pnpm run compile
scripts\code.bat
```

Быстрая итерация с уже готовыми зависимостями:

```bat
pnpm run build-fast --client-only
scripts\test.bat --run src\vs\editor\test\common\model\model.test.ts
scripts\code.bat
```

Итерация с watch:

```bat
pnpm run watch
```

В другом терминале:

```bat
scripts\code.bat
```

Проверка перед PR для типичного изменения в `src/`:

```bat
pnpm run build-fast --client-only
scripts\test.bat --run <changed-or-related-test-file>.test.ts
pnpm run oxlint <changed-files>
```

Проверка integration-изменения:

```bat
pnpm run build-fast --client-only
scripts\test-integration.bat --run <related-file>.integrationTest.ts
```

Проверка Agent Host изменения:

```bat
pnpm run build-fast --client-only
set AGENT_HOST_TEST_PROFILE=pr
pnpm run test-agent-host-e2e
```

Полный Windows installer:

```bat
pnpm install
pnpm run gulp vscode-win32-x64-min
pnpm run gulp vscode-win32-x64-inno-updater
pnpm run gulp vscode-win32-x64-user-setup
```
