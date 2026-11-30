FROM nginx:alpine

COPY index.html config.js /usr/share/nginx/html/

COPY nginx.conf /etc/nginx/conf.d/default.conf

COPY 40-config.sh /docker-entrypoint.d/40-config.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-config.sh \
    && chmod +x /docker-entrypoint.d/40-config.sh

EXPOSE 80
