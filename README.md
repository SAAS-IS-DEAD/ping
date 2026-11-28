# HTTP-пинг

Отправляет HTTP-запросы к IP или домену последовательно или параллельно. Показывает время и размер каждого ответа и среднее время серии.

- `make dev` — разработка с автообновлением в Docker Compose.
- `make prod` — запуск в фоне на [localhost:8080](http://127.0.0.1:8080). Для пробы введите `frontend`. Остановка — `docker compose down`.
- `make install && make check` — установка зависимостей и локальные проверки на Node.js 24.

[Запуск E2E и CLI](specs/001-ping-address/quickstart.md)
