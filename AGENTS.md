# VS Code Agents Instructions

This file provides instructions for AI coding agents working with the VS Code codebase.

For detailed project overview, architecture, coding guidelines, and validation steps, see the [Copilot Instructions](.github/copilot-instructions.md).

## Remote SSH server releases

- `.github/workflows/vega-ssh-server.yml` builds the Linux x64 remote extension host for every push to `damaged-dolphin` and every `v[0-9]*` tag, and publishes it to the rolling `ssh-latest` GitHub release. Per-commit `ssh-<sha>` releases are intentionally NOT published — they cluttered the Releases page and no client ever referenced them.
- Open Remote SSH reads `product.json` `serverDownloadUrlTemplate`, which points at the stable `ssh-latest` tag: clients always download the newest published server regardless of their own commit. Do not reintroduce commit-keyed `ssh-<sha>` download URLs.
- Wait for both **Build Linux x64 server** and **publish** in GitHub Actions before testing SSH. Verify the `ssh-latest` release asset and its public download URL if installation returns HTTP 404. The workflow currently publishes Linux x64 only.
- To build manually, run **VEGA IDE SSH server** through GitHub Actions with the desired branch or tag selected and `publish` enabled. Publishing requires GitHub Actions permission to write repository contents.
- The server build verifies that its `product.json` commit matches `GITHUB_SHA` — do not disable that check.

## UI branding

The product is **VEGA IDE**. Every user-visible product name — window title, sign-in and setup dialogs, terms footers, walkthroughs, output channels, account/provider labels — must read `VEGA IDE`. Never write `GitHub Copilot`, `VEGA Code`, `VEGA Copilot`, `API VEGA`, `VEGA's`, or a bare `VEGA` as the product name in strings shown to users. Feature and plan names keep bare `Copilot` (`Copilot Pro`, `Copilot CLI`, `Copilot Edits`).

Technical identifiers are not UI and keep their upstream spelling: `github.copilot*` command/settings/extension ids, `GitHub.copilot-chat`, `provider.id: 'vega'`, file and log paths. When the chat output channel name changes, keep `product.defaultChatAgent.chatExtensionOutputId` in sync.

On a Russian UI brand names go through `withRuBrandNames`/`ruLabel` (`src/vs/platform/product/common/vegaBranding.ts`), where `VEGA IDE` renders as `ВЕГА IDE` (Cyrillic `ВЕГА`, Latin `IDE`; indeclinable).

### Brand-rename pitfalls (learned 2026-11)

