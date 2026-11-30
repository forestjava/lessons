
# Product Catalog

Домашнее задание: Backend + Frontend.

## Описание

Приложение отображает каталог товаров.

Backend написан на Node.js и возвращает список
товаров в формате JSON.

Frontend написан на HTML, CSS и JavaScript.
Он получает товары с backend через fetch()
и отображает их в виде карточек.

## Запуск Backend

Требуется установленный Node.js.

Перейти в папку backend:

```bash
cd krmoff23/backend
```

Запустить сервер:

```bash
node server.js
```

API:
http://localhost:3000/api/products

## Запуск Frontend

Требуется установленный Node.js и npm.

Из корня репозитория перейти в папку frontend:

```bash
cd krmoff23/frontend
```

Запустить статический сервер:

```bash
npx.cmd --yes http-server . -p 5500 -c-1
```

Открыть в браузере:
http://localhost:5500

Важно: Backend должен быть запущен
одновременно с Frontend.

## Адрес API (переменная окружения API_URL)

Фронтенд берёт адрес бэкенда из `window.APP_CONFIG.API_URL`
в файле `frontend/config.js`.

- Без Docker: адрес задан прямо в `frontend/config.js`.
  Если бэкенд запущен через `node server.js` (порт 3000),
  поменяйте там адрес на `http://localhost:3000`.
- В Docker: при старте контейнера `config.js` создаётся заново
  из переменной окружения `API_URL` (по умолчанию `http://localhost:3001`).

Чтобы указать адрес сервера, где развёрнут проект:

```bash
cp .env.example .env
# в .env: API_URL=http://<адрес-сервера>:3001
docker compose up -d --build
```
