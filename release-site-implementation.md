# Реализация релизного канала на `getmyaio.io`

Документ описывает целевую реализацию сайта релизов и API автообновлений VEGA IDE
на одном домене без поддомена `downloads.*`. Проект протокола и требования клиента
собраны в [update-channel.md](update-channel.md).

## Цели

- один публичный домен: `https://getmyaio.io`;
- один канал `stable` для Windows x64 User Setup в MVP;
- сайт, API и файлы используют один каталог релизов;
- API совместимо со штатным апдейтером VS Code;
- версионные файлы неизменяемы и кэшируются надолго;
- установщики не проксируются через serverless-обработчики Next.js.

## Маршруты

| Маршрут | Ответ | Кэш |
| --- | --- | --- |
| `GET /ide/release` | HTML-страница актуального релиза | короткий кэш или `no-store` |
| `GET /ide/release/versions/{releaseId}` | HTML-страница конкретного релиза | короткий кэш |
| `GET /ide/release/download/stable/{platform}` | `302` на актуальный установщик | `Cache-Control: no-store` |
| `GET /ide/release/api/update/{platform}/{quality}/{commit}` | JSON обновления или `204` | `Cache-Control: no-store` |
| `GET /ide/release/files/stable/v{version}/{commit}/{filename}` | неизменяемый файл установщика | `public, max-age=31536000, immutable` |

Пример пути файла:

```text
/ide/release/files/stable/v1.148.1/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/VEGAIDE-1.148.1-x64-user-setup.exe
```

`stable` в пути файла обозначает канал публикации, но не является mutable-ссылкой:
каждый полный URL содержит версию и commit конкретного релиза. После публикации
файл по этому пути нельзя перезаписывать. Если установщик пересобран, для него
нужно выпустить новую версию или новую сборку с другим commit, а не переиспользовать
прежний путь.

## Рекомендуемая инфраструктура

Так как сайт уже находится за Cloudflare, предпочтительный вариант:

1. **Cloudflare R2** или совместимое object storage — файлы и JSON-каталог релизов.
2. **Cloudflare Worker** — маршруты `/ide/release/api/update/*`,
   `/ide/release/download/stable/*` и `/ide/release/files/*`.
3. **Next.js** — только HTML-страницы `/ide/release` и
   `/ide/release/versions/{releaseId}`.

Worker нужно привязать только к трём машинным семействам маршрутов
(`/api/update/*`, `/download/*`, `/files/*` внутри `/ide/release`) или в конце
передавать остальные запросы дальше через `fetch(request)`. Иначе он перехватит
HTML-страницы сайта.

Важно: не отдавать установщик через API Route или serverless-страницу Next.js.
Worker должен либо напрямую возвращать объект из R2, либо на первом этапе делать
`302` на конкретный asset в GitHub Releases. HTML fallback Next.js на эти маршруты
недопустим: при отсутствии файла должен быть настоящий `404`, а не страница сайта.

### Временный вариант на GitHub Releases

На первом этапе объектное хранилище можно не поднимать. Путь
`/ide/release/files/stable/v{version}/{commit}/{filename}` возвращает `302` на
точный asset вида:

```text
https://github.com/lingeniare/vegaide/releases/download/v1.148.1/VEGAIDE-1.148.1-x64-user-setup.exe
```

Это сохраняет постоянный URL в JSON обновления на домене `getmyaio.io`, но делает
скачивание зависимым от доступности GitHub. Переход на R2/S3 не потребует смены
протокола: внешний вид URL останется тем же, изменится только обработчик файлового
маршрута.

## Каталог релизов

Каталог — единственный источник данных для сайта, API и redirect-маршрутов. Для MVP
достаточно одного JSON-файла в object storage, например:

```text
catalog/stable.json
```

Пример:

```json
{
  "formatVersion": 1,
  "channel": "stable",
  "currentReleaseId": "v1.148.1",
  "releases": [
    {
      "id": "v1.148.1",
      "releaseSeq": 3,
      "productVersion": "1.148.1",
      "commit": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "status": "active",
      "publishedAt": "2026-12-16T12:00:00Z",
      "notesPath": "/ide/release/versions/v1.148.1",
      "packages": {
        "win32-x64-user": {
          "fileName": "VEGAIDE-1.148.1-x64-user-setup.exe",
          "path": "/ide/release/files/stable/v1.148.1/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/VEGAIDE-1.148.1-x64-user-setup.exe",
          "size": 123456789,
          "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        }
      }
    }
  ]
}
```

`releaseSeq` — монотонно возрастающий номер публикации. Нельзя определять порядок
релизов лексикографическим сравнением commit SHA. Для MVP можно считать, что более
поздний элемент массива новее, но явный `releaseSeq` надёжнее.

## Логика API обновлений

Апдейтер VEGA IDE запрашивает:

```http
GET /ide/release/api/update/win32-x64-user/stable/<commit>?bg=true&u=none
Host: getmyaio.io
```

Обработчик должен:

1. Проверить формат `platform`, `quality` и `commit`. Неверный формат — `400`.
2. Если `quality` или `platform` не поддерживаются — `404`.
3. Загрузить `catalog/{quality}.json`. Если каталог недоступен или повреждён — `503`.
4. Найти текущий `active` релиз по `currentReleaseId` и пакет для `platform`.
5. Если `commit` совпадает с commit текущего релиза — `204` без тела.
6. Если `commit` принадлежит более старому опубликованному релизу — `200` с JSON
   текущего пакета.
7. Если `commit` неизвестен, новее текущего или принадлежит отозванному релизу —
   `204` без тела. Неизвестный commit не должен получать случайное обновление.

Пример ответа `200 OK`:

