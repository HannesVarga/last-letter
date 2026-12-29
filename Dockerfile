FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
# The answers take about 130 MB outside this limit, and all of it has to fit in 512 MB.
ENV NODE_ENV=production PORT=3000 CACHE_DB=/tmp/artwork.db NODE_OPTIONS=--max-old-space-size=240 MALLOC_ARENA_MAX=1
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
COPY --from=build /app/data/packs ./data/packs
COPY --from=build /app/data/ready ./data/ready
COPY --from=build /app/client/dist ./client/dist
USER node
EXPOSE 3000
CMD ["node", "server/index.ts"]
