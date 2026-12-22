# Иконки AI-провайдеров и моделей в пикере моделей

Отчёт о работе: почему не все иконки AI-провайдеров отображались в VEGA IDE, как это исправлено и что делать при добавлении новых моделей/провайдеров.

## Проблема

В пикере моделей часть строк (например, Amazon Ergo, INTELLECT-4, Inkling 2 Small) оставалась без иконки бренда, а в BYOK-группе OpenRouter у всех нераспознанных моделей (например, ERNIE) показывалась лаймовая иконка OpenRouter.

## Причина

- Иконки не приходят из API: ни `openrouter.ai/api/v1/models`, ни `api.vega.chat/api/v1/models` не отдают полей иконки/логотипа/цвета. OpenRouter рисует их на своём сайте через собственный клиентский реестр брендов (`/images/icons/brands/<slug>.svg`, с алиасами вроде `mistralai→mistral`, `bytedance-seed→bytedance`, и правилом `amazon/nova-*→amazon-nova`).
- В форке иконки выбирались по жёсткому списку из 22 регулярок `LOBE_MODEL_ICON_RULES` в `modelProviderIcons.ts`, которые применялись ко всей строке `id family name vendor` без учёта префикса вендора в `id`. В каталоге `api.vega.chat` 56 вендорских префиксов — покрыто было около 24.
- Правило `{ pattern: /\b(openrouter|free\s+models\s+router)\b/i, slug: 'openrouter' }` стояло последним и срабатывало на `vendor = openrouter` в BYOK-группе OpenRouter, поэтому любая неподходящая модель получала `openrouter.svg` (цвет `#C8FF00`).
- Часть уже лежавших в `media/lobehub/` SVG не была подключена в CSS.

## Что сделано

### 1. `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelProviderIcons.ts`

- Разбор иконки теперь идёт по приоритетам:
  1. auto / HydraFusion и model router — без изменений (router остаётся `openrouter`);
  2. `openrouter/*` (free, auto, fusion, pareto-code и т.п.) — иконка OpenRouter;
  3. брендовые исключения по фрагменту `id` (`MODEL_ICON_SLUG_OVERRIDES`): `ernie` → Wenxin, `gemma` → Gemma, `nova` → Nova, `hunyuan`/`hy4`/`hy-mt` → Hunyuan, `kimi` → Kimi, `grok` → Grok, `ling`/`lingsante` → Ling/inclusionAI;
  4. вендорский префикс `id` (до `/`, с удалением ведущего `~` у OpenRouter-алиасов вроде `~anthropic/claude-sonnet-latest`) через таблицу `VENDOR_ICON_SLUGS`;
  5. если префикс вендора есть, но вендор неизвестен — иконка **не подбирается** (чтобы модель не получала чужой бренд из имени);
  6. для моделей без слэша (Copilot, BYOK, agent-host) — расширенный список правил по имени `LOBE_MODEL_ICON_RULES`.
- BYOK-группа OpenRouter (`vendor = openrouter`, `id = anthropic/claude-...`) больше не красит модели в OpenRouter: берётся префикс из `id`, а `openrouter` как вендор обрабатывается только когда `id` начинается с `openrouter/`.
- Поддержан вендорский префикс `@provider=model` (agent-host) и `~`-алиасы OpenRouter.
- Таблица `VENDOR_ICON_SLUGS` покрывает все вендоры каталога VEGA: `anthropic→claude`, `openai→openai`, `google→gemini`, `deepseek→deepseek`, `qwen→qwen`, `z-ai→zai`, `x-ai→xai`, `mistralai→mistral`, `moonshotai→moonshot`, `minimax`, `microsoft`, `cohere`, `perplexity`, `nvidia`, `stepfun`, `xiaomi`, `bytedance`, `bytedance-seed→bytedance`, `prime-intellect→primeintellect`, `ibm-granite→ibm`, `rekaai→reka`, `aion-labs→aionlabs`, `typesafe→typesafeai`, `arcee`/`arcee-ai`, `thinkingmachines`, `inclusionai`, `baidu`, `amazon`, `tencent`, `liquid`, `upstage`, `nousresearch`, `morph`, `perceptron`, `relace`, `reflection`, `fireworks`, `writer`, `inference-net→inferencenet`, `prism-ml→prismml`, `particle-ai→particleai`, `radixark`, `juice`, `elorian`, `nex-agi→nexagi`, `motif-technologies→motiftechnologies`, `kt`, `recursive`, `ricursiveai`, `cognitivecomputations`, а также синонимы `mistral`, `moonshot`, `xai`, `zai`, `meta-llama`, `meta`.

### 2. `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/media/lobeModelIcons.css`

