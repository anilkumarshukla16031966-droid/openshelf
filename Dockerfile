# OpenShelf — production image
FROM node:20-alpine

WORKDIR /app

# No runtime dependencies, but copy manifests first for cache friendliness
COPY package.json ./
RUN npm install --omit=dev || true

COPY . .

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
