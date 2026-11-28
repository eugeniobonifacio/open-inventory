# syntax=docker/dockerfile:1

# --- build: install, production build, prune to runtime dependencies ---
FROM node:26-alpine AS build
WORKDIR /src
RUN npm install -g pnpm@10.15.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build \
 && pnpm --filter @open-inventory/server deploy --prod --legacy /out \
 # Keep only the native binaries for this image (musl, current CPU) and drop C sources.
 && arch="$(node -p 'process.arch')" \
 && sqlite="$(find /out/node_modules/.pnpm -maxdepth 4 -type d -path '*/node_modules/better-sqlite3' | head -n1)" \
 && find "$sqlite/prebuilds" -type f ! -name "linuxmusl-${arch}.node" -delete \
 && rm -rf "$sqlite/deps" "$sqlite/src" \
 && find /out/node_modules/.pnpm -maxdepth 1 -type d -name '@img+sharp-*' ! -name "*linuxmusl-${arch}*" -exec rm -rf {} +

# --- runtime ---
FROM node:26-alpine
LABEL org.opencontainers.image.title="Open Inventory" \
      org.opencontainers.image.description="Self-hosted lab components inventory" \
      org.opencontainers.image.licenses="GPL-3.0-or-later"
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 DATA_DIR=/data WEB_DIR=/app/web
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /src/apps/server/dist ./dist
COPY --from=build /src/apps/web/dist ./web
# /data must be writable by the runtime user (uid 1000 by default, or --user).
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "dist/index.js"]
