FROM nginx:alpine

COPY index.html /usr/share/nginx/html/index.html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY manifest.webmanifest /usr/share/nginx/html/manifest.webmanifest
COPY service-worker.js /usr/share/nginx/html/service-worker.js
COPY icons /usr/share/nginx/html/icons

# Source files may have restrictive 0600 permissions; nginx workers need read access.
RUN chmod -R a+rX /usr/share/nginx/html

EXPOSE 80
