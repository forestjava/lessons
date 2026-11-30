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

## Запуск
docker compose up -d --build

## API
- GET /api/tasks — список задач
- GET /api/tasks/:id — одна задача
- POST /api/tasks — создание
- PUT /api/tasks/:id — изменение
- DELETE /api/tasks/:id — удаление

## Хранение данных
PostgreSQL использует Docker Volume taskmanager_data.
Данные сохраняются после перезапуска контейнеров.

## Демо
http://89.125.58.64:8083
http://89.125.58.64:8083

## Проверка
Проверены CRUD-операции и сохранение данных после перезапуска Docker.