```json
{
  "url": "https://getmyaio.io/ide/release/files/stable/v1.148.1/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/VEGAIDE-1.148.1-x64-user-setup.exe",
  "version": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "productVersion": "1.148.1",
  "sha256hash": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
}
```

Поля `bg` и `u` нужно принимать, но в MVP они не влияют на выбор релиза.

## Скелет Worker

Ниже псевдокод без привязки к конкретному внутреннему устройству сайта:

```ts
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/ide/release/files/')) {
      return serveReleaseFile(url, env);
    }

    if (url.pathname.startsWith('/ide/release/api/update/')) {
      return serveUpdateApi(url, env);
    }

    if (url.pathname.startsWith('/ide/release/download/')) {
      return serveStableRedirect(url, env);
    }

    // Если Worker привязан шире машинных маршрутов, остальное передаём сайту.
    return fetch(request);
  }
};
```

Файловый обработчик:

```ts
async function serveReleaseFile(url: URL, env: Env): Promise<Response> {
  const key = url.pathname.replace(/^\/+/, '');
  const object = await env.RELEASE_BUCKET.get(key);

  if (!object) {
    return new Response('Not found', { status: 404 });
  }

  const headers = new Headers();
  headers.set('Content-Type', 'application/octet-stream');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Content-Disposition', `attachment; filename="${key.split('/').at(-1)}"`);

  return new Response(object.body, { headers });
}
```

Обработчик стабильной ссылки:

```ts
async function serveStableRedirect(url: URL, env: Env): Promise<Response> {
  const platform = url.pathname.split('/').at(-1);
  const catalog = await loadCatalog(env, 'stable');
  const release = getCurrentRelease(catalog);
  const pkg = release?.packages[platform];

  if (!pkg) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: new URL(pkg.path, url.origin).toString(),
      'Cache-Control': 'no-store'
    }
  });
}
```

В production-коде нужно дополнительно ограничить допустимые символы пути, не
раскрывать listing bucket, корректно обрабатывать `HEAD` и не допускать чтения
объектов вне префикса `ide/release/files/`.

## Настройки кэша и Cloudflare

Обязательные правила:

- `/ide/release/api/update/*` — `Cache-Control: no-store`;
- `/ide/release/download/stable/*` — `Cache-Control: no-store`;
- `/ide/release/files/*` — `public, max-age=31536000, immutable`;
- исключить все эти маршруты из language redirect и SPA/Next.js fallback;
- отключить JS challenge / Bot Fight Mode для API, redirect и файловых маршрутов;
- не требовать cookies или авторизацию;
- при публикации очищать только кэш каталога и HTML-страниц; файловые URL очищать
  не нужно, потому что они неизменяемы.

## Публикация релиза

1. Собрать установщик и проверить `commit`, `target: "user"`, `quality: "stable"`.
2. Подписать установщик Authenticode.
3. Вычислить SHA-256 по финальному подписанному файлу.
4. Загрузить файл в object storage по точному ключу:

   ```text
   ide/release/files/stable/v{version}/{commit}/VEGAIDE-{version}-x64-user-setup.exe
   ```

5. Скачать файл по публичному URL на тестовом окружении и сверить размер и SHA-256.
6. Подготовить новую версию `catalog/stable.json` с новым релизом и обновлённым
   `currentReleaseId`.
7. Загрузить каталог одним объектом после успешной загрузки файла. PUT объекта в
   object storage является атомарным на уровне ключа, поэтому клиенты увидят либо
   старый, либо новый каталог, но не частично записанный JSON.
8. Очистить кэш `/ide/release`, `/ide/release/api/update/*` и
   `/ide/release/download/stable/*`, если он используется.
9. Проверить пару клиентских сценариев до объявления релиза.

Порядок важен: сначала файл, затем каталог. Иначе сайт и API могут показать ссылку
на ещё не существующий установщик.

## Конфигурация VEGA IDE

В упакованный `product.json` нужно добавить:

```json
{
  "quality": "stable",
  "updateUrl": "https://getmyaio.io/ide/release",
  "downloadUrl": "https://getmyaio.io/ide/release"
}
```

После этого апдейтер сам сформирует путь:

```text
https://getmyaio.io/ide/release/api/update/win32-x64-user/stable/<commit>?bg=true&u=none
```

Первый установщик с этой конфигурацией пользователь ставит вручную. Дальнейшие
обновления должны приходить автоматически.

## Проверка перед публикацией

Проверить из внешней сети, без VPN и авторизации:

```powershell
curl.exe -i "https://getmyaio.io/ide/release/api/update/win32-x64-user/stable/<old-commit>?bg=true&u=none"
curl.exe -i "https://getmyaio.io/ide/release/api/update/win32-x64-user/stable/<current-commit>?bg=true&u=none"
curl.exe -I "https://getmyaio.io/ide/release/download/stable/win32-x64-user"
curl.exe -L -o setup.exe "https://getmyaio.io/ide/release/download/stable/win32-x64-user"
certutil -hashfile setup.exe SHA256
```

Ожидаемый результат:

- старый commit получает `200` и JSON с полями `url`, `version`, `productVersion`, `sha256hash`;
- текущий commit получает `204` без тела;
- stable redirect возвращает `302` на версионный файл;
- файл скачивается полностью, размер совпадает с каталогом;
- SHA-256 совпадает с `sha256hash`;
- ответы не содержат HTML fallback, Cloudflare challenge или redirect на языковую версию;
- обновление реально устанавливается поверх предыдущей упакованной сборки с сохранением настроек.

## Отзыв релиза

Не удаляйте файл и старую запись из истории. Опубликуйте новую ревизию каталога,
где прежний релиз помечен как отозванный, а `currentReleaseId` указывает на
предыдущий исправный релиз. Клиенты, уже установившие дефектную версию,
откатываться автоматически не должны; для них выпускается исправление с большим
номером версии.
