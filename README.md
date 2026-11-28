# Open Inventory

Self-hosted catalog for lab components: browse and search from desktop or phone, take photos with the phone camera, track stock, suppliers, datasheets and project BOMs.

> Work in progress: rewrite (v4).

## Quick start (Docker)

```sh
docker build -t open-inventory .
docker run -d -p 8080:8080 -v ./data:/data open-inventory
```

All data (SQLite database and uploaded files) lives in `./data`. Back up that folder.

## Development

Requires Node 26+ (see `.nvmrc`) and pnpm 10.

```sh
pnpm install
pnpm dev        # API on :3000, web app on :5173 (reachable from your LAN)
pnpm test
pnpm lint && pnpm typecheck
```

Layout: `apps/server` (Fastify + Drizzle + SQLite), `apps/web` (React + Vite + Tailwind), `packages/shared` (zod schemas).
