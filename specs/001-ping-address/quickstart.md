# Запуск и приёмка

Потребуются Node.js 24, npm, Make и Docker Compose.
Из корня проекта:

```sh
make install
make check
make prod
docker compose ps
```

Для разработки запустите `make dev` и откройте http://127.0.0.1:8080. Vite обновляет SPA при изменениях в src, а TypeScript и Node.js пересобирают и перезапускают backend. Логи обоих сервисов видны в терминале. Ctrl+C останавливает их.

Команда `make prod` собирает production-образы и запускает их в фоне на том же адресе. Для остановки выполните `docker compose down`. Обе команды запуска требуют только Make и Docker Compose.

Каждое приложение содержит собственные package.json и package-lock.json. Для работы с одним приложением перейдите в его каталог и выполните `npm ci`, затем `npm run check` или `npm run build`. Из корня `make build` собирает оба приложения.

Команда `make check` запускает Biome, строгую проверку типов и Vitest отдельно от сборки образов.
В Compose запущены frontend и backend. Открыть http://127.0.0.1:8080,
ввести frontend, количество 3 и режим «Параллельно». Ожидаются один HTTP-запрос,
три строки с RTT и их среднее. Повторить для последовательного режима.

```sh
curl -i -H 'Content-Type: application/json' -d '{"target":"frontend","count":3,"mode":"parallel"}' http://127.0.0.1:8080/api/ping
docker compose exec -T backend node dist/ping/cli.js frontend 3 sequential
docker compose exec -T backend node dist/ping/cli.js frontend 3 parallel
docker compose exec -T backend node dist/ping/cli.js 127.0.0.1 0 parallel
docker compose exec -T backend node dist/ping/cli.js missing.invalid 2 sequential
```

Первые три результата содержат по три строки. Они измеряют HTTP-ответы Nginx. Последние
два вызова завершаются с кодами 2 и 1 соответственно. В форме проверить, что при нулевом
количестве HTTP-запрос отсутствует и после исправления формы проверку можно повторить.

Для запуска CLI из корня проекта укажите имя или IP сервера с HTTP на порту 80.

```sh
npm --prefix apps/backend run build
node apps/backend/dist/ping/cli.js example.org 3 parallel
```

В наборе Vitest транспорт с управляемыми ответами проверяет реальное перекрытие попыток
и порядок строк, среднее 20 мс для двух ответов 10 и 30 мс с одним тайм-аутом, null
при полной потере и общий срок в пять секунд. Ожидаемые поля описаны в [контракте](contracts/ping.md).

```sh
docker compose down
```

## Сквозные тесты

Для первого запуска установите зависимости фронтенда и Chromium. Из корня проекта выполните:

```sh
npm --prefix apps/frontend ci
(cd apps/frontend && npm exec -- playwright install chromium)
make prod
make e2e
docker compose down
```

Playwright обращается к локальному production-стеку на порту 8080. На Linux команду установки Chromium можно выполнить с флагом `--with-deps` для установки системных библиотек. В CI эту же проверку проходят оба образа текущего коммита. После проверки CI останавливает контейнеры.