- **Feature/plan names map to bare `Copilot`, never `VEGA IDE`**: upstream `GitHub Copilot CLI` → `Copilot CLI`, `GitHub Copilot Pro/Free/Business/Enterprise` → `Copilot …`, `Copilot Edits`, `Copilot subscription/plan/tokens`. Only the product itself is `VEGA IDE`. A blind `GitHub Copilot` → `VEGA IDE` rename produces wrong strings like "VEGA IDE CLI is a separate GitHub product".
- **Auth provider ids are split**: `vega` = VEGA sign-in (`extensions/vega-authentication`), `github`/`github-enterprise` = GitHub.com git/scm auth (still live for issues, credentials, GitHub-coupled voice/STT). Welcome/sign-in flows key on `getSessions('vega')`; GitHub-service callers keep `'github'`. Settings-sync handoff in `workbench.ts` still expects `'github'` — open gap if VEGA settings sync is wanted.
- **File-format signatures are not branding**: `copilot_shim` legacy detection (`legacy.rs`) matches upstream-written file markers verbatim (e.g. `windows github copilot cli bootstrapper`). Renaming markers in fixtures/docs breaks `positive_fixtures` tests — fixtures must keep upstream bytes.
- **Codicon glyphs carry semantics**: `[class*="codicon-copilot"]` matches status variants (`copilot-warning`, `-error`, `-snooze`, …); the VEGA star mask in `style.css` excludes them via `:not()` so status icons keep meaning.
- **`RU_BRAND_NAMES` keys must stay unique** — duplicate `from` entries are dead code.
- **Locale overlays drift**: `extensions/copilot/package.nls.ru.json` is a hand-maintained translation of `package.nls.json` — every EN rename needs the RU pass too ("VEGA IDE"→"ВЕГА IDE", feature names stay Latin "Copilot …").
- **Bundled MS language pack serves stale brand strings**: keeping an upstream `localize` key while rebranding the EN message means the RU pack's old translation (with "GitHub Copilot") still wins at runtime — e.g. `settingUpCopilotNeeded` showed "настроить GitHub Copilot". Fix per-string with `ruLabel(localize(...), '…ВЕГА IDE…')`; `ruLabel` also has an `ILocalizedString` overload for `localize2` action/menu titles (it swaps only `value`, `original` stays English). Watch out for pack translations whose placeholders were rearranged — the `settings` setup footer rendered "{3} Copilot может показывать" because the pack hardcoded "Copilot" where the EN now injects `{3}`=provider name; for those, format the Russian string yourself instead of relying on `{n}` placeholders.
- **VEGA star lives in one CSS var**: `--vega-star-icon` (`:root` in `src/vs/workbench/browser/media/style.css`) holds the star data-URI (rays shortened ~20% vs the original `y 12–748`, `stroke-width 24`). Reuse it via `mask-image: var(--vega-star-icon)` instead of duplicating the SVG — it already drives codicon-copilot glyphs, the chat-setup dialog header icon (`chatSetup.css`), the "Continue with" button icon, and the sessions loading overlay (`sessionsSetUp.css`).
- **Sign-in dialogs carry no legal footer**: `ChatSetup.showDialog` passes `footer: ''` whenever `offersProviderSignIn` is true (terms are accepted in the provider auth window). `ChatSetupDialog` also adds `chat-setup-empty-detail` — its `detail: ' '` is only a marker to force the title markup; CSS hides the placeholder so the title sits directly above the button.
- **Dialog CSS specificity traps (learned 2026-11)**: two global rules beat naive per-dialog overrides — (1) `style.css` `[class*="codicon-copilot"]:not(…8 variants)::before` repaints every copilot glyph with the star mask and `background-color: currentColor` at ~10-class specificity, so tinting the chat-setup header star means setting `color:` on the `.dialog-icon` element, not `background-color` on `::before` (it loses); (2) `modern-ui-notifications-dialogs` restyles `.monaco-dialog-box` `.dialog-message-row`/`.dialog-buttons-row` paddings at 3-class specificity, so overrides in `chatSetup.css` must reach 4+ classes (e.g. `&.monaco-dialog-box.align-vertical …`) or they silently lose on source order.
- **Generated files**: `build/lib/policies/policyData.jsonc` is produced by `pnpm run export-policy-data` from runtime `localize()` strings - edit the source strings, keep the generated file in sync (its `--check` mode diffs them). The export launches two Electron dev instances (takes a couple of minutes) and cannot fetch the private microsoft/vscode-distro mixin - it falls back to the repo-local `build/lib/policies/distroExtensionConfigurationPolicy.json` reconstruction; refresh that file when upstream adds `github.copilot.*` extension policies.
- **Repo tooling exe names**: `.agents/skills/launch` cleanup matches the built exe name (`VEGA IDE.exe` = `product.nameShort`), not upstream `Code - OSS.exe`.

### App icon assets (learned 2026-11)

The product icon is a raster PNG (terminal window on a dark rounded square; source `vegaide.png` in repo root). It is **not** an SVG — when changing it, regenerate every consumer:

- `src/vs/workbench/browser/media/code-icon.png` (512²) — the shared workbench mark: onboarding sign-in hero + provider mark (`variationA.css`), titlebar app icon (`titlebarpart.css`), banner (`bannerpart.css`), walkthrough (`walkThroughPart.css`), update badge (`updateTooltip.css`), getting-started watermark (`gettingStarted.css`), agents/voice surfaces (`openInAgents.css`, `agentsVoiceWindowService.ts` `copilotIconSrc`). Keep `build/next/resources.ts` glob `code-icon.{svg,png}` in sync — the brace also keeps `resources.test.ts` svg fixtures matching.
- `extensions/github-authentication/media/code-icon.png` (256²) + `favicon.ico` — auth redirect page (`index.html` `<img>`).
- OS-level: `resources/win32/code.ico` (multi-size, baked into the exe via rcedit + Inno `SetupIconFile` + `.code-workspace` file-assoc icon), `code_150x150.png`/`code_70x70.png` (tiles, dev-run window icon per `windows.ts`), `resources/linux/code.png` (512², window + deb/rpm/snap), `resources/darwin/code.icns` (bundle icon via `darwinIcon` in `build/lib/electron.ts`).
- Web: `resources/server/favicon.ico`, `code-192.png`, `code-512.png` (`manifest.json` + `workbench.html` apple-touch-icon/favicon).
- PIL (`python` + Pillow) generates all of these, including `.ico`/`.icns`; the source PNG must be cropped to a square around the alpha bbox first.
- **Not the app icon, leave alone**: `sessions-logo-{dark,light}.svg` (`currentColor` outline mark, mobile shell + policy-blocked), `vscodeLogoPath.ts` (aquarium easter-egg silhouette — inline path data, the source `vscode-icon.svg` is deleted), per-format `resources/**/*.ico`/`*.icns` document-type icons, `microsoft-authentication` media.
- **"Open in Editor" (id `openInVSCode`) opens a session in *this* product's editor** — its icon is the shared `code-icon.png` (`openInVSCode.css`), hover reads "Open in VEGA IDE Editor Window", and `agentsVoice` buttons say "Open in Editor". Separate, intentionally upstream-named flow: `applyChangesToParentRepo` "Open in VS Code" really opens the `vscode://` URI scheme.
- Gotcha: `vscode-icon.svg` **contains** `code-icon.svg` as a substring — a naive `s/code-icon\.svg/` also rewrites it.

