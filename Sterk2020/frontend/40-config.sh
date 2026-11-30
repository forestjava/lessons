#!/bin/sh
# Запускается nginx-образом при старте контейнера (папка /docker-entrypoint.d/).
# Записывает адрес бэкенда из переменной окружения API_URL в config.js.
# Пустой API_URL = запросы идут на тот же хост через прокси nginx.
set -e

cat > /usr/share/nginx/html/config.js <<CONFIG
window.APP_CONFIG = {
  API_URL: "${API_URL:-}"
};
CONFIG

echo "config.js: API_URL=${API_URL:-(через прокси nginx)}"
