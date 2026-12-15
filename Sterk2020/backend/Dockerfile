FROM node:22-alpine

WORKDIR /app

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/ ./
COPY database/migrations/ /database/migrations/

EXPOSE 3000

CMD ["sh", "-c", "node migrate.js && exec node server.js"]
