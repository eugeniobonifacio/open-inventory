# Open Inventory

Self-hosted inventory for lab components: catalog your parts, see where they are and how many you
have, keep datasheets and supplier prices at hand, and plan projects with a bill of materials.
It runs as a single container and works from a desktop browser or a phone, so you can take photos
of parts directly with the camera.

## Features

- **Two modes.** _Browse_ is strictly read-only: search, part sheets, stock, history. _Manage_
  (`/manage`) is where every change happens, so you never edit something by accident.
- **One search everywhere.** Prefix and accent-insensitive full-text search over names, codes,
  parameters, notes, supplier part numbers, categories and locations.
- **Catalog.** Parts with free key/value parameters, hierarchical categories and locations
  (`Lab / Cabinet / Drawer 3`), all created on the fly while you type.
- **Tags.** Free labels across categories (`smd`, `5V`, `to reorder`…). Filter by one or more tags
  (parts must have all of them); manage, rename and merge them in _Manage → Lists → Tags_.
- **Photos.** Take them with the phone camera or upload/paste/drop them. They're compressed in the
  browser, oriented, and stripped of metadata such as GPS. You can crop and rotate them.
- **Stock.** Stock per location is derived from movements: stock-in, take or count. Every movement
  needs a reason and has an effective date (e.g. the purchase date). Movements can be corrected or
  deleted, but never into negative stock. A movements view has filters and batch entry.
- **Suppliers and prices.** Supplier part numbers and product links, unit price on stock-ins,
  last price paid.
- **Documents.** Datasheets and other files, uploaded or imported from a URL, with a preview of
  the first page for PDFs.
- **Projects.** Bill of materials, how many units you can build with current stock, estimated cost
  per unit. _Take parts_ for N units shows where each part comes from, then records every take or
  none of them.
- **Data.** Full backup (database + files) as a zip, and a CSV export of all parts.
- **Installable** as an app (PWA) when served over HTTPS.
- **Multilingual:** Italian and English, chosen from the browser or in _Settings_. Adding a language
  means adding one file: see [docs/translations.md](docs/translations.md).

## Quick start (Docker)

```sh
docker run -d --name open-inventory \
  -p 8080:8080 \
  -v "$PWD/data:/data" \
  ghcr.io/eugeniobonifacio/open-inventory:latest
```

Then open `http://<host>:8080`. Everything (the SQLite database, photos and documents) is stored in
`./data`.

Or with Docker Compose: see [`docker-compose.yml`](docker-compose.yml) and run `docker compose up -d`.

Image tags: `latest` and `X.Y.Z` for releases, `edge` for the development branch. Images are built
for `linux/amd64` and `linux/arm64` (Raspberry Pi 4/5).

> **Linux and file permissions.** The container runs as uid 1000. If `./data` belongs to another
> user, start the container with `--user "$(id -u):$(id -g)"` (or `user:` in Compose). If the
> directory isn't writable, the server stops at startup with an explanation.

To build the image yourself: `docker build -t open-inventory .`

## Updating

