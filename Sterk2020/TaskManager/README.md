# Task Manager

Веб-приложение для управления задачами.

## Возможности
- Создание задач
- Просмотр списка задач
- Редактирование задач
- Удаление задач
- Назначение исполнителя
- Указание цены
- Изменение статуса

## Технологии
- HTML, CSS, JavaScript
- Node.js
- PostgreSQL 16
- Nginx
- Docker Compose

## Структура
- backend/ — серверная часть
- frontend/ — интерфейс
- database/ — SQL-схема
- docker-compose.yml — конфигурация Docker

## Развёртывание на сервере

Адрес: https://taskmanager-sterk2020.blizu.club

Приложение работает за общим реверс-прокси (Nginx, репозиторий lessons-proxy),
который принимает 80/443 и по домену направляет запросы в контейнеры.
Контейнеры подключены к внешней docker-сети `proxy`, порты наружу не открыты.
Фронтенд обращается к API по относительному пути `/api/...`.

Перед первым запуском один раз создайте сеть:

```bash
docker network create proxy
```

Затем:

```bash
cd Sterk2020/TaskManager
docker compose up -d --build
```

## API
- GET /api/tasks — список задач
- GET /api/tasks/:id — одна задача
- GET /api/tasks/:id/messages — переписка задачи
- POST /api/tasks/:id/messages — отправить сообщение разработчика или тестировщика
- POST /api/tasks — создание
- PUT /api/tasks/:id — изменение
- DELETE /api/tasks/:id — удаление

## Хранение данных
PostgreSQL использует Docker Volume taskmanager_data.
Данные сохраняются после перезапуска контейнеров.

## Демо
https://taskmanager-sterk2020.blizu.club

## Проверка
Проверены CRUD-операции и сохранение данных после перезапуска Docker.