- Подключены все 66 SVG из `media/lobehub/`: 30 многоцветных через `background-image` и 36 монохромных через `mask-image` + `background-color: currentColor` (адаптируются к светлой/тёмной/контрастной теме).
- Добавлены ранее неиспользуемые файлы: `ai21`, `aionlabs`, `inception`, `liquid`, `nousresearch`, `typesafeai` и новые бренды.
- Проверено: каждый `url('./lobehub/*.svg')` из CSS существует, каждый slug из TypeScript имеет CSS-класс. В CSS остаются 4 класса-алиаса, которые TypeScript сейчас не возвращает (`anthropic` → `claude`, `google` → `gemini`, `aws`, `chatglm`); они безопасны и оставлены на случай внешних ссылок.

### 3. Набор SVG в `media/lobehub/`

- Добавлены иконки для всех вендоров текущего каталога `api.vega.chat`: `amazon`, `arcee`, `aws`, `baidu`, `chatglm`, `cognitivecomputations`, `doubao`, `elorian`, `fireworks`, `gemma`, `hunyuan`, `ibm`, `inclusionai`, `inferencenet`, `juice`, `kt`, `ling`, `motiftechnologies`, `morph`, `nexagi`, `nova`, `particleai`, `perceptron`, `primeintellect`, `prismml`, `radixark`, `recursive`, `reflection`, `reka`, `relace`, `ricursiveai`, `tencent`, `thinkingmachines`, `typesafeai`, `upstage`, `wenxin`, `writer`.
- Источники: `@lobehub/icons-static-svg@1.107.0` (MIT, см. `media/lobehub/LICENSE`) и публичные SVG-ассеты брендов OpenRouter (`https://openrouter.ai/images/icons/brands/<slug>.svg`) для брендов, которых нет в LobeHub (`amazon`, `inclusionai`, `thinkingmachines`, `primeintellect`, `writer`, `inferencenet`, `prismml`, `particleai`, `radixark`, `juice`, `elorian`, `nexagi`, `motiftechnologies`, `kt`, `recursive`, `ricursiveai`, `cognitivecomputations`). При коммите стоит учесть лицензирование этих файлов (отличается от LobeHub MIT).
- Исправлен `viewBox` у `primeintellect.svg` (исходный `0 0 24 24` обрезал путь с координатами до ~54; взят оригинальный `0.05 -7.47 54.51 54.51`).
- `reflection.svg` заменён на монохромный `currentColor`-вариант из LobeHub; иконки с чёрным `fill` (`recursive`, `ricursiveai`, `elorian`, `particleai`, `prismml`, `kt`) подключены через `mask-image`, поэтому цвет следует за темой.
- Все 66 иконок отрендерены в headless Chrome и визуально проверены (силуэты читаются, пропорции корректны, `thinkingmachines` — вордмарк, помещается).

### 4. Тесты: `src/vs/workbench/contrib/chat/test/browser/widget/input/modelPicker/modelProviderIcons.test.ts`

- Расширен тест `resolves @lobehub/icons classes for AI model families`: добавлены `~anthropic`-алиас, `gemma`, `amazon`, `nova`, `ernie→wenxin`, `tencent/hy4→hunyuan`, `bytedance-seed`, `kimi`, `grok`, `thinkingmachines`, `prime-intellect`, `inclusionai/ling`, `ibm-granite`, а также негативный кейс `createModel('custom-unknown', 'Custom Unknown', 'openrouter')` → `undefined` (нет ложной иконки OpenRouter).

## Проверка

- `pnpm run build-fast --client-only` — успешно.
- `scripts\test.bat src\vs\workbench\contrib\chat\test\browser\widget\input\modelPicker\modelProviderIcons.test.ts` — 7 passing.
- `scripts\test.bat src\vs\workbench\contrib\chat\test\browser\widget\input\modelPicker\modelPickerTabbedWidget.test.ts` — 164 passing.
- `pnpm run oxlint` по изменённым `modelProviderIcons.ts` и `modelProviderIcons.test.ts` — без замечаний.
- Временные файлы проб (`C:\project\vegaide\.tmp\...`) удалены; несвязанные изменения других задач в рабочем дереве не тронуты.

## Что можно сделать на стороне `api.vega.chat` (опционально)

Клиент уже подхватывает новые модели автоматически, если вендор маппится в `VENDOR_ICON_SLUGS`. Полностью «без обновления клиента» новые бренды можно поддержать, если шлюз начнёт отдавать в `/api/v1/models` поле `brand_slot` (или `icon_url`) — тогда клиенту достаточно будет использовать это значение. Это серверная задача, в рамках этой работы не реализовывалась.

## Как добавить новый бренд

1. Положить SVG в `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/media/lobehub/<slug>.svg` (желательно цветной — для `background-image`; монохромный с `currentColor` — для `mask-image`).
2. Добавить класс в `lobeModelIcons.css` (`background-image` либо список монохромных с `mask-image`).
3. Для вендора из каталога — добавить маппинг в `VENDOR_ICON_SLUGS` в `modelProviderIcons.ts`; для подбренда/модели — в `MODEL_ICON_SLUG_OVERRIDES`; для моделей без слэша — правило в `LOBE_MODEL_ICON_RULES`.
4. Дополнить тест в `modelProviderIcons.test.ts`.
