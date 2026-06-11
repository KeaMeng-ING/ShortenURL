FROM node:18-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY services/gateway/index.js ./services/gateway/index.js

EXPOSE 8080

CMD ["node", "services/gateway/index.js"]
