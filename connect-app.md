# Подключение приложения к api.vega.chat

Для подключения с готовым ключом укажи Base URL
`https://api.vega.chat/api/v1` и передавай `Authorization: Bearer <ключ VEGA>`.
Пользователь может создать ключ на [странице ключей](https://api.vega.chat/keys).
Для входа через сайт используй device flow с именным ключом приложения или
PKCE, если клиент уже поддерживает такой вход. После входа загружай [каталог с ценами](#51-список-моделей)
одним запросом `GET /api/v1/models?include_pricing=1` с ключом VEGA.
Для каталога генераторов изображений добавь `&output_modalities=image`, для смешанного
списка текста и изображений — `&output_modalities=text,image`. Если нужен
щит ПДн, способ его включения зависит от варианта подключения (раздел 1).

> **Статус:** `vegacode`, `vegacli`, `vegaharness`, `vegaide`, `vegamedia`, `pion`,
> `molocode` уже зарегистрированы в коде — весь чеклист раздела 4
> применён в коде (device flow принимает их `client_id`, доступны роуты
> выдачи и отзыва ключей). Шесть чат-приложений
> (`vegacode`/`vegacli`/`vegaharness`/`vegaide`/`pion`/`molocode`) делят одну
> общую переменную `APP_CHAT_ALLOWED_MODELS` (`sharedEnv` в реестре);
> своя `<APP>_ALLOWED_MODELS`, если задана, побеждает общую. Если не заданы
> ни своя, ни общая — пустой env = весь каталог text+image-моделей у
> приложений с флагом `emptyListAllowsTextAndImage` (vegacode/vegacli/
> vegaharness/pion/molocode), fail-closed у `vegaide`.
> Щит ПДн подключён у `officevega` и
> `vegaharness` (`PII_SHIELD_KEY_NAMES=officevega,vegaharness`). Для
> нового приложения — тот же чеклист раздела 4.
>
> Ребренд: `pivega`/`PI-VEGA` → `ion`/`ION` → `pion`/`PION`,
> `opencodevega`/`OpenCode-VEGA` → `molocode`/`MoloCode`. Старые `client_id`,
> роуты `keys/<old>` и имена
> ключей остаются deprecated-алиасами (как `vegaoffice` → `officevega`):
> старые сборки продолжают работать, а `normalizeKeyName` связывает старые имена с группой приложения.
>
> План: выбираешь путь (A/B/C, раздел 1) → заводишь приложение на сервере
> (раздел 4) → прописываешь список моделей в env (раздел 2) → даёшь клиенту
> ТЗ (разделы 5–9) → проверяешь подключение (раздел 11).
>
> Для проверки device flow войди через `/device` и выбери доступный кошелёк.
> Убедись, что выданный ключ открывает каталог с ценами в рамках настроек
> приложения, а после выхода получает 401. Для приложения со щитом проверь
> восстановление ФИО в ответе. Для PKCE проверь обмен кода через `/api/v1/auth/keys`
> и доступ к общему каталогу.

---

## 0. Как это устроено сейчас (officevega — эталон)

```
Приложение ──► POST /api/auth/device/code (client_id=officevega)
     │         Пользователь подтверждает код на https://api.vega.chat/device
     │         Приложение забирает session-token (poll /api/auth/device/token)
     ├───────► POST /api/v1/keys/officevega (Bearer session-token) → { id, key: sk-apivega-... }
     │         Ключ хранится ТОЛЬКО в приложении, пользователю не показывается
     ├───────► GET /api/v1/models?include_pricing=1&output_modalities=text,image (Bearer ключ VEGA)
     │         data[].id для генерации, data[].vega_pricing для отображения цены
     ├───────► POST /api/v1/chat/completions (Bearer ключ VEGA)
     │         + X-Vega-Anonymize: true + X-Vega-Session для защищённого диалога
     └───────► выход: POST /api/v1/keys/officevega/revoke (Bearer sk-apivega-...) → ключ disabled
```

Та же схема уже работает для `vegacode`, `vegacli`, `vegaharness`, `vegaide`,
`vegamedia`, `pion`, `molocode` — у каждого свой `client_id`, роут
`keys/<app>` и env-список.

Ключевые файлы (все пути — от корня `api.vega.chat`):

| Слой | Файл | Что там |
|---|---|---|
| Device flow whitelist | `src/lib/auth.ts` | `deviceAuthorization({ verificationUri: "/device", validateClient })` — принимает `officevega`, `vegaoffice`, `vegacode`, `vegacli`, `vegaharness`, `vegaide`, `vegamedia`, `pion`, `molocode` (+ legacy `ion`, `pivega`, `opencodevega`) |
| Страница подтверждения device | `src/app/device/page.tsx` | `CLIENT_NAMES = { officevega, vegaoffice, vegacode: "Vega Code", vegacli: "Vega CLI", vegaharness: "Vega Harness", vegaide: "Vega IDE", vegamedia: "Vega Media", pion: "PION", molocode: "MoloCode", ion: "PION", pivega: "PION", opencodevega: "MoloCode" }` |
| PKCE-страница `/auth` | `src/app/auth/page.tsx`, `src/lib/pkce-auth-codes.ts`, `src/app/api/v1/auth/keys/route.ts` | OpenRouter-совместимый OAuth: `callback_url` + `code_challenge` (S256) → одноразовый `code` (10 мин) → `POST /api/v1/auth/keys` → `{ key }` |
| Выдача / отзыв ключей | `src/lib/officevega-keys.ts` | `OFFICEVEGA_KEY_NAME` + `VEGACODE_KEY_NAME`/`VEGACLI_KEY_NAME`/`VEGAHARNESS_KEY_NAME`/`VEGAIDE_KEY_NAME`/`VEGAMEDIA_KEY_NAME`/`PION_KEY_NAME` (`PION`)/`MOLOCODE_KEY_NAME` (`MoloCode`), `LEGACY_APP_KEY_NAMES`/`PION_LEGACY_KEY_NAMES`/`MOLOCODE_LEGACY_KEY_NAMES` (группы `APP_KEY_GROUPS`), `normalizeKeyName`, `mintNamedApiKey`, `revokeNamedApiKeys`, `revokeApiKeyById` |
| Роуты ключей | `src/app/api/v1/keys/<app>/route.ts`, `.../revoke/route.ts` для `officevega` (+ алиас `vegaoffice/`), `vegacode`, `vegacli`, `vegaharness`, `vegaide`, `vegamedia`, `pion` (+ алиасы `ion`/ и `pivega/`), `molocode` (+ алиас `opencodevega/`) | POST выдача по session-token, POST отзыв по `sk-apivega-...` (self) или session-token (для четырёх групп устройств — ключи этой сессии) |
| Дашборд | `src/app/dashboard/keys/actions.ts`, `src/app/dashboard/keys/key-list.tsx` | Удаление отзывает ключ. Переименование меняет `display_name`, сохраняя служебное `name` для whitelist и щита ПДн. |
| Каталог и цены | `src/app/api/v1/models/route.ts`, `src/app/api/v1/pricing/route.ts`, `src/lib/app-pricing.ts` | Обе выдачи используют одни тарифы и проверяют доступ для каждого запроса |
| Whitelist моделей | `src/lib/model-whitelist.ts` | `APP_WHITELIST_ENV`: имя ключа → `{env, emptyListAllowsTextAndImage?, sharedEnv?}` (15 записей); шесть чат-приложений делят `APP_CHAT_ALLOWED_MODELS` через `sharedEnv`. Применяется к `GET /api/v1/models`, `/models/user`, `/models/count`, `/pricing` |
| Щит ПДн | `src/lib/pii/shield.ts` (`shieldApplies`), `src/lib/pii/config.ts` (`PII_SHIELD_KEY_NAMES`, дефолт `officevega`; в `.env` — `officevega,vegaharness`) | Щит включается **по имени ключа + opt-in заголовку `X-Vega-Anonymize: true`** на каждом запросе (guard-URL и `PII_SHIELD_SCOPE=all` — без заголовка). Покрытие: `chat/completions`, `responses`, `messages`, `completions`, `embeddings`, `images`, `decisions` (только `state.*`). `POST /files` под щитом — только `image/*` |
| Алиасы моделей | `src/lib/model-aliases.ts` | Ремап захардкоженных id моделей клиента, если апстрим retired id |
| Детект web search (биллинг) | `src/lib/billing-cost.ts` (`requestIncludesWebSearch`) | `:online`, plugin `*web*`, `web_search_options`, tool `*web_search*` — все формы учитываются в списании |
| Тесты | `src/lib/device-wallet-auth-flow.integration.test.ts`, `src/lib/model-whitelist.test.ts`, `src/app/api/v1/models/route.test.ts`, `src/lib/app-pricing.test.ts` | Вход, кошельки, независимые ключи VEGA IDE, доступные модели и цены |
| ТЗ для клиента | `docs/pii-shield.md` + разделы 7–8 этой доки | Заголовки `X-Vega-Anonymize` + `X-Vega-Session`, таблица ошибок `pii_*`, индикатор щита в UI |

Инварианты (не ломать):

1. Ключ показывается **один раз** при выдаче, хранится только хеш (`hashValue`).
2. Отзыв устанавливает `enabled=false`. При перевыпуске ключа для приложения
   без независимых ключей устройств сервер переносит привязанную историю
   на новый ключ перед удалением предыдущих.
3. PION, VEGA IDE, OFFICE VEGA и VEGA HARNESS получают новый независимый
   ключ при каждой авторизации. Отзыв по session-token затрагивает ключи
   той же сессии, приложения и кошелька. Ключи, выпущенные до привязки к
   сессии, отзываются по самому ключу или из дашборда. Остальные
   приложения при перевыпуске заменяют ключ того же имени в кошельке.
4. Щит fail-closed: недоступен pii-service → ошибка клиенту, наружу ничего не уходит.
5. Словарь меток живёт в pii-service (Redis, TTL 2 ч), изолирован по сессии `k:<hash ключа>:h:<hash X-Vega-Session>`.
6. Whitelist — это фильтр **каталога**, а не брандмауэр: `/models` и `/pricing`
   отдают только разрешённое, но запрос с моделью вне списка пока не
   блокируется. Дисциплина — на клиенте (или добавь проверку в роут
   `chat/completions` по `isModelVisibleForAppKey`/`getAppModelScope`,
   если нужен hard-block).
7. `POST /api/v1/keys` и `POST /api/v1/auth/keys` принимают только API-ключ /
   PKCE-код — session-token из device flow туда не подходит; именные ключи
   выдаются только в роутах `keys/<app>` через `auth.api.getSession`.

---

## 1. Выбор пути: A (guard-URL), B (device flow), C (PKCE)

| | A — через guard-URL | B — как officevega (свой client_id) | C — PKCE `/auth` (OpenRouter-совместимый) |
|---|---|---|---|
| Изменения на сервере | **Ноль.** Любой обычный ключ из дашборда | Чеклист раздела 4 (~30 мин на приложение) | **Ноль.** Страница `/auth` уже работает |
| Щит ПДн | Всегда (выбором URL `/api/guard/...`) | Opt-in на запросе: `X-Vega-Anonymize: true` (имя ключа в `PII_SHIELD_KEY_NAMES`, раздел 8) | Только через guard-URL или `PII_SHIELD_SCOPE=all` — ключ получает имя `oauth:<label>`, в `PII_SHIELD_KEY_NAMES` его нет |
| Свой список моделей | Нет (общий каталог) | Да (`<APP>_ALLOWED_MODELS`, раздел 2) | Нет (`oauth:*` имена не в `APP_WHITELIST_ENV`) |
| Авторизация | Пользователь вводит свой ключ из личного кабинета | `/device`, RFC 8628 — код на сайте | `/auth?callback_url=...&code_challenge=...` — редирект обратно в приложение |
| Когда выбирать | Бот, интеграция, MVP, тест щита | Десктоп/мобильное приложение с логином и своим каталогом | Готовые OpenRouter-клиенты (Cline-подобные), CLI с localhost-redirect |
| BaseURL клиента | `https://api.vega.chat/guard/v1` | `https://api.vega.chat/api/v1` | `https://api.vega.chat/api/v1` |

Для ручного подключения используй ключ из личного кабинета с базовым URL
`https://api.vega.chat/api/v1`. Вариант **A** включает щит ПДн через guard-URL.
Вариант **C** подходит клиентам с OpenRouter-PKCE (редирект в браузер и обмен
кода), которым достаточно общего каталога.

### Путь A (5 минут, без правок сервера)

```python
from openai import OpenAI
client = OpenAI(base_url="https://api.vega.chat/guard/v1", api_key="<обычный ключ из дашборда>")
```

Плюс заголовок `X-Vega-Session: <uuid-диалога>` на каждый запрос. Дальше —
клиентское ТЗ из разделов 5–9.

### Путь C (PKCE, 0 правок сервера)

Совместим с OpenRouter: любой клиент, умеющий `https://openrouter.ai/auth`,
работает и с `https://api.vega.chat/auth`.

1. Приложение генерирует `code_verifier` (random 32–96 байт) и
   `code_challenge = base64url(sha256(verifier))`.
2. Открывает браузер:
   `https://api.vega.chat/auth?callback_url=<myapp://callback или http://localhost:PORT/cb>&code_challenge=<challenge>&code_challenge_method=S256&key_label=<myapp>`
   (`callback_url` можно опустить — код покажется на экране для ручного ввода).
3. Пользователь жмёт «Разрешить» → редирект `callback_url?code=pkce-...`.
4. Обмен: `POST /api/v1/auth/keys` `{ code, code_verifier, code_challenge_method: "S256" }` → `{ key: "sk-apivega-...", user_id }`.
   Код одноразовый, TTL 10 минут. Имя ключа — `oauth:<key_label|host callback_url>`
   или `oauth-key` без имени приложения. Это
   обычный пользовательский ключ: удаляемый из дашборда, без whitelist и без щита по имени.

---

## 2. Списки моделей приложений (env)

### 2.1. Механика

`src/lib/model-whitelist.ts` держит реестр `APP_WHITELIST_ENV`:
**имя ключа → env-переменная** со списком моделей. Когда запрос аутентифицирован
ключом с таким именем, выдача моделей сужается до списка.

- Формат env — id через запятую, пробелы обрезаются. `vendor/*` совпадает
  с префиксом вендора. Оба маршрута сопоставляют `id` и `canonical_slug`,
  если он есть в соответствующем каталоге. Для генерации бери `data[].id` из
  ответа сервера. Итоговый список зависит ещё и от запрошенной модальности.
- Fail-closed: приложение зарегистрировано, а env пуст/не задан →
  **пустой список**, не весь каталог. WARN в лог. Исключение —
  `vegacode`/`vegacli`/`vegaharness`/`pion`/`molocode`
  (`emptyListAllowsTextAndImage`): пустой env открывает весь каталог
  text+image-моделей (`output_modalities` ∋ `text` или `image`).
- `LEGACY_WHITELIST_ENV`: старое имя переменной читается, если новое не задано
  (у officevega — `VEGAOFFICE_ALLOWED_MODELS` как фолбэк, у pion —
  `ION_ALLOWED_MODELS`).
- Общая переменная (`sharedEnv`): шесть чат-приложений
  (`vegacode`/`vegacli`/`vegaharness`/`vegaide`/`pion`/`molocode` + алиасы)
  делят `APP_CHAT_ALLOWED_MODELS`. Порядок чтения: своя переменная →
  legacy-алиас → общая → пустое поведение выше. Общая читается только когда
  своя **не задана**: явно пустая своя переменная блокирует наследование
  (осознанный отказ от общей). `officevega` и `vegamedia` общую не читают.
- Применяется к: `GET /api/v1/models`, `GET /api/v1/models/user`,
  `GET /api/v1/models/count`, `GET /api/v1/pricing`.
- НЕ применяется к: `/images/models`, `/videos/models`, `/embeddings/models`
  (там только глобальный фильтр заблокированных) и к самим генерациям —
  см. инвариант 6.

### 2.2. Реестр приложений

| Приложение | client_id / имя ключа | Env-список моделей | Назначение | Щит |
|---|---|---|---|---|
| officevega | `officevega` (старый client_id `vegaoffice`, `getoffice` и `genoffice` только для нормализации имён ключей) | `OFFICEVEGA_ALLOWED_MODELS` (фолбэк `VEGAOFFICE_ALLOWED_MODELS`) | Офисный агент: чат + правки документов + картинки | да |
| vegacode | `vegacode` | `APP_CHAT_ALLOWED_MODELS` (общая; своя `VEGACODE_ALLOWED_MODELS`, если задана, побеждает) — ни своя, ни общая не заданы = весь text+image каталог | Кодовый агент: codegen, правки, tool-цикл | нет |
| vegacli | `vegacli` | `APP_CHAT_ALLOWED_MODELS` (общая; своя `VEGACLI_ALLOWED_MODELS`, если задана, побеждает) — ни своя, ни общая не заданы = весь text+image каталог | CLI-клиент VEGA: терминальный чат/агентные запросы | нет |
| vegaharness | `vegaharness` | `APP_CHAT_ALLOWED_MODELS` (общая; своя `VEGAHARNESS_ALLOWED_MODELS`, если задана, побеждает) — ни своя, ни общая не заданы = весь text+image каталог | Агентный рантайм (оркестрация, MCP-tools) | да |
| vegaide | `vegaide` | `VEGAIDE_ALLOWED_MODELS` → `APP_CHAT_ALLOWED_MODELS`, если своя не задана. Если выбранный список пуст, каталог пуст | IDE-ассистент: чат + автодополнение + inline-edit | нет |
| vegamedia | `vegamedia` | `VEGAMEDIA_ALLOWED_MODELS` — список image-моделей | Медиа-редактор: генерация/редакт картинок, видео, аудио | нет (можно включить) |
| pion | `pion` (ключ `PION`; legacy-алиасы `ion`/`ION`, `pivega`/`PI-VEGA`) | `APP_CHAT_ALLOWED_MODELS` (общая; своя `PION_ALLOWED_MODELS`, фолбэк `ION_ALLOWED_MODELS`, если заданы, побеждают) — ни своя, ни общая не заданы = весь text+image каталог | PION-ассистент (CLI AI-agent) | нет |
| molocode | `molocode` (ключ `MoloCode`; legacy-алиасы `opencodevega`/`OpenCode-VEGA`) | `APP_CHAT_ALLOWED_MODELS` (общая; своя `MOLOCODE_ALLOWED_MODELS`, если задана, побеждает) — ни своя, ни общая не заданы = весь text+image каталог | MoloCode-клиент | нет |

Используй `client_id` в нижнем регистре. Для `pion` и `molocode` сервер
по умолчанию задаёт служебные имена
`PION` и `MoloCode`. Старые имена
`ION`/`PI-VEGA`/`OpenCode-VEGA` и slug-варианты `normalizeKeyName` складывает
в ту же группу. Щит включается
добавлением имён в `PII_SHIELD_KEY_NAMES` — сейчас там `officevega` и
`vegaharness`; `vegamedia` можно добавить при необходимости,
`vegacode`, `vegacli`, `vegaide`, `pion`, `molocode` — без щита.

### 2.3. Настройка списков в env бэкенда

Актуальные id смотри в `GET https://api.vega.chat/api/v1/models` или на
странице каталога. Пример списка для officevega:

```bash
OFFICEVEGA_ALLOWED_MODELS="deepseek/deepseek-v4.1-flash,z-ai/glm-5.3-flash"
```

Для общего списка шести чат-приложений задай `APP_CHAT_ALLOWED_MODELS`.
Для отдельного списка VEGA IDE задай `VEGAIDE_ALLOWED_MODELS`. При запросе
с именным ключом `vegaide` сервер читает эти переменные и возвращает модели
в `GET /api/v1/models`. Явное `VEGAIDE_ALLOWED_MODELS=""` отключает
наследование и даёт пустой список. Если обе переменные отсутствуют, список
у VEGA IDE также пуст. Чтобы вернуть общий список, удали
строку `VEGAIDE_ALLOWED_MODELS` из окружения и примени изменения по разделу 4.
Подставь в пример ниже реальные id моделей.

```bash
# --- шесть чат-приложений: ОДИН общий список ---
# (своя <APP>_ALLOWED_MODELS, если задана, побеждает общую;
#  legacy-фолбэк для PION — ION_ALLOWED_MODELS)
APP_CHAT_ALLOWED_MODELS="<vendor>/<chat-model-1>,<vendor>/<chat-model-2>,..."

# --- необязательные per-app переопределения (пример) ---
# VEGACODE_ALLOWED_MODELS="<vendor>/<code-model-1>,..."
# VEGAIDE_ALLOWED_MODELS="<vendor>/<fim-or-fast-model-1>"

# --- vegamedia: генерация и редактирование изображений + vision ---
VEGAMEDIA_ALLOWED_MODELS="<vendor>/<image-gen-model-1>,<vendor>/<image-edit-model-1>,<vendor>/<vision-model-1>"

# Щит ПДн для officevega и vegaharness (vegamedia можно добавить;
# vegacode, vegacli, vegaide, pion, molocode — без щита):
PII_SHIELD_KEY_NAMES=officevega,vegaharness
```

Советы:

- `vendor/*` разрешает весь вендор — удобно для песочницы, не для прода.
- Выбирай `id` или `canonical_slug` из фактической выдачи нужной модальности.
  Сервер сравнивает строки целиком, включая дату и суффикс.
- Для выбора изображений в VEGA Media используй `/models?include_pricing=1&output_modalities=image`.
  Дополнительные характеристики из `/images/models` присоединяй только к уже
  полученным моделям по `id`. Подробности в разделе 6.4.

---

## 3. Авторизация пользователя через сайт (путь B, device flow)

RFC 8628 через better-auth `deviceAuthorization`. Срок кода 10 минут,
интервал опроса 5 сек (slow_down enforced).

### Шаги для клиента

В примере используется `vegacode`. Для VEGA IDE замени его на `vegaide` в
обоих запросах с `client_id`, в пути выдачи ключа и в пути отзыва.
Маршруты входа начинаются с `/api/auth/`, маршруты ключей и каталога с
`/api/v1/`. Все пути в этой схеме отсчитываются от `https://api.vega.chat`.

В десктопном приложении выполняй запросы `/api/auth/device/*` из нативного
HTTP-клиента или основного процесса. Для WebView на другом домене эти
маршруты не отдают разрешающие CORS-заголовки. В браузере пользователь
открывает страницу подтверждения. Для POST с JSON указывай
`Content-Type: application/json`.

1. `POST /api/auth/device/code`
   `{ "client_id": "vegacode", "scope": "api" }` →
   `{ device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval }`.
2. Показать пользователю `user_code` + ссылку
   `https://api.vega.chat/device?user_code=XXXX-XXXX`
   (или открыть `verification_uri_complete`).
   Страница `/device` сама отправит на `/login`, если пользователь не вошёл.
   Если пользователь состоит в бизнес-группе, там же показывается выбор
   источника списаний: личный счёт (default) или бизнес-счёт компании.
   Выбор серверно сохраняется на `device_code.company_id`, при обмене
   переносится в `session.company_id`; клиенту ничего дополнительно
   передавать не нужно. Код также можно ввести вручную на сайте — поле
   «Код авторизации приложения» на вкладке «Ключи» в `/dashboard`
   (8 ячеек, переход на `/device` по заполнении).
   Подпись «приложение X» берётся из `CLIENT_NAMES` (раздел 4, правка 2).
3. Poll `POST /api/auth/device/token` каждые `interval` сек:
   `{ "grant_type": "urn:ietf:params:oauth:grant-type:device_code", "device_code": "...", "client_id": "vegacode" }`.
   Пока ждём — `400 { "error": "authorization_pending" }`. При
   `slow_down` увеличь интервал дальнейших опросов на 5 секунд.
   При `expired_token`, `access_denied` или `invalid_grant` останови опрос.
   После подтверждения — `200 { "access_token": "<session-token>", ... }`.
4. С session-token: `POST /api/v1/keys/vegacode` с
   `Authorization: Bearer <session-token>` → `{ id, key: "sk-apivega-..." }`.
   Отправь JSON `{}` с `Content-Type: application/json`. Оставь имя серверу.
   У `vegacode`, `vegacli`, `vegamedia`, `molocode` произвольное `body.name`
   меняет служебное имя и может отключить фильтр каталога приложения.
   Сохрани `key` в защищённом хранилище. Не выводи токены в UI и логи.
   Для каталога, цен и генерации используй только полученный `key`.
   Повторно используй его при запуске. Не запрашивай новый при каждом
   открытии окна или обновлении каталога.

   У VEGA IDE, Office, PION и VEGA Harness каждая авторизация создаёт
   независимый ключ. У остальных приложений повторная выдача заменяет
   прежний ключ того же имени в том же кошельке. Другой экземпляр клиента
   со старым ключом в таком случае получит 401.
5. Выход: `POST /api/v1/keys/vegacode/revoke` с
   `Authorization: Bearer <sk-apivega-...>` → `{ success: true, revoked: 1 }`,
   стереть ключ и каталог локально. Отмени незавершённые загрузки.

Полезные эндпоинты с этим ключом: `GET /api/v1/key` (инфо ключа),
`GET /api/v1/account` (email, баланс, имя ключа).
Проверить служебное имя можно в поле `keyName` ответа `/account`.
Для пути B заголовок `X-Vega-Anonymize: true` включает щит на поддерживаемых
запросах только для настроенных имён ключей (разделы 7–8).

---

## 4. Серверный чеклист «завести приложение» (путь B)

Шесть правок (последняя — только env). **Для `vegacode`, `vegacli`,
`vegaharness`, `vegaide`, `vegamedia`, `pion`, `molocode` все применены** —
каждая правка помечена ✅.
Чеклист остаётся рецептом для любого следующего `myapp`: те же шесть
шагов с его именем.

### Правка 1. Whitelist device-flow — `src/lib/auth.ts` ✅

```ts
validateClient: (clientId) =>
  ["officevega", "vegaoffice", "vegacode", "vegacli", "vegaharness", "vegaide", "vegamedia", "pion", "molocode", "ion", "pivega", "opencodevega"].includes(clientId),
```

Иначе клиент получит `400 invalid_client` на `POST /api/auth/device/code`.

### Правка 2. Подписи на странице подтверждения — `src/app/device/page.tsx` ✅

```ts
const CLIENT_NAMES: Record<string, string> = {
  officevega: "officevega",
  vegaoffice: "officevega",
  vegacode: "Vega Code",
  vegacli: "Vega CLI",
  vegaharness: "Vega Harness",
  vegaide: "Vega IDE",
  vegamedia: "Vega Media",
  pion: "PION",
  molocode: "MoloCode",
  ion: "PION",
  pivega: "PION",
  opencodevega: "MoloCode",
};
```

### Правка 3. Роуты выдачи/отзыва ключей — по папке на приложение ✅

Уже созданы: `src/app/api/v1/keys/vegacode/`, `.../vegacli/`,
`.../vegaharness/`, `.../vegaide/`, `.../vegamedia/`, `.../pion/`,
`.../molocode/` — каждый с `route.ts` и `revoke/route.ts`.
Дефолт имени вынесен в константы `VEGACODE_KEY_NAME`, `VEGACLI_KEY_NAME`
и т.д. в `src/lib/officevega-keys.ts`. Для нового `myapp`:

```bash
cp -r src/app/api/v1/keys/officevega src/app/api/v1/keys/myapp
```

В обоих роутах заменить дефолт имени: `OFFICEVEGA_KEY_NAME` → константу
приложения, экспортированную из `src/lib/officevega-keys.ts` (функции уже
принимают `name` параметром):

```ts
export const MYAPP_KEY_NAME = "myapp"; // в src/lib/officevega-keys.ts
// ...
let name = MYAPP_KEY_NAME; // вместо OFFICEVEGA_KEY_NAME в обоих роутах
```

`mintNamedApiKey` возвращает ключ один раз. Для приложения с независимыми
ключами добавь группу в `DEVICE_KEY_GROUPS` и передавай `session.session.id`
при выдаче и отзыве по session-token. В качестве `name` передавай
служебное имя приложения, а введённую пользователем метку — как
`displayName`. Для старых имён приложения используй legacy-алиасы по
образцу `LEGACY_APP_KEY_NAMES`.

### Правка 4. Группы ключей в дашборде

`DEVICE_KEY_GROUPS` задаёт заголовки приложений. Дашборд показывает под ними
активные ключи с расходами. Отозванные ключи сохраняют связь с логами.

### Правка 5. Реестр whitelist моделей — `src/lib/model-whitelist.ts` ✅

```ts
const APP_CHAT_SHARED_ENV = "APP_CHAT_ALLOWED_MODELS";

const APP_WHITELIST_ENV: Record<string, AppWhitelistConfig> = {
  officevega: { env: "OFFICEVEGA_ALLOWED_MODELS" },
  vegaoffice: { env: "OFFICEVEGA_ALLOWED_MODELS" },
  vegacode: { env: "VEGACODE_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  vegacli: { env: "VEGACLI_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  vegaharness: { env: "VEGAHARNESS_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  vegaide: { env: "VEGAIDE_ALLOWED_MODELS", sharedEnv: APP_CHAT_SHARED_ENV },
  vegamedia: { env: "VEGAMEDIA_ALLOWED_MODELS" },
  pion: { env: "PION_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  ion: { env: "PION_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  "pi-vega": { env: "PION_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  pivega: { env: "PION_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  molocode: { env: "MOLOCODE_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  "molo-code": { env: "MOLOCODE_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  "opencode-vega": { env: "MOLOCODE_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
  opencodevega: { env: "MOLOCODE_ALLOWED_MODELS", emptyListAllowsTextAndImage: true, sharedEnv: APP_CHAT_SHARED_ENV },
};
```

У приложений с `emptyListAllowsTextAndImage` пустой env НЕ fail-closed —
`getAppModelScope` возвращает `all-text-image` и каталог ограничивается
моделями с output-модальностью `text` или `image`
(`isSupportedTextOpenRouterTarget` ИЛИ `isSupportedImageOpenRouterTarget`).

### Правка 6. env — списки моделей + щит (без кода) ✅ (заполнители)

См. блок раздела 2.3 — в `.env` уже стоят `APP_CHAT_ALLOWED_MODELS` (общий
список шести чат-приложений), отдельный `VEGAIDE_ALLOWED_MODELS`, `OFFICEVEGA_ALLOWED_MODELS` и
`VEGAMEDIA_ALLOWED_MODELS` для first-party приложений и
`PII_SHIELD_KEY_NAMES=officevega,vegaharness`. Список читается динамически на
каждый вызов из окружения процесса. При изменении только env обнови нужные
переменные в корневом `.env` и копии `.env` активного blue/green-релиза,
затем перезапусти backend или выполни штатный деплой. Проверь
`PII_SHIELD_SCOPE=office` (по умолчанию) и `PII_SHIELD_ENABLED=true`.

### Опционально

- `src/lib/model-aliases.ts` — если клиент шьёт фиксированные id моделей
  (capability-слоты), иначе retired id → 404.
- `src/app/api/v1/images/models/route.ts`, `videos/models/route.ts` —
  `applyAppModelWhitelist(data, apiKeyRecord?.name)`, если медиа-пикер
  приложения тоже должен быть урезан.
- Для нового приложения добавь проверки авторизации и видимости моделей
  по образцу тестов раздела 11.

---

## 5. API для клиента: модели, параметры, tools

Для OpenAI-совместимого клиента укажи Base URL
`https://api.vega.chat/api/v1`. Для HTTP-запросов передавай
`Authorization: Bearer <ключ VEGA>` и, если отправляешь JSON,
`Content-Type: application/json`. Для атрибуции приложения можно добавить
`HTTP-Referer` с URL и `X-Title` с названием. Заголовки щита ПДн описаны
в разделе 7.

### 5.1. Список моделей

Загружай модели и клиентские цены **одним GET на каталог** после получения
ключа. Выбери строку под задачу приложения. Все пути в таблице указаны
относительно `https://api.vega.chat/api/v1`. Для генерации через guard-URL можно
загрузить тот же каталог через `https://api.vega.chat/guard/v1/models?include_pricing=1`.

| Что показывает приложение | Путь |
|---|---|
| Чат и код, включая VEGA IDE | `/models?include_pricing=1` |
| Текст и генерация изображений в одном списке, например Office | `/models?include_pricing=1&output_modalities=text,image` |
| Генерация изображений, например VEGA Media | `/models?include_pricing=1&output_modalities=image` |

Модальность относится к **выходу** модели. Модель, которая принимает
картинки и отвечает текстом, подходит для чата. Обычная выдача может
пропустить модели, которые только генерируют изображения. Список в env
фильтрует результат запроса и сам по себе не добавляет в него модели.

Пример для VEGA IDE. В `VEGA_API_KEY` передай ключ приложения из шага 4
раздела 3. Если SDK удаляет нестандартные поля, прочитай исходный JSON
через HTTP-клиент.

```bash
curl -fsS 'https://api.vega.chat/api/v1/models?include_pricing=1' \
  -H "Authorization: Bearer ${VEGA_API_KEY}"
```

- В запрос генерации передавай `data[].id` без изменений. Сохрани суффиксы
  `:free` и `:batch`. Не добавляй префикс `openrouter/`.
- В интерфейсе показывай `data[].vega_pricing` по [таблице полей](#57-цены-моделей-в-рублях-и-долларах).
  Например, цена за миллион входных токенов в рублях лежит в
  `model.vega_pricing?.prompt_rub_per_1m`. Исходное поле `pricing` сохранено
  для совместимости и не содержит клиентскую наценку VEGA.
- При `vega_pricing: null` оставь модель в списке с пометкой «Цена недоступна».
  Так бывает у псевдонимов `latest` и отдельных вариантов `:batch` без
  локального тарифа. Не подставляй цену базовой модели или ноль.
- Для ключей приложений сервер применяет `offset` и `limit` после фильтрации
  по списку доступа. Для короткого списка опусти оба параметра.
- Если нужны только модели, используй `GET /models` с ключом. Без ключа
  этот маршрут возвращает публичный каталог. Запрос с `include_pricing=1`
  требует ключ и без него вернёт 401. Не переключайся на публичный каталог
  при ошибке авторизации или пустом списке.

**Повторное открытие списка**

Разделяй состояние по серверу, приложению,
активному ключу и параметрам запроса. Для идентификации ключа подойдёт
`id` из ответа выдачи. Совмещай одновременные загрузки в один запрос
и переиспользуй результат в памяти открытого приложения, например до
5 минут. Ответ помечен `private, no-store`. Не сохраняй его в общем
HTTP-кэше, на диске или в localStorage. При смене ключа, кошелька или
выходе сбрось состояние и игнорируй запоздавшие ответы предыдущей сессии.

**Ошибки загрузки**

На 401 проверь, что отправлен действующий ключ VEGA.
При 429 учитывай `Retry-After` в секундах, если он доступен. При сетевом
сбое или 5xx повтори общую загрузку с увеличивающейся задержкой и случайным
разбросом, максимум два повтора. Не запускай запросы на каждую модель.
В браузере и WebView передавай Bearer без cookie (`credentials: "omit"`).
Браузер может сам отправить предварительный OPTIONS. Если GET отсутствует,
проверь статус OPTIONS и явное разрешение `Authorization` в
`Access-Control-Allow-Headers`.

Для подробностей выбранной модели есть `GET /api/v1/model/{author}/{slug}`
и `GET /api/v1/models/{author}/{slug}/endpoints`. Для построения списка
и отображения цен эти запросы не нужны.

### 5.2. Параметры генерации (`POST /chat/completions`)

Тело: `model` или `models` (fallback-список, до 50), `messages` или
`prompt`, `stream`. Все sampling-параметры проксируются апстриму;
не заданное не подменяется дефолтом сервера.

| Параметр | Тип | Смысл |
|---|---|---|
| `temperature` | float 0–2 (принимаем до 5) | Креативность |
| `top_p` | float (0,1] | Nucleus-сэмплинг |
| `top_k` | int ≥1 | Жёсткий топ-k (не для OpenAI-моделей) |
| `min_p`, `top_a` | float 0–1 | Альтернативные пороги сэмплинга |
| `frequency_penalty`, `presence_penalty` | float −2..2 | Штрафы повторов |
| `repetition_penalty` | float (0,2] | Штраф повторов (не-OpenAI) |
| `seed` | int | Детерминизм (не гарантирован всеми провайдерами) |
| `max_tokens` / `max_completion_tokens` | int | Лимит токенов ответа |
| `stop` | string \| string[] | Стоп-последовательности |
| `logit_bias` | map token→−100..100 | Смещение логитов |
| `logprobs`, `top_logprobs` | bool, int 0–20 | Лог-вероятности токенов |
| `response_format` | `{type:"json_object"}` \| `{type:"json_schema", json_schema:{name,strict,schema}}` | JSON-mode / structured output |
| `structured_outputs` | bool | Флаг поддержки structured outputs |
| `reasoning` | `{enabled, effort, max_tokens, exclude}` | Управление reasoning-моделями |
| `reasoning_effort` | `xhigh\|high\|medium\|low\|minimal\|none` | OpenAI-стиль effort |
| `include_reasoning` | bool | Устаревший синоним `reasoning.exclude=false` |
| `verbosity` | `low\|medium\|high\|xhigh\|max` | Многословность ответа |
| `prediction` | `{type:"content", content:"..."}` | Predicted output (ускорение правок) |
| `user` | string | Идентификатор конечного пользователя |

Reasoning-пример: `{"model": "...", "messages": [...], "reasoning": {"effort": "high"}}`
или `{"reasoning": {"max_tokens": 8000}}` — бюджет мышления в токенах;
`"exclude": true` — модель думает, но токены рассуждений не возвращаются.

### 5.3. Function calling (клиентские tools)

```json
{
  "model": "openai/gpt-4o",
  "messages": [{"role": "user", "content": "Какая погода в Париже?"}],
  "tools": [{
    "type": "function",
    "function": {
      "name": "get_weather",
      "description": "Get weather for a city",
      "parameters": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}
    }
  }],
  "tool_choice": "auto",
  "parallel_tool_calls": true
}
```

`finish_reason: "tool_calls"` → выполняешь функцию → шлёшь
`{"role":"tool","tool_call_id":"...","content":"..."}` следующим ходом.
`tool_choice`: `none`/`auto`/`required`/`{type:"function",function:{name}}`.
Под щитом ПДн `tool_calls[].function.arguments` обезличиваются и
восстанавливаются как JSON — клиент ничего не декодирует.

### 5.4. Server tools и plugins (web search и др.)

**Веб-поиск — актуальный способ** (server tool в массиве `tools`):

```json
{
  "model": "anthropic/claude-sonnet-4.6",
  "messages": [{"role": "user", "content": "Что нового в React?"}],
  "tools": [{"type": "openrouter:web_search", "parameters": {
    "engine": "auto",
    "max_results": 5,
    "allowed_domains": ["react.dev"]
  }}]
}
```

`parameters` (всё опционально): `engine` = `auto|native|exa|parallel|firecrawl|perplexity`,
`max_results` (def 5, Perplexity ≤20), `max_total_results` (def 50),
`max_uses`, `allowed_domains`/`excluded_domains` (взаимоисключающие),
`max_characters`, `search_context_size` = `low|medium|high`.
Шорткаты `web_search`, `web_search_preview`, `web_search_20250305`
авто-конвертируются в `openrouter:web_search`.

Другие server tools: `openrouter:web_fetch` (забрать страницу/PDF по URL,
`parameters.max_uses`), `openrouter:subagent` (делегировать подзадачу дешёвой
модели, `parameters.model`), `openrouter:image_generation`,
`openrouter:experimental__search_models`.

**Устаревшие, но рабочие способы поиска:**

- `plugins: [{"id": "web", "engine": "exa", "max_results": 5, "include_domains": [...], "exclude_domains": [...]}]`
- Суффикс модели `"openai/gpt-4o:online"`.
- `web_search_options: {"search_context_size": "medium"}` — нативный поиск у поддерживающих провайдеров.

Все формы детектируются биллингом (`requestIncludesWebSearch`: `:online`,
plugin `*web*`, `web_search_options`, tool `*web_search*`) — surcharge
считается по `usage.cost_details.web_search_cost` /
`usage.server_tool_use.web_search_requests`.

**Прочие plugins** (массив `plugins` рядом с `tools`):
`{"id": "file-parser"}` — парсинг PDF (в т.ч. `pdf.engine`),
`{"id": "response-healing"}` — починка битого JSON ответа,
`{"id": "context-compression"}` — сжатие длинного контекста.

Для x-ai моделей — `x_search_filter` верхнего уровня (фильтры X/Twitter:
`allowed_x_handles`, `from_date`, `enable_image_understanding` и др.).

### 5.5. Маршрутизация и fallback

```json
{"models": ["openai/gpt-4o", "anthropic/claude-sonnet-4.6"], "route": "fallback"}
```

или выбор провайдера:

```json
{"provider": {"order": ["OpenAI", "Anthropic"], "allow_fallbacks": true, "require_parameters": true}}
```

Если клиент не задал `provider`, шлюз сам включает фолбэк на альтернативных
провайдеров (`applyProviderRoutingPreferences`).

### 5.6. Стриминг

`"stream": true` → SSE `data: {...}` до `data: [DONE]`. Комментарии
`: OPENROUTER PROCESSING` (heartbeat) пропускать перед JSON.parse. Шлюз сам
добавляет `stream_options.include_usage` и шлёт heartbeat-кадры. Отмена —
`AbortController`/закрытие соединения (останавливает и биллинг у
поддерживающих провайдеров). `X-Generation-Id` в ответе — id генерации
(`GET /api/v1/generation?id=...` — расходы/модель/токены).

### 5.7. Цены моделей в рублях и долларах

Если уже запрошен `include_pricing=1`, используй вложенный объект
`vega_pricing`. Отдельный маршрут нужен для клиентов, которые получают
модели и цены раздельно. В этом случае загрузи цены **списком** с тем же
ключом. Подходят именной ключ приложения, ключ PKCE или ключ из кабинета.
Даже если генерация идёт через `/guard/v1`, отдельный прайс доступен по
`/api/v1/pricing`.

```bash
curl -fsS 'https://api.vega.chat/api/v1/pricing?limit=1000&page=1' \
  -H "Authorization: Bearer ${VEGA_API_KEY}"
```

Индексируй записи по `id` и присоединяй их к уже загруженным моделям.
Состав локального прайса может отличаться от выдачи моделей.
Параметр `model` подходит для разовой проверки одной цены (раздел 11).
Не вызывай `/pricing?model=…` в цикле по каталогу.

| Параметр | Поведение |
|---|---|
| `model` | Точный `id` выбранной модели. Имеет приоритет над `search`. |
| `search` | Поиск по части `id` или названия модели без учёта регистра. |
| `limit` | Размер страницы от 1 до 1000, по умолчанию 200. |
| `page` | Номер страницы, начиная с 1. По умолчанию 1. |

Ответ содержит `object: "list"`, `data`, `total`, `page` и `total_pages`.
В `data` находятся записи с `id`, `name`, `currency: "RUB"` и ценами в
обеих валютах. Сопоставляй запись цены с моделью из `/models` по `id`.

| Единица тарифа | Поле в рублях | Поле в долларах |
|---|---|---|
| 1 млн входных токенов | `prompt_rub_per_1m` | `prompt_usd_per_1m` |
| 1 млн выходных токенов | `completion_rub_per_1m` | `completion_usd_per_1m` |
| 1 млн выходных токенов изображения | `image_rub_per_1m` | `image_usd_per_1m` |
| 1 млн входных токенов изображения | `image_input_rub_per_1m` | `image_input_usd_per_1m` |
| 1 млн входных аудиотокенов | `audio_input_rub_per_1m` | `audio_input_usd_per_1m` |
| 1 млн выходных аудиотокенов | `audio_output_rub_per_1m` | `audio_output_usd_per_1m` |
| 1 млн токенов чтения входного кэша | `input_cache_read_rub_per_1m` | `input_cache_read_usd_per_1m` |
| 1 млн токенов записи во входной кэш | `input_cache_write_rub_per_1m` | `input_cache_write_usd_per_1m` |
| Запрос | `request_rub` | `request_usd` |
| Сгенерированное изображение при поштучной тарификации | `image_rub` | `image_usd` |

Сервер использует тарифы из каталога, синхронизированного с OpenRouter.
Цена в USD равна тарифу OpenRouter в соответствующих единицах, умноженному
на коэффициент наценки VEGA. Цена в RUB рассчитывается из округлённой цены
в USD по клиентскому курсу VEGA. В ответе курс отдельным полем не передаётся.
`null` означает, что фиксированного тарифа в этих единицах нет. Например,
это бывает у полей кэша, при динамической цене или когда аудио тарифицируется
по длительности. `0` может означать, что этот компонент цены не задан
или равен нулю. По одному нулевому полю нельзя определить цену всей операции.

Сервер применяет фильтр приложения и поиск до пагинации. `total` и
`total_pages` относятся к доступным записям. При необходимости загрузи
следующие страницы по порядку до `total_pages`. При точном запросе
`model` с `page=1` пустой `data` означает, что доступной записи нет.
Для совместимости сервер также распознаёт `canonical_slug` и лишние
префиксы `openrouter/` у старых клиентов. Используй исходный `id`.

Полный пример JSON есть в [API Reference, «Цены моделей в рублях и долларах»](https://api.vega.chat/docs/api#pricing).

---

## 6. Картинки: генерация и редактирование

### 6.1. `POST /api/v1/images` (алиас: `/api/v1/images/generations`)

```bash
curl https://api.vega.chat/api/v1/images \
  -H "Authorization: Bearer <key>" -H "Content-Type: application/json" \
  -d '{"model": "bytedance-seed/seedream-4.5",
       "prompt": "a red panda astronaut floating in space, studio lighting",
       "aspect_ratio": "16:9", "n": 1}'
```

Ответ: `{ created, data: [{ b64_json, media_type }], usage }`.
`"stream": true` → SSE-части (`image_generation.partial_image`) — только у
провайдеров с нативным стримингом, остальные отвечают обычным JSON.

Параметры (схема `model`+`prompt` обязательны, остальное passthrough):

| Параметр | Значения | Смысл |
|---|---|---|
| `n` | int 1–10 | Количество картинок (провайдер может вернуть меньше) |
| `aspect_ratio` | `1:1` … `16:9`, `9:16`, `21:9`, `auto` и др. | Соотношение сторон (клампится под провайдера) |
| `size` | `"512"`, `"1K"`, `"2K"`, `"4K"` или `"2048x2048"` | Шорткат разрешения; явные пиксели — авторитетны (конфликт с `resolution`/`aspect_ratio` → 400) |
| `resolution` | `512`, `1K`, `2K`, `4K` | Ярус разрешения |
| `quality` | `auto`, `low`, `medium`, `high` | Качество рендера |
| `background` | `auto`, `transparent`, `opaque` | Прозрачность требует `output_format` `png`/`webp` |
| `output_format` | `png`, `jpeg`, `webp`, `svg` | Кодировка `b64_json` |
| `output_compression` | 0–100 | Сжатие для jpeg/webp |
| `seed` | int | Детерминизм генерации |
| `provider` | object | Те же preferences, что в чате |
| `stream` | bool | SSE-стрим частичных картинок |

### 6.2. Редактирование — `input_references`

```json
{
  "model": "<image-edit-модель>",
  "prompt": "замени фон на закатный пляж, сохрани человека",
  "input_references": [
    {"type": "image_url", "image_url": {"url": "data:image/png;base64,<...>"}},
    {"type": "image_url", "image_url": {"url": "https://example.com/ref.jpg"}}
  ]
}
```

До 16 референсов, base64 data-URL или http(s). Это и есть image-edit путь.

### 6.3. Альтернатива: картинки через chat/completions

Модели с модальностью `...->image` (поле `architecture.modality` в
`/models`) генерируют картинки прямо в чате; входные картинки —
content-part `{"type": "image_url", "image_url": {"url": "...", "detail": "auto|low|high"}}`
(http-URL или `data:image/...;base64,`). Так работает и «редактирование
диалогом». Под щитом ПДн картинки идут как есть — щит их не обрабатывает
(раздел 7).

### 6.4. Список image-моделей

Для списка с ценами и ограничениями приложения используй
`GET /api/v1/models?include_pricing=1&output_modalities=image`.
`GET /api/v1/images/models` — каталог с `supported_parameters` и
`supported_aspect_ratios`; `GET /images/models/{author}/{slug}/endpoints` —
провайдерные эндпоинты. **Внимание:** этот листинг whitelist приложения не
фильтрует (см. 2.3 и правку «опционально» в разделе 4).

Минимальный баланс-холд для image-запроса — 20 ₽ (chat-модель с image-выводом
— тоже 20 ₽, video — 200 ₽).

---

## 7. Щит ПДн (как у officevega)

### 7.1. Как включается

| Способ | Что делать |
|---|---|
| По имени ключа + заголовку (путь B) | Имя в `PII_SHIELD_KEY_NAMES` (env, читается динамически; уже покрыто правкой 6) **и** `X-Vega-Anonymize: true` на каждом обезличиваемом запросе. Opt-in: без заголовка или при `false`/`0` запрос идёт мимо щита — ПДн уйдут провайдеру в открытую |
| По URL (путь A) | BaseURL `https://api.vega.chat/guard/v1` — щит всегда, для любого ключа, заголовок не нужен |
| Все ключи | `PII_SHIELD_SCOPE=all` — щит независимо от заголовка |

Конфиг сервера: `PII_SERVICE_URL`, `PII_SERVICE_TOKEN`, `PII_SHIELD_ENABLED`
(def `true`), `PII_SHIELD_SCOPE` (def `office`),
`PII_SERVICE_TEXT_TIMEOUT_MS`, `PII_SERVICE_TIMEOUT_MS`, `PII_MAX_TEXT_CHARS`.

### 7.2. Покрытие

| Эндпоинт | Щит |
|---|---|
| `POST /api/v1/chat/completions` | messages, `prompt`, `tool_calls.arguments` (JSON валиден), не-image `file` data-URL; `image_url` и image `file`-парты — без изменений; restore JSON + SSE |
| `POST /api/v1/responses`, `/messages`, `/completions` | Обход пользовательских строк, не-image файловые блоки отклоняются (image-блоки проходят); restore JSON + SSE |
| `POST /api/v1/embeddings`, `/api/v1/images` | Щит на входе, без restore (`embeddings` — векторы, `images` — бинарь) |
| `POST /api/v1/decisions`, `/api/alpha/decisions`, `/api/v1/systemone` | Только `state.*`, таймаут 3 с |
| `POST /api/v1/files` | Только `image/*` (mime/расширение); остальное — `400 pii_attachment_not_allowed` |
| Видео, аудио, изображения любые | Passthrough (картинки щитом не обрабатываются) |

Guard-URL (`/api/guard/v1/...`): `chat/completions`, `responses`, `messages` —
тонкие делегаты, щит форсирован адресом.

### 7.3. `X-Vega-Session` (обязательно)

На защищённых запросах с контентом передавай стабильный id в рамках чата/документа,
новый для нового чата; без ПДн; ≤ 200 символов; на каждом ходе агентного
цикла один и тот же. Без него сессия выводится из первого user-сообщения —
после правки первого сообщения нумерация `#PERSON_N#` плывёт.

### 7.4. Ошибки щита (обязательно обработать)

Формат: `{"error":{"code":"<pii_code>","message":"<по-русски>","type":"pii_shield_error"}}`.

| HTTP | code | Показать пользователю |
|---|---|---|
| 503 | `pii_unavailable` | «Защита персональных данных временно недоступна. Запрос не отправлен, повторите позже» (2–3 ретрая с backoff) |
| 400 | `pii_attachment_not_allowed` | «Вложения этого типа не поддерживаются в режиме защиты ПДн» |
| 413 | `pii_too_large` | «Слишком большой объём для обезличивания. Уменьшите документ» |
| 422 | `pii_extract_failed` | «Не удалось прочитать файл» |
| 400 | `pii_bad_request` | Некорректный запрос к pii-service |

Не ретраить `400/413/422`. Неизвестный код → `error.message` из ответа.
Никогда — тихий «пустой ответ» агента.

### 7.5. Ограничения (показать в справке приложения)

- Восстанавливается каноническая форма значения, падеж может не совпасть.
- Токены, искажённые моделью (регистр, номер), не восстанавливаются.
- Over-masking: слова с заглавной буквы могут замаскироваться как имя.
- Словарь сессии живёт 2 ч (скользящий TTL) — в старом чате метки могут
  стать другими; клиент должен уметь «перечитать документ» штатно.
- Фото без текста, видео и аудио не обезличиваются.

---

## 8. Сервис анонимизации ПДн: использование из приложения

Практический раздел для клиента — актуален для ключей из
`PII_SHIELD_KEY_NAMES` (сейчас `officevega` и `vegaharness`).
Анонимизацию выполняет внутренний pii-service шлюза (`PII_SERVICE_URL`,
по умолчанию `127.0.0.1:8787`, токен `PII_SERVICE_TOKEN`) — публичного API
у него нет. Приложение пользуется сервисом «сквозь» обычные запросы к
`/api/v1/*`: шлюз сам вызывает обезличивание до отправки провайдеру и
восстановление реальных значений в ответе.

```
Клиент ── запрос (реальные ПДн) ──► api.vega.chat ── запрос (#TYPE_N#) ──► провайдер
Клиент ◄── ответ (реальные ПДн) ─── api.vega.chat ◄── ответ (#TYPE_N#) ────┘
        словарь «метка → значение» живёт в Redis pii-service, TTL 2 ч, per-сессия
```

### 8.1. Контракт заголовков

| Заголовок | Значение | Когда слать |
|---|---|---|
| `X-Vega-Anonymize` | `true` / `1` / `yes` / `on` | На каждом запросе app-ключа, который нужно обезличить. Opt-in: без заголовка (или при `false`/`0`) запрос идёт мимо щита — ПДн уйдут провайдеру как есть |
| `X-Vega-Pii-Shield` | то же | Legacy-синоним `X-Vega-Anonymize`; достаточно одного из двух |
| `X-Vega-Session` | стабильный id диалога | На каждом запросе диалога; ≤200 символов, без ПДн в самом id |

Решение — `shieldApplies` (`src/lib/pii/shield.ts`): имя ключа ∈
`PII_SHIELD_KEY_NAMES` **И** заголовок truthy → щит. Два случая без
заголовка: `PII_SHIELD_SCOPE=all` (все ключи) и guard-URL
`/api/guard/v1/*` (любой ключ — щит форсируется адресом).

### 8.2. Сквозной пример

Клиент шлёт обычный `POST /api/v1/chat/completions` с заголовками из 8.1:

```json
{"model": "<модель>",
 "messages": [{"role": "user", "content": "Отредактируй договор: заказчик Иванов Иван Иванович, тел. +7 916 555-35-35"}]}
```

Провайдеру уходит:

```text
Отредактируй договор: заказчик #PERSON_1#, тел. #PHONE_NUMBER_1#
```

Обратная подстановка прозрачна — и в JSON, и в SSE-стриме (рваные метки
склеивает шлюз), и в `tool_calls[].function.arguments` (JSON остаётся
валидным):

```text
Модель вернула: «Внёс правки для #PERSON_1# (#PHONE_NUMBER_1#).»
Клиент видит:   «Внёс правки для Иванов Иван Иванович (+7 916 555-35-35).»
```

### 8.3. Сессия и словарь меток

- `X-Vega-Session` → id сессии `k:<hash ключа>:h:<hash заголовка>` —
  словарь привязан к ключу, чужим id чужие метки не открыть.
- Без заголовка сессия выводится из первого user-сообщения: правка первого
  сообщения создаёт другой словарь, нумерация меток «поплывёт». Поэтому
  заголовок — всегда.
- Один `X-Vega-Session` на весь диалог/агентный прогон, включая шаги
  tool-цикла — тогда `#PERSON_1#` стабильна от первой реплики до
  последнего tool call.
- Словарь живёт 2 ч (скользящий TTL Redis). В давнем «разбуженном» чате
  нумерация может начаться заново — метки не хранить как данные, документ
  перечитывать штатно.

### 8.4. Что попадает под сервис

| Куда | Обезличивается | Restore в ответе |
|---|---|---|
| `chat/completions`: messages, `prompt`, не-image `file` data-URL | да | да |
| `tool_calls[].function.arguments` (в обе стороны) | да | да — JSON остаётся валидным |
| `responses`, `messages`, `completions`: пользовательские строки | да; не-image файловые блоки отклоняются | да |
| `embeddings`, `images` (промпт) | да | нет (векторы/бинарь) |
| `decisions`, `systemone`, `alpha/decisions` | только `state.*`, таймаут 3 с | нет |
| `POST /files` | — | только `image/*`, остальное — `400 pii_attachment_not_allowed` |
| Изображения любые (`image_url`, image-блоки, image data-URL) | нет — passthrough | — |
| Видео, аудио (TTS/STT), `rerank` | нет | — |

Полное покрытие по эндпоинтам и коды ошибок — раздел 7.

### 8.5. Для агентных приложений (app-ключи с щитом)

- Текст файлов проекта и вывод инструментов идут в `messages` —
  обезличиваются штатно, отдельного «режима кода» нет.
- `role:"tool"` ответы и все следующие ходы цикла — с тем же
  `X-Vega-Session`, словарь общий.
- Метки могут встречаться в `tool_calls` — клиенту декодировать ничего не
  нужно: шлюз уже подставил реальные значения до передачи ответа.
- `503 pii_unavailable` — запрос НЕ ушёл провайдеру (fail-closed): ретрай
  с backoff (2–3 попытки), пользователю — текст из таблицы 7.4.

### 8.6. Когда заголовок можно не слать

Для загрузки моделей и цен достаточно `Authorization`. Для защищаемых
запросов с пользовательским контентом по пути B передавай оба заголовка
из раздела 8.1 и убедись, что имя ключа входит в `PII_SHIELD_KEY_NAMES`.
На guard-URL защита включается адресом.

### 8.7. Минимальная проверка

```bash
curl https://api.vega.chat/api/v1/chat/completions \
  -H "Authorization: Bearer <sk-apivega-...>" \
  -H "X-Vega-Anonymize: true" -H "X-Vega-Session: test-1" \
  -H "Content-Type: application/json" \
  -d '{"model":"<модель>","messages":[{"role":"user","content":"Повтори дословно: Иванов Иван Иванович, тел. +7 916 555-35-35"}]}'
# ожидаем: в ответе реальные ФИО/телефон — модель видела только #PERSON_1#
```

`#PERSON_1#` в ответе → сменился `X-Vega-Session`. ПДн ушли
немаскированными → не было `X-Vega-Anonymize` (проверь
`PII_SHIELD_KEY_NAMES` и `PII_SHIELD_ENABLED`).

---

## 9. ТЗ для клиента (чеклист, одинаково для A/B/C)

Отдай разработчику приложения вместе с разделом 8 (сервис анонимизации).

1. **Auth (B):** device flow из раздела 3; ключ в secure storage, не в UI и
   не в логах; logout = `POST /api/v1/keys/<app>/revoke`.
   **(C):** PKCE из раздела 1. **(A):** ключ из дашборда, baseURL guard.
2. Загрузи **каталог и цены** через `GET /api/v1/models?include_pricing=1`
   с ключом VEGA. Выбери `output_modalities` по разделу 5.1. Показывай
   `data[].vega_pricing`, объединяй параллельные загрузки. Для старых
   клиентов доступен отдельный прайс списком (раздел 5.7).
3. **Защита контента.** Применяй правила разделов 7–8 для своего способа входа.
   На пути B с настроенным щитом передавай `X-Vega-Anonymize: true` и
   `X-Vega-Session` с пользовательским контентом.
4. **Ошибки:** общие (401 невалидный ключ, 402 баланс/лимит ключа, 404
   `model_not_found`, 429 rate limit, `wrong_endpoint` для неверной
   модальности) + `pii_*` из 7.4.
5. **Стрим:** SSE-комментарии `:` пропускать; `finish_reason`
   нормализован (`stop|tool_calls|length|content_filter|error`,
   сырое — `native_finish_reason`).
6. **Tools:** function calling loop; server tools `openrouter:web_search` /
   `web_fetch` при необходимости; биллинг поиска учтён.
7. **Картинки:** `/api/v1/images` с `input_references` для редактирования;
   `b64_json` в ответе.
8. **UI.** Показывай индикатор «Персональные данные обезличиваются автоматически»
   только для запросов с реально включённым щитом. RU-сборка: только `api.vega.chat`, прямые
   провайдеры (OpenAI/Anthropic/Gemini) отключены или за предупреждением
   «Данные пойдут напрямую за рубеж, защита VEGA не применяется».
9. **Запреты:** не анонимизировать на клиенте, не слать содержимое документов
   в обход `api.vega.chat`, не логировать тела запросов/ответов.
10. **Прочий трафик:** проверить, что индексация/поиск не шлют текст
    документов мимо защищённых эндпоинтов.

Прочие эндпоинты сервиса (все под тем же ключом): `/embeddings` (+`/models`),
`/responses`, `/messages`, `/completions`, `/audio/speech` (TTS),
`/audio/transcriptions` (STT), `/videos` (+`/videos/models`, статус
`/videos/{jobId}`), `/rerank`, `/decisions` (+`/api/v1/systemone`,
`/api/alpha/decisions`), `/files` (обычные ключи), `/generation`,
`/key`, `/account`, `/keys`, `/presets`, `/providers`,
`/api/v1/batches`.

---

## 10. Промпт для AI (скопируй и вставь)

> **Вариант 1 — сервер (этот репозиторий, `api.vega.chat`).** Семь
> приложений уже подключены (vegacode/vegacli/vegaharness/vegaide/vegamedia/
> pion/molocode — бери за образец; при пустом списке весь text+image-каталог
> доступен vegacode/vegacli/vegaharness/pion/molocode; щит ПДн — у officevega и
> vegaharness).
> Для нового `<myapp>`:
>
> ```
> Подключи новое приложение <myapp> по образцу vegacode (спек:
> docs/connect-app.md разделы 2 и 4):
> 1. src/lib/auth.ts — добавь "<myapp>" в массив validateClient
>    deviceAuthorization.
> 2. src/app/device/page.tsx — CLIENT_NAMES: "<myapp>": "<Имя для пользователя>".
> 3. src/app/api/v1/keys/<myapp>/{route.ts,revoke/route.ts} — копия officevega,
>    дефолт имени MYAPP_KEY_NAME (экспортируй из src/lib/officevega-keys.ts).
> 4. Для независимых ключей устройств добавь "<myapp>" в DEVICE_KEY_GROUPS
>    и передавай идентификатор сессии в выдачу и отзыв.
> 5. src/lib/model-whitelist.ts — APP_WHITELIST_ENV: "<myapp>" →
>    { env: "MYAPP_ALLOWED_MODELS" } (плюс emptyListAllowsTextAndImage: true,
>    если пустой список должен отдавать весь text+image-каталог, как у vegacli).
> 6. env: MYAPP_ALLOWED_MODELS="..." и — если приложению нужен щит ПДн —
>    добавь <myapp> в PII_SHIELD_KEY_NAMES (у vegacode/vegacli/vegaide/vegamedia/pion/molocode — без щита).
> Добавь проверки для <myapp> и запусти тесты из раздела 11 во временной БД.
> Не пересобирай проект (build делает пользователь), docs/*.md не трогай.
> ```
>
> **Вариант 2 — клиент (репозиторий приложения):**
>
> ```
> Подключись к VEGA-гейту по образцу officevega (контракт: docs/connect-app.md,
> разделы 3, 5–9):
> 1. Device flow: POST /api/auth/device/code (client_id=<app>) → показать
>    user_code + ссылку /device → poll token → POST /api/v1/keys/<app> с JSON {} →
>    secure storage ключа (не показывать, не логировать). Выход — .../revoke.
>    (Путь A: baseURL https://api.vega.chat/guard/v1 + обычный ключ.
>     Путь C: PKCE /auth + POST /api/v1/auth/keys.)
> 2. Загружай GET /api/v1/models?include_pricing=1 с ключом VEGA.
>    Выбери output_modalities по разделу 5.1. Бери id и vega_pricing
>    из одной записи. Не запрашивай цены поштучно. Объединяй одновременные
>    загрузки, сбрасывай состояние при смене ключа. Обработай 401, 429,
>    пустую выдачу и отсутствующий тариф по разделу 5.1.
> 3. Для защищённых диалогов передавай X-Vega-Session (uuid диалога).
>    На пути B с настроенным щитом добавь X-Vega-Anonymize: true.
> 4. Ошибки pii_*: 503 ретрай+сообщение, 400/413/422 — сообщение без ретрая.
> 5. Показывай индикатор обезличивания только при включённой защите.
> 6. RU-сборка: только api.vega.chat, прямые провайдеры за предупреждением.
> Проверь раздел 11. Список с ценами открывается за один GET.
> Для приложений со щитом проверь восстановление ФИО в ответе.
> ```

---

## 11. Проверка подключения

### 11.1. Автоматические проверки сервера

Из корня проекта запусти тесты каталога и отдельную проверку входа с
временной PostgreSQL. Вторая команда проверяет выбор кошелька и два
независимых входа VEGA IDE.

```bash
pnpm exec vitest run --maxWorkers=1 src/proxy.test.ts src/lib/model-whitelist.test.ts \
  src/app/api/v1/models/route.test.ts src/lib/app-pricing.test.ts \
  src/lib/pricing-format.test.ts src/lib/openrouter-proxy.test.ts
pg_virtualenv env DATABASE_URL= pnpm exec vitest run --project integration \
  src/lib/device-wallet-auth-flow.integration.test.ts
```

Не запускай старый `scripts/test-device-flow.ts` на рабочей базе.
Он выбирает первого пользователя и при очистке удаляет его ключи Office.

### 11.2. Проверка клиента

Команды выполняй по шагам в Bash с Python 3. Для проверки уже выданного
ключа задай `APP` и `BASE`, затем переходи к шагу 3б.

```bash
APP=vegaide  # или officevega / vegacode / vegacli / vegaharness / vegamedia / pion / molocode
BASE=https://api.vega.chat

# 1. Проверка неизвестного client_id, ожидается 400 или 403
curl -sS -X POST "$BASE/api/auth/device/code" \
  -H "Content-Type: application/json" -d '{"client_id":"evil-app"}'

# 2. Для нового входа выполни шаги 1–3 раздела 3 с выбранным APP.
# Если уже есть действующий ключ этого приложения, сразу переходи к 3б.
# 3а. Только при новом входе. Введи access_token из device/token.
read -rs -p 'Session token: ' SESSION_TOKEN
VEGA_API_KEY=$(curl -fsS -X POST "$BASE/api/v1/keys/$APP" \
  -H "Authorization: Bearer ${SESSION_TOKEN}" -H "Content-Type: application/json" -d '{}' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["key"])')
unset SESSION_TOKEN

# 3б. При использовании готового ключа задай VEGA_API_KEY через read -rs VEGA_API_KEY.
# Выведи только служебное имя, модели и статус наличия тарифов.
curl -fsS "$BASE/api/v1/account" -H "Authorization: Bearer ${VEGA_API_KEY:?}" \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["keyName"])'
CATALOG="$BASE/api/v1/models?include_pricing=1"
case "$APP" in
  officevega) CATALOG="$CATALOG&output_modalities=text,image" ;;
  vegamedia)  CATALOG="$CATALOG&output_modalities=image" ;;
esac
curl -fsS "$CATALOG" -H "Authorization: Bearer ${VEGA_API_KEY:?}" \
  | python3 -c '
import json, sys
models = json.load(sys.stdin)["data"]
print("Моделей:", len(models))
for model in models:
    price = model["vega_pricing"]
    print(model["id"], "нет тарифа" if price is None else price["currency"])
'
# Сверь id с выбранной модальностью и действующим списком из раздела 2.

# 3б.1. Необязательная сверка одного тарифа из 3б
read -r -p 'Model ID: ' MODEL_ID
curl -fsS --get "$BASE/api/v1/pricing" \
  -H "Authorization: Bearer ${VEGA_API_KEY:?}" \
  --data-urlencode "model=${MODEL_ID:?}"
# Сравни data[0] с vega_pricing той же модели. Если тарифа нет, ожидается data: [].
```

В сетевой панели приложения проверь один GET на загрузку каталога.
Предварительный OPTIONS браузера допустим. При повторном открытии списка
во время загрузки нового GET быть не должно. Проверь смену учётной записи
и отсутствие моделей предыдущего пользователя. Если моделей меньше
ожидаемого, проверь `keyName`, `output_modalities` и env активного релиза.

Дальше выполняй только нужные проверки по отдельности.
Генерация может расходовать баланс. Шаг 4 отзывает тестовый ключ.

```bash
# 3в. щит работает (путь B: обычный URL + имя ключа в PII_SHIELD_KEY_NAMES + opt-in заголовок)
#     применимо к officevega/vegaharness; НЕ применимо к ключам вне
#     PII_SHIELD_KEY_NAMES (включая vegacode/vegacli/vegaide/vegamedia/pion/molocode)
curl -N https://api.vega.chat/api/v1/chat/completions \
  -H "Authorization: Bearer ${VEGA_API_KEY:?}" -H "X-Vega-Anonymize: true" \
  -H "X-Vega-Session: test-$APP-1" \
  -H "Content-Type: application/json" \
  -d '{"model":"<любая из списка>","stream":false,"messages":[{"role":"user","content":"Повтори дословно: Иванов Иван Иванович, тел. +7 916 555-35-35"}]}'
# ожидаем: в ответе РЕАЛЬНЫЕ ФИО и телефон (модель видела только #PERSON_1# / #PHONE_NUMBER_1#)

# 3г. щит работает (путь A: guard-URL + любой ключ)
curl -N https://api.vega.chat/guard/v1/chat/completions \
  -H "Authorization: Bearer <любой-ключ>" -H "X-Vega-Session: test-guard-1" \
  -H "Content-Type: application/json" \
  -d '{"model":"<любая>","stream":false,"messages":[{"role":"user","content":"Повтори дословно: Иванов Иван Иванович"}]}'
# ожидаем: в ответе реальные ФИО

# 3д. генерация картинки (app-ключ, модель из whitelist/mediamodels)
curl https://api.vega.chat/api/v1/images \
  -H "Authorization: Bearer ${VEGA_API_KEY:?}" -H "Content-Type: application/json" \
  -d '{"model":"<image-модель>","prompt":"красная панда в космосе","aspect_ratio":"1:1"}'
# ожидаем: { created, data: [{ b64_json, ... }], usage }

# 3е. PKCE (путь C): код → ключ
curl -X POST https://api.vega.chat/api/v1/auth/keys \
  -H "Content-Type: application/json" \
  -d '{"code":"<pkce-код из /auth>","code_verifier":"<verifier>","code_challenge_method":"S256"}'
# ожидаем: { key: "sk-apivega-...", user_id }

```

Для проверки выхода используй только тестовый ключ из шага 3а.
Выполни команду отдельно после завершения остальных проверок.

```bash
# 4. Отзыв тестового ключа
curl -X POST "https://api.vega.chat/api/v1/keys/${APP:?}/revoke" \
  -H "Authorization: Bearer ${VEGA_API_KEY:?}"
# ожидаем: { success: true, revoked: 1 }, повторный запрос с тем же ключом → 401
unset VEGA_API_KEY
```

Если в ответе осталась метка `#PERSON_1#`: сменился `X-Vega-Session` либо
запрос шёл мимо щита (проверь URL, имя ключа в `PII_SHIELD_KEY_NAMES` и
заголовок `X-Vega-Anonymize: true`). Если `/models` пуст, проверь имя
используемого ключа, действующую переменную в env бэкенда по разделу 2
и наличие указанных id в каталоге.

Связанные доки: `docs/pii-shield.md` (архитектура щита),
`docs/pages/api-guides/parameters.md` и `docs/pages/` (публичный API-справочник),
`AGENTS.md` (инварианты биллинга и щита).
