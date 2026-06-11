FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY services/analytics/index.js ./services/analytics/index.js

EXPOSE 3002

CMD ["node", "services/analytics/index.js"]
