# Публикация сервера VEGA IDE для Remote SSH

Встроенное расширение Open Remote SSH скачивает сервер VEGA IDE из GitHub Releases. Имя релиза содержит полный SHA коммита клиента. Инструкция ниже покрывает удалённые хосты Linux x64. Для других платформ нужны отдельные серверные сборки.

## 1. Отправить правки через Git по SSH

Откройте терминал IDE в корне `vegaide`. Нужен SSH-ключ GitHub с доступом на запись в `lingeniare/vegaide`. Команду `ssh -T` можно проверить отдельно. Успешный ответ GitHub содержит `successfully authenticated`.

```powershell
ssh -T git@github.com
git status --short --branch
git diff -- product.json
```

Убедитесь, что текущая ветка `damaged-dolphin`. Проверьте в `product.json` поле `serverDownloadUrlTemplate` и `clientOnly: true` у `jeanp413.open-remote-ssh`. Файл `.github/workflows/vega-ssh-server.yml` уже подготовлен рядом с исходниками. Следующие команды включат в коммит только эти два файла, даже если в индексе Git есть другие правки.

```powershell
git add -- product.json .github/workflows/vega-ssh-server.yml
git commit -m "fix(ssh): publish matching VEGA IDE server packages" -- product.json .github/workflows/vega-ssh-server.yml
git show --stat --oneline HEAD
git rev-parse HEAD
git push git@github.com:lingeniare/vegaide.git HEAD:refs/heads/damaged-dolphin
```

Сохраните полный SHA из `git rev-parse HEAD`. Если GitHub требует pull request, отправьте этот коммит в отдельную ветку и влейте её через PR. Для сборок возьмите SHA итогового коммита в `damaged-dolphin`.

## 2. Собрать и опубликовать архив

1. Откройте [GitHub Actions](https://github.com/lingeniare/vegaide/actions) и выберите workflow **VEGA IDE SSH server**.
2. Нажмите **Run workflow**, выберите ветку `damaged-dolphin` и включите параметр **Publish the server archive to GitHub Releases for this commit**. На странице запуска сверьте SHA с коммитом из первого шага.
3. Дождитесь успешного завершения задач **Build Linux x64 server** и **publish**. На странице [Releases](https://github.com/lingeniare/vegaide/releases) должен появиться релиз `ssh-<SHA>` с файлом `vegaide-reh-linux-x64.tar.gz`.

Отправка нового тега версии `v…` тоже запускает сборку и публикацию. Для ручного запуска достаточно действий выше.

## 3. Пересобрать установщик Windows

Соберите клиент из чистой копии того же коммита, который указан в успешном запуске GitHub Actions. Если локально есть другие правки, используйте отдельную копию репозитория. Подготовьте Node.js версии из `.nvmrc`, закреплённый в `package.json` pnpm и `signtool.exe` из Windows SDK в `PATH`.

```powershell
git rev-parse HEAD
pnpm install --frozen-lockfile
pnpm run gulp vscode-win32-x64-min
pnpm run gulp vscode-win32-x64-inno-updater
pnpm run gulp vscode-win32-x64-user-setup
```

Установщик будет в `.build\win32-x64\user-setup\VSCodeSetup.exe`. В `..\VSCode-win32-x64\resources\app\product.json` проверьте поле `commit` и наличие `serverDownloadUrlTemplate`. SHA должен совпасть с суффиксом тега `ssh-<SHA>`. Установщик можно разместить на `getmyaio.io` или в релизе VEGA IDE на GitHub.

## 4. Проверить на удалённом хосте

На Linux-хосте подставьте тот же SHA и проверьте доступ к архиву без авторизации в GitHub.

```bash
sha='<полный SHA коммита клиента>'
curl --fail --silent --show-error --location --head \
  "https://github.com/lingeniare/vegaide/releases/download/ssh-${sha}/vegaide-reh-linux-x64.tar.gz"
```

Затем установите новую сборку VEGA IDE и подключитесь к хосту через Open Remote SSH. Проверка пройдена, когда открывается удалённая папка и её файлы доступны в редакторе. При ошибке откройте журнал **Remote - SSH**. HTTP 404 у URL `ssh-<SHA>` означает, что архив по этому адресу недоступен. Сверьте коммит клиента, тег релиза и имя файла.

## Запуск из исходников

Полностью закройте запущенный экземпляр VEGA IDE Dev и запустите `scripts\code.bat` из рабочего дерева с Git в `PATH`. Обычный запуск обновляет встроенное расширение перед стартом. Если используется `VSCODE_SKIP_PRELAUNCH`, сначала выполните `pnpm run download-builtin-extensions`.

В режиме разработки Open Remote SSH берёт SHA из `git rev-parse HEAD` в репозитории VEGA IDE. Публикуйте архив для этого SHA или запускайте исходники из рабочего дерева того коммита, для которого он уже опубликован. Путь вида `ssh-undefined` означает, что запущена старая копия встроенного расширения без этой правки.