### VEGA sign-in / api.vega.chat calls (learned 2026-11)

- Sign-in is RFC 8628 device flow in `extensions/vega-authentication` (`requestDeviceCode` → modal with `user_code` → `openExternal` → `pollDeviceToken` loop → `createAppKey` → session `accessToken` = `sk-apivega-...` app key, not OAuth).
- **Every fetch in `vegaApi.ts` must keep `AbortSignal.timeout(REQUEST_TIMEOUT_MS)` (15 s)** — api.vega.chat can blackhole TCP connects, and a bare fetch hangs ~60 s+ on the OS TCP timeout, which looked like a dead sign-in button. The onboarding button also goes `busy`/disabled for the whole `signIn()` await and shows a `withProgress` notification during `requestDeviceCode`, so add new API calls with a signal too — never a naked `fetch`.
- `defaultAccountService.signIn()` first waits on `initBarrier` (the startup `provider.refresh()`); for provider id `vega`, token entitlements are short-circuited offline (`defaultAccount.ts`), but entitlements/MCP-registry requests still hit the network when signed in.
- **Every request to `api.vega.chat` carries OpenRouter app attribution headers** (`HTTP-Referer: https://api.vega.chat`, `X-OpenRouter-Title: VEGA`, `X-OpenRouter-Categories: general-chat`), declared once per package as `VEGA_ATTRIBUTION_HEADERS`: `extensions/vega-authentication/src/vegaApi.ts` (merged into `JSON_HEADERS`), `extensions/copilot/src/platform/authentication/common/vega.ts` (injected by `FetcherService.fetch`/`createWebSocket` for any api.vega.chat URL), `src/vs/platform/agentHost/common/githubEndpoints.ts` (agent-host `CopilotApiService` fetch wrapper + Copilot SDK `ProviderConfig.headers`, plus the workbench `/pricing` catalog fetch). New api.vega.chat call sites should merge them the same way; caller headers always win on collision.
- The VEGA `/api/v1/models` catalog is OpenRouter-shaped. Its `endpoints` array is authoritative: only rows with `/api/v1/chat/completions` and text output are interactive chat models (`:batch`, image, video, and extraction rows must stay out of the picker), and `/api/v1/embeddings` rows are required before registering embeddings. `supported_parameters` is the request-control allowlist (`tools`, sampling controls, `max_tokens` vs `max_completion_tokens`, `reasoning_effort`); do not hard-code those capabilities. Copilot Auto must stay hidden for VEGA unless the gateway implements CAPI's `/auto` protocol.
- **Web search/fetch is delegated to OpenRouter server tools via the gateway, not implemented client-side.** Clients send `X-VEGA-Server-Tools: openrouter:web_search,openrouter:web_fetch` (`VEGA_SERVER_TOOLS_HEADERS`, declared next to `VEGA_ATTRIBUTION_HEADERS` in both `src/vs/platform/agentHost/common/githubEndpoints.ts` and `extensions/copilot/src/platform/authentication/common/vega.ts`, merged in the Copilot SDK `ProviderConfig.headers` and the extension `FetcherService`). The gateway injects `{type: 'openrouter:web_search'}` / `{type: 'openrouter:web_fetch'}` into the `tools` array of chat completions requests before forwarding upstream; the canonical `openrouter:*` spelling is valid on every API format including chat completions, so the default `wireApi: 'completions'` is fine. OpenRouter executes the inner tool loop server-side and bills `usage.server_tool_use_details` to the caller's own `sk-apivega` key. The Copilot runtime cannot declare server tools itself — its `web_fetch` is a client-side builtin function tool executed locally, and it has no `web_search` at all; do not conflate the two. The runtime passes provider `headers` through on inference requests (verified against a mock BYOK endpoint).
- **VEGA dollar cost accounting uses the exact completion response, not the SDK multiplier field.** `usage.cost` is present in VEGA/OpenRouter streaming and buffered chat-completions responses even without `usage.include`. `node/copilot/vegaGenerationCost.ts` installs a pass-through `CopilotRequestHandler` that tees only `api.vega.chat` completion responses and records `(generation id, usage.cost)`; `CopilotAgent` composes it with the local-model request handler because the SDK allows only one client-level handler. `assistant.usage.data.cost` is an experimental multiplier-like field and is not USD. `GET /api/v1/generation?id=<generationId>` is only a fallback: generation metadata is eventually consistent and can 404 for a while after completion, so it must not be the primary timely source.