Back up first (see [Backup and restore](#backup-and-restore)), then pull the new image and recreate
the container:

```sh
docker compose pull && docker compose up -d        # with Compose
# or: docker pull ghcr.io/eugeniobonifacio/open-inventory:latest, then re-run the container
```

Database migrations run automatically at startup. Read the [changelog](CHANGELOG.md) before
upgrading. Downgrading to an older version is not supported: restore the backup taken before the
upgrade instead.

To stay on a release line, use a version tag instead of `latest`: `X.Y` gets fixes for that line,
`X.Y.Z` never changes. `edge` follows the development branch and isn't meant for production.

## Using it from a phone

Open `http://<host>:8080` from a phone on the same network. Taking photos works over plain HTTP.

Installing it as an app (home-screen icon, full screen, offline app shell) requires **HTTPS**, which
is a browser rule. Put it behind a reverse proxy with a certificate (Caddy, Traefik, nginx) or use a
private network tool that provides HTTPS, such as Tailscale.

See [docs/reverse-proxy.md](docs/reverse-proxy.md) for Caddy, nginx and Traefik examples and
for what does and doesn't work over plain HTTP.

## Running without Docker

Requirements: Node.js 26+ and pnpm 10.

```sh
git clone https://github.com/eugeniobonifacio/open-inventory.git && cd open-inventory
git checkout vX.Y.Z                  # a release tag
pnpm install --frozen-lockfile
pnpm build
DATA_DIR=/var/lib/open-inventory WEB_DIR=apps/web/dist PORT=8080 node apps/server/dist/index.js
```

Example systemd unit (`/etc/systemd/system/open-inventory.service`):

```ini
[Unit]
Description=Open Inventory
After=network.target

[Service]
User=inventory
WorkingDirectory=/opt/open-inventory
Environment=NODE_ENV=production DATA_DIR=/var/lib/open-inventory WEB_DIR=/opt/open-inventory/apps/web/dist PORT=8080
ExecStart=/usr/bin/node apps/server/dist/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

To update: back up, `git fetch --tags && git checkout <new tag>`, `pnpm install --frozen-lockfile`,
`pnpm build`, restart the service.

## Configuration

| Variable   | Default                      | Description                               |
| ---------- | ---------------------------- | ----------------------------------------- |
| `PORT`     | `8080`                       | HTTP port.                                |
| `HOST`     | `0.0.0.0`                    | Listen address.                           |
| `DATA_DIR` | `./data` (`/data` in Docker) | Database and uploaded files.              |
| `CURRENCY` | `EUR`                        | ISO 4217 currency code for prices.        |
| `WEB_DIR`  | `/app/web` in Docker         | Built web app to serve (unset: API only). |

## Backup and restore

- **Backup:** _Manage → Lists → Data → Download full backup_ (or `GET /api/backup`). It gives you
  a zip with a consistent copy of the database, taken safely while the app is running, plus all
  photos and documents.
- **Restore:** stop the server, extract the zip into the data directory (replacing `inventory.db`
  and `files/`), start it again.
- **CSV export** of all parts: _Manage → Lists → Data_, or `GET /api/export/items.csv`.

Copying the whole data directory while the server is stopped is also a valid backup.

## Security

There is **no authentication**: anyone who can reach the server can read and change everything.
Run it on a trusted network, or put it behind a reverse proxy that adds authentication.
Uploaded documents are served safely: only PDFs and raster images, detected from their content,
open in the browser, and anything else is downloaded.

## Development

Requirements: Node.js 26+ (see `.nvmrc`) and pnpm 10.

```sh
pnpm install
pnpm dev          # API on :3000 (API_PORT to change), web app on :5173, reachable from your LAN
pnpm test         # server (Vitest + Fastify inject) and web (Vitest + Testing Library)
pnpm lint
pnpm typecheck
pnpm build
```

Project layout:

```
apps/server     Fastify API, SQLite (better-sqlite3 + Drizzle migrations), sharp, FTS5 search
apps/web        React + Vite + Tailwind web app (TanStack Router/Query, i18next, PWA)
packages/shared zod schemas and TypeScript types shared by server and web
```

Database changes: edit `apps/server/src/db/schema.ts`, then run
`pnpm --filter @open-inventory/server db:generate --name <change>`. Never edit a migration that has
already been applied anywhere: add a new one instead.

## Contributing

- Branching follows **git flow**: work on `feature/*` from `develop`; releases go through
  `release/*` into `main` with a `vX.Y.Z` tag. Pull requests target `develop`.
- Commit messages follow **[Conventional Commits](https://www.conventionalcommits.org/)**
  (`feat:`, `fix:`, `docs:`, …).
- CI must be green: lint, typecheck, tests, build.
- Translations are welcome: see [docs/translations.md](docs/translations.md).
- Releases: see [docs/releasing.md](docs/releasing.md). Planned work: [docs/ROADMAP.md](docs/ROADMAP.md).

## License

Open Inventory is free software, released under the
[GNU General Public License v3.0 or later](LICENSE).
