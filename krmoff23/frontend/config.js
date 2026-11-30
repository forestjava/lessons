// Адрес API для запуска без Docker.
// В Docker этот файл перезаписывается при старте контейнера
// значением переменной окружения API_URL (см. 40-config.sh).
window.APP_CONFIG = {
    API_URL: "http://localhost:3001"
};
