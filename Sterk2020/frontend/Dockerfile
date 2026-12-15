FROM nginx:alpine

COPY frontend/ /usr/share/nginx/html/
COPY locales/ /usr/share/nginx/html/locales/
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
