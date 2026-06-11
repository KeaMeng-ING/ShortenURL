FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY services/shortener/index.js ./services/shortener/index.js

EXPOSE 3000

CMD ["node", "services/shortener/index.js"]
