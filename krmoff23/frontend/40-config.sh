#!/bin/sh
# Запускается nginx-образом при старте контейнера (папка /docker-entrypoint.d/).
# Записывает адрес API из переменной окружения API_URL в config.js.
set -e

: "${API_URL:=http://localhost:3001}"

cat > /usr/share/nginx/html/config.js <<CONFIG
window.APP_CONFIG = {
    API_URL: "${API_URL}"
};
CONFIG

echo "config.js: API_URL=${API_URL}"
