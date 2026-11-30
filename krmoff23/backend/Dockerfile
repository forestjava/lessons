FROM node:22-alpine
WORKDIR /app

RUN npm install pg

COPY server.js .

CMD ["node", "server.js"]