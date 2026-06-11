FROM node:18-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY services/redirect/index.js ./services/redirect/index.js

EXPOSE 3001

CMD ["node", "services/redirect/index.js"]
