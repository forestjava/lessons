FROM nginx:alpine
COPY index.html style.css script.js config.js /usr/share/nginx/html/
COPY 40-config.sh /docker-entrypoint.d/40-config.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-config.sh \
    && chmod +x /docker-entrypoint.d/40-config.sh