## UI localization (Russian default)

VEGA IDE ships Russian as the default display language via a bundled language pack — no install or restart needed on first launch.

- **Default locale**: `product.json` `defaultLocale: "ru"` is read in `src/mainImpl.ts` (`getUserDefinedLocale(argvConfig) ?? product.defaultLocale?.toLowerCase()`). An explicit user choice always wins: `--locale` flag > `argv.json` `locale` > `defaultLocale`. "Configure Display Language" writes `locale` into `argv.json`, so it overrides the default too.
- **Bundled pack**: `MS-CEINTL.vscode-language-pack-ru` is a `product.json` `builtInExtensions` entry (pinned `version`+`sha256`, downloaded from the open-vsx `extensionsGallery.serviceUrl` at build into `resources/app/extensions`; in dev it lives at `.build/builtInExtensions` via `pnpm run download-builtin-extensions`). More languages can be added the same way — one entry each.
- **First launch**: `languagepacks.json` doesn't exist yet, so `resolveNLSConfiguration` falls back to `getBuiltinLanguagePackConfigurations()` (`src/vs/base/node/nls.ts`), which scans `builtinExtensionsPath` (`<resources/app>/extensions`) for `contributes.localizations`. Later runs use `languagepacks.json`, regenerated by the shared-process `LocalizationsUpdater` (`getInstalled()` covers system + user extensions).
- **Pack version vs app version**: the pack is older than the app — missing nls keys fall back to English per-string, that's normal. open-vsx's latest is what's pinned; the MS marketplace may have newer builds.
- **Dev limitation**: `VSCODE_DEV` set or missing `commit` → `resolveNLSConfiguration` returns `en` regardless. Dev runs are always English; verify localization in packaged builds or the `src/vs/base/test/node/nls.test.ts` unit tests. Smoke coverage: `localization.test.ts` asserts the RU default plus the marketplace-free `vscode-smoketest-language-pack-de` fixture.
- **VEGA RU overlay for core strings**: the pack only covers upstream VS Code; fork-specific modules (chat, sessions, agentHost — ~14k `localize()` keys) have no RU translations. `build/i18n/<lang>.main.i18n.overlay.json` (shape: `module -> nls key -> translation`, same as the pack's `contents`) is merged into the pack's `main.i18n.json` by `applyLanguagePackOverlays(extensionsDir)` in `build/lib/builtInExtensions.ts` (idempotent, overlay wins). It runs at the end of `download-builtin-extensions` on `.build/builtInExtensions` AND again after extension bundling on `.build/extensions` / `.build/web/extensions` (gulp `apply-i18n-overlays*-build` tasks) — the second pass is required because `getExtensionStream` re-downloads a built-in extension straight from its VSIX when the staging copy is missing/stale, bypassing the staging overlay. Source chunks and merge tooling live in `.build/audit/` (`extract-missing.cjs`, `overlay-chunks/`, `overlay-parts/`, `merge-overlay.cjs` — the parts are gitignored working files; the merged overlay is the committed artifact).
- **Extension runtime strings**: `extensions/copilot` uses `@vscode/l10n` `l10n.t()` (~880 strings), resolved via `l10n/bundle.l10n.ru.json` (i18n wrapper format `{version, contents:{bundle}}`). Builtin extensions normally only get translations from the language pack's `contributes.localizations` — `extHostLocalizationService.getBundleLocation` falls back to the extension's own `l10n` bundle when the pack has no entry for it. `package.nls.ru.json` covers manifest strings (472 keys, keep EN↔RU parity when renaming).

## Install/data directory isolation (no conflicts with upstream VS Code)

The fork must install and run side-by-side with VS Code / Code OSS without sharing directories or identifiers. Canonical names live in `product.json`; most runtime paths derive from them automatically.

| Field | Value | Drives |
|---|---|---|
| `applicationName` | `vegaide` | binary name, `/usr/bin`, `/usr/share` |
| `dataFolderName` | `.vegaide` | `~/.vegaide` (argv.json, extensions; `-dev` suffix in dev) |
| `sharedDataFolderName` | `.vegaide-shared` | shared state between instances |
| `serverDataFolderName` | `.vegaide-server` | remote/WSL/devcontainer install root |
| `serverApplicationName` / `tunnelApplicationName` | `vegaide-server` / `vegaide-tunnel` | server & tunnel binary names |
| `urlProtocol` | `vegaide` | `vegaide://` handler |
| `win32MutexName` / `win32RegValueName` / `win32AppUserModelId` | `vegaide` / `VegaIDE` / `VEGA.IDE` | single-instance mutex, policy key, taskbar id |
| `darwinBundleIdentifier` / `linuxDesktopName` / `linuxIconName` | `chat.vega.ide` / `chat.vega.ide` / `vegaide` | bundle, .desktop, icon |

Key derivation points: `environmentService` (argv/extensions dirs), `userDataPath.ts` (portable, `VSCODE_APPDATA`, dev → `vegaide-dev` app-data dir), `mainImpl.ts` (`getArgvConfigPath`), `server.main.ts` (remote data dir), `cli/src/constants.rs` (baked from product.json via build.rs).

Fallbacks that bypass product.json also carry VEGA values: `product.ts` (out-of-source dev), `sshRemoteAgentHostService`/`devContainerAgentHostService` (`?? '.vegaide-server'`), `cli/src/options.rs` (`vegaide-server`), `cli/src/state.rs` (migrates `~/.vegaide-cli`, never upstream `~/.vscode-cli`).

### Intentionally retained upstream identifiers (do not "fix")

- **Interop on-disk formats**: `.vscode-server.json`, `.vscode-owner.json` (Copilot bridge), `.vscode/settings.json`-style workspace dirs.
- **Cross-quality compat lookups**: `agentHostLogSources` candidates (`.vscode-server*` of other qualities), `remoteDevContainerFixtures` consent candidates, `~/.vscode-cli{,-q}` legacy remote CLI fallbacks, `version_manager.rs` `bin/code*` detection list (with `bin/vegaide*` first).
- **Policy reads of other qualities**: copilot shim checks `CodeOSS`/`VSCode*` registry keys and `com.visualstudio.code.oss`/etc. macOS domains **plus** our `VegaIDE`/`chat.vega.ide` — a co-installed product's disable-policy must still apply.
- **Test fixtures of upstream products**: `CodeOSS.admx`, `com.visualstudio.code.oss.plist`/`.mobileconfig`, `policyConversion.test.ts`, xterm recordings.
- **Protocol/wire labels**: `vscode-server-launcher`, `x-tunnels-vscode-*` headers, `vscode-cli` secret namespace (shared auth is a feature).
- **Infra/tool names**: `vscode-oss-build-secrets` (MS Key Vault), `code-oss-launcher` dev tool dir, `package.json` name `code-oss-dev`, `code-oss` codicon ids.
- **Docs quoting upstream**: `extensions/copilot/CONTRIBUTING.md` example shows upstream `product.ts` values verbatim — that is correct.

## Local dev build environment, Windows (learned 2026-12)

- `node`/`pnpm`/`npm` are not on PATH in bare shells. Node lives in fnm at `%APPDATA%\fnm\node-versions\v24.22.1\installation\` (matches `.nvmrc`); prepend it to `PATH` and use `corepack pnpm …` (`COREPACK_ENABLE_DOWNLOAD_PROMPT=0`). Node may also live in `C:\Program Files\nodejs` rather than fnm. Nested `pnpm` invocations (e.g. `pnpm run compile` spawning `pnpm run gulp`) need a `pnpm` shim: `corepack enable` fails with EPERM under `Program Files`, so run `corepack enable --install-directory "%USERPROFILE%\.corepack-shims" pnpm` once and prepend that dir to PATH; the posix shim mangles `Program Files` paths under MSYS bash, but npm scripts spawn through cmd.exe which uses the working `pnpm.CMD` shim.
- node-gyp needs Python: pass `PYTHON=C:\Users\<user>\AppData\Local\Programs\Python\Python312\python.exe` to `pnpm install` — the Python39-32 entries in standard locations are broken 32-bit stubs. VS 2022 build tools are present and build every native module. If VS 18 BuildTools is also installed, node-gyp picks it by default and fails with MSB8040 (Spectre-mitigated libraries missing) for `@vscode/deviceid` — force the 2022 toolset with `npm_config_msvs_version=2022`/`GYP_MSVS_VERSION=2022` env or `--msvs_version=2022`.
- Compile/typecheck: `pnpm run compile` (~3 min, `compile-src … with 0 errors` is the success line). Fast transpile-only rebuild for test iteration: `pnpm run build-fast --client-only` (~30 s).
- Unit tests: `scripts\test.bat <path-to-test.ts>` (run through `cmd //c` from bash); Electron is downloaded on first run. Tests run against `out/`, so rebuild after edits.
- On a machine with 125% display scaling, outline/border assertions of exactly `1px` fail with `0.8px` (1 css px snaps to 1 device px = 0.8 css px at devicePixelRatio 1.25). This reproduces on byte-identical upstream test files (e.g. `menu.test.ts`) — environmental, not a regression.

## Dependency updates / Dependabot (learned 2026-12)

- Repo enforces pnpm `minimumReleaseAge` (~7 days): freshly published versions fail resolution/policy checks. Pin the newest *mature* fixed version (check `npm view <pkg> time`), never relax the policy or `minimumReleaseAgeExclude` for third-party packages.
- Overrides live in each workspace's own `pnpm-workspace.yaml` (`overrides:`) — root, `build/`, `remote/` are three separate pnpm workspaces with separate lockfiles; `pnpm install` at root runs the nested install of the other two via `build/npm/postinstall.ts`.
- If the policy check rejects entries already inside a committed lockfile (e.g. a merged Dependabot PR pinned a too-new version), `pnpm install` refuses to re-resolve: run `pnpm clean --lockfile && pnpm install --lockfile-only` in that workspace. Note `clean --lockfile` also deletes `node_modules` dirs there.
- `allowBuilds` in `pnpm-workspace.yaml` pins exact versions (`'@parcel/watcher@2.6.0': true`); when re-resolution shifts a native package's version, pnpm fails with `ERR_PNPM_IGNORED_BUILDS` — add the new version pin alongside the old one (each workspace has its own list; root and remote can need different versions simultaneously).
- Transitive-dep CVE fixes: use `pnpm update --package-lock-only` inside npm-lockfile dirs (`build/agent-sdk/agents/claude`), or `overrides` for pnpm workspaces. Forcing a transitive major via override (e.g. tar 7→8 for `@vscode/sqlite3`'s install script) is acceptable for install-time-only consumers.
- The bundled TypeScript (`node_modules/.bin/tsc` v7 native) enforces package.json `exports` encapsulation even for `module: commonjs` deep imports — use a package's documented subpath exports (e.g. `image-size/fromFile`), not `dist/` paths.
- Align with upstream `microsoft/vscode` on unfixable majors: msal-node stays 5.x because 7.x removed the custom-loopback-client API the microsoft-authentication URI-handler flow needs, and upstream ships 5.x too; russh in `cli/` is the microsoft/vscode-russh git fork — its version lineage is controlled upstream, dependabot alerts against upstream russh version numbers can't be fixed client-side.

## Windows packaging (learned 2026-11)

Local sequence for a win32-x64 installer (mirrors `product-build-win32-compile.yml` + `codesign.ts`, minus signing):

```sh
pnpm run gulp vscode-win32-x64-min          # full compile → C:\project\VSCode-win32-x64
# incremental re-pack after the bundle exists:
pnpm run gulp vscode-win32-x64-min-ci       # reuses out-vscode-min, ~2 min
pnpm run gulp vscode-win32-x64-inno-updater # copies tools\inno_updater.exe
pnpm run gulp vscode-win32-x64-user-setup   # → .build\win32-x64\user-setup\VSCodeSetup.exe
# also available: vscode-win32-x64-system-setup (admin install)
```

- **`signtool.exe` must be on PATH** for `patchWin32DependenciesTask` (strips Authenticode before `rcedit` version stamping). SDK lives at `C:\Program Files (x86)\Windows Kits\10\bin\<sdk>\x64` — add it to `PATH` for the gulp invocation. Code signing itself is skipped unless `--sign` is passed.
- **`copilot/shims.txt` build race**: a dev-run app materializes `extensions/copilot/node_modules/@github/copilot/shims.txt` (`ensureShims` in `copilotCli.ts`); the copilot extension's `.esbuild.mts` then runs `postinstall.ts`, which deletes it while `gulp.src` walks the same tree concurrently → `ENOENT lstat .../shims.txt`. Fix: delete the stale `shims.txt` from the source tree before packaging; the packaged extension gets its own marker from `prepareBuiltInCopilotRipgrepShim` (build/lib/copilot.ts) regardless.
- Output naming: Inno always emits `VSCodeSetup.exe`; CI renames to `VSCodeUserSetup-<arch>-<version>.exe` / `VSCodeSetup-<arch>-<version>.exe`.
- **`ensureNpmPackage` EEXIST on stale symlink (learned 2026-12)**: `package-win32-x64` crashes with `EEXIST: file already exists, symlink ... copilot-sdk-win32-x64` when a previous build's symlink in `node_modules/@microsoft/` still points at a pre-`pnpm install` hashed `.pnpm` path — a broken symlink fails `existsSync` (it follows links) but still blocks `symlinkSync`. Fix: `rm node_modules/@microsoft/copilot-sdk-win32-x64` and re-run; use `vscode-win32-x64-min-ci` to reuse the already-built `out-vscode-min` instead of recompiling.
- **Shell env does not survive across agent shell restarts**: exported `PATH` additions (signtool SDK dir, nodejs, corepack shims) can silently vanish between commands → `spawn signtool.exe ENOENT` mid-packaging. Export everything inline in the same shell command as the gulp invocation, and chain `min-ci` → `inno-updater` → `user-setup` in one command.
- **`vscode-win32-x64-min-ci` does NOT regenerate `.build/extensions`**: the marketplace-extensions bundling (`bundle-marketplace-extensions-build` inside `compile-non-native-extensions-build`) is what applies the Open Remote SSH patches from `build/lib/builtInExtensions.ts` in-stream. After editing those patches (or product.json `builtInExtensions` pins), run `pnpm run gulp compile-non-native-extensions-build` before the `min-ci` packaging chain, or the installer silently ships the stale unpatched extension copies.
- **Detached git worktrees**: `build/lib/git.ts` reads `.git/HEAD` as a directory, but a worktree's `.git` is a file, so packaging stamps `commit: undefined` and Inno fails with `Missing value for 'Commit'`. Pass `BUILD_SOURCEVERSION=$(git rev-parse HEAD)` to the packaging/setup gulp invocations when building from a worktree.

## Installer license / legal branding (learned 2026-11)

The setup wizard's license page shows the **VEGA IDE EULA**, not upstream MIT:

- `LICENSE.rtf` in the repo root wins over `LICENSE.txt` for every installer language (`RootLicenseFileName` in `build/win32/code.iss`). Pure-ASCII RTF via `\uNNNN?` escapes; regenerate with the temp generator, validate by loading in a `System.Windows.Forms.RichTextBox`. `LICENSE.txt` stays MIT — it is still shipped inside the app via `product.json` `licenseFileName` and referenced by the EULA's OSS clause (plus `ThirdPartyNotices.txt`).
- If a `licenses/` dir is ever created, **every** `[Languages]` entry needs `licenses/LICENSE-<lang>.rtf` — the ISPP check is `DirExists` only, a missing file fails the compile.
- `copyrightFilter` in `build/filters.ts` excludes `!**/*.rtf` — without it hygiene demands the C-style MS header in the doc.
- `product.json` license fields: `licenseUrl`/`serverLicenseUrl` = `https://getmyaio.io/offer` (Help → View License), `licenseName` = `LicenseRef-proprietary` (feeds rpm `License:` and appdata `project_license`/`metadata_license` via `@@LICENSE@@`). Dev fallbacks mirror in `src/vs/platform/product/common/product.ts`.
- Publisher metadata: `code.iss` `AppPublisher`/`AppPublisherURL`/`AppSupportURL`/`AppUpdatesURL` = Getmyai.io / getmyaio.io; `rcedit` stamps in `patchWin32DependenciesTask` (`gulpfile.vscode.ts`, `gulpfile.reh.ts`) write `CompanyName: Getmyai.io` + `Copyright (C) 2026 VEGA` into bundled `*.node`/`rg.exe`.
- `UpdatingVisualStudioCode` in all 13 `build/win32/i18n/messages.*.isl` is the inno_updater.exe progress caption — keep it translated as "VEGA IDE".
- Legal entity for docs: ИП Филиппов Дмитрий Семенович, ОГРНИП 324595800091282, ИНН 590310081811, mail@vega.chat (source: officevega.com/oferta). Model: free personal/non-commercial + qualifying NCOs, paid for business.

## Link protection trusted domains

`product.json` `linkProtectionTrustedDomains` ships VEGA/doc domains (`api.vega.chat`, `getmyaio.io`, `context7.com`, `deepwiki.com`) so the "Trust domain" quick-pick never appears for them. The same list is duplicated in the web-dev templates `build/vite/workbench-vite.html` and `build/rspack/workbench-rspack.html` (embedded `productConfiguration`) — keep them in sync. Entries have no subdomain matching: `https://api.vega.chat` covers any path on that host only; use `https://*.vega.chat` for all subdomains.

## VEGA theme accent color (learned 2026-11)

The accent of `VEGA Dark` / `VEGA Light` lives in **three** places — change all of them or the boot flash / onboarding preview will show the old color:

- `extensions/theme-defaults/themes/vega-dark.json` / `vega-light.json` — ~66 accent keys over `2026-*.json` via `include`.
- `COLOR_THEME_DARK_INITIAL_COLORS` / `_LIGHT_` in `src/vs/workbench/services/themes/common/workbenchThemeService.ts` — duplicated subset for the pre-theme boot splash. The dark and light blocks sit back to back; several `'key': '#hex'` lines are identical in both, so disambiguate edits with context.
- `src/vs/workbench/contrib/welcomeOnboarding/browser/media/theme-preview-vega-*.svg` — accent stroke inside the onboarding preview.

Scale is role-based: primary anchor (borders/buttons/progress), deep (badge bg, selection — keep ≥4.5:1 vs white text), hover (lighter step), bright + lightest (links/highlights on dark). Hex alpha suffixes (`B3`, `40`, `26`, …) stay untouched — swap the base color only. Since 2026-11 VEGA Dark uses purple anchored on `#564592`; `*focusBorder/Outline` keys sit one step lighter (`#8572caB3`) because the deep anchor is nearly invisible as a focus ring on `#121314`. VEGA Light still uses the emerald scale (`#059669`/`#047857`/`#34D399`).


Prefer `CancellationToken`/`CancellationTokenSource` internally and adapt `AbortSignal` only at native or third-party API boundaries; see the [cancellation guidance](.github/copilot-instructions.md#cancellation).

## Bundled editor font is a webfont — measurement race (learned 2026-12)

`Google Sans Code` is a *bundled webfont* (`@font-face` in `src/vs/workbench/browser/media/style.css`), not a system font, so it always loads asynchronously. Monaco measures character widths synchronously at workbench startup (`FontMeasurements.readFontInfo` warmup in `src/vs/workbench/browser/workbench.ts`) — necessarily before the font loads — and would pin caret/hit-testing math to the fallback font metrics (~7.7px/char Consolas vs real 8.4px) for the whole session: caret drifts left of the visual position proportionally to the column (~3 chars on deeply tab-indented lines). Fixed in `src/vs/editor/browser/config/fontMeasurements.ts` by clearing the per-window measurement cache on the document `FontFaceSet` `loadingdone` event so editors re-measure against loaded fonts. Any future change that introduces additional webfonts in editor text must keep this invalidation intact; do not assume measurements taken at startup used the real font.

## Open VSX gallery assets (learned 2026-12)

Open VSX's `/vscode/gallery` compatibility responses carry direct per-file URLs in `versions[].files[].source`; those URLs already encode the target platform (`/api/<publisher>/<name>/<targetPlatform>/<version>/file/...`). The generic VS Code asset URIs (`assetUri/<asset-type>?targetPlatform=...`) are only the primary endpoint: Open VSX often returns the same value for `assetUri` and `fallbackAssetUri`, so without using `files[].source` the client's fallback repeats the identical failing request. Keep the direct file source as the gallery asset fallback in `extensionGalleryService.ts` and preserve its platform-specific path unchanged, including not appending `install=true`/`update=true`. Install-time manifest, VSIX, and signature downloads bypass Chromium's HTTP cache because Open VSX's 302s are cacheable for a week; never stream a fallback asset response before checking that its final status is 200, and validate downloaded bytes against `Content-Length` when present so truncated responses cannot become corrupt cached VSIX files. Packaged Copilot must have `buildType: "prod"` in its packaged `package.json`; otherwise activation takes the development path and logs missing dev-only modules such as `source-map-support`.
