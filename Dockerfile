# syntax=docker/dockerfile:1
FROM node:26-slim AS build
WORKDIR /src
RUN npm install -g pnpm@10.15.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build \
 && pnpm --filter @open-inventory/server deploy --prod --legacy /out

FROM node:26-slim
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data WEB_DIR=/app/web
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /src/apps/server/dist ./dist
COPY --from=build /src/apps/web/dist ./web
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "dist/index.js"]
