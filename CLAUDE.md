# CLAUDE.md

Guidance for Claude Code working in this repository. Read it before changing anything.

## The project

Open Inventory is a self-hosted inventory for lab components, released as open source (GPL-3.0-or-later)
on https://github.com/eugeniobonifacio/open-inventory. It's a pnpm monorepo that ships as a single
container:

```
apps/server     Fastify 5 API · SQLite (better-sqlite3) + Drizzle migrations · sharp · FTS5 search
apps/web        React 19 + Vite + Tailwind 4 · TanStack Router/Query · i18next · PWA
packages/shared zod schemas + TypeScript types used by both (source TS, bundled by tsup/Vite)
docs/           reverse-proxy.md, translations.md, releasing.md, ROADMAP.md
```

What's shipped is in `CHANGELOG.md`; what's planned (with design notes) is in `docs/ROADMAP.md`.

**The maintainer talks to you in Italian: answer in Italian.** Code, comments, test names, commit
messages and docs are in English.

## Commands

Node 26 is required (`.nvmrc`). The shell default may be an older nvm version, so prefix commands
with `export PATH=$HOME/.nvm/versions/node/v26.13.1/bin:$PATH &&` (or run `nvm use`).

```sh
pnpm install
pnpm dev          # API on :3000 (API_PORT), web on :5173 with proxy to /api and /files
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @open-inventory/server db:generate --name <change>   # after editing db/schema.ts
```

- Port 8080 is taken on the maintainer's Mac by another app: dev uses 3000. Docker uses 8080.
- The maintainer's dev data is in `data/` (git-ignored): **never delete or overwrite it**. Back it
  up first with `sqlite3 data/inventory.db ".backup <file>"`.
- Run throw-away servers on other ports with a temp `DATA_DIR` (build, then
  `PORT=181xx DATA_DIR=<tmp> WEB_DIR=apps/web/dist node apps/server/dist/index.js`).

## Product rules (decided with the maintainer, don't relax them)

1. **Two modes, strictly separated.** _Browse_ (`/`, `/items/$id`, …) is **read-only**: no photo
   upload, no stock buttons, no edits of any kind, not even "convenient" quick actions. Every
   write lives in _Manage_ (`/manage/*`). Browse pages may only link to Manage ("Edit").
2. **Stock is derived from movements** (`in` / `out` / `adjust`), never stored. Every movement
   requires a **reason** (validated server-side) and has an effective **date** (default today).
   Movements can be edited and deleted in Manage, but never so that a location's stock goes
   negative.
3. **Mobile first.** Check layouts at phone width. The app must work over plain HTTP on a LAN:
   don't use secure-context-only APIs without a fallback (no `crypto.randomUUID`, camera via
   `<input type="file" capture>`, not `getUserMedia`).
4. **One search** (`GET /api/items`, FTS5 with prefix match, accent-insensitive). New searchable
   data means a new column in `items_fts` (a migration that recreates the table) and an update to
   `search-index.ts`.
5. **Every UI string goes through i18next** and is added to **both** `apps/web/src/i18n/locales/it.json`
   and `en.json`. A test fails if keys or `{{placeholders}}` differ.

## Database migrations: append-only

The maintainer's `pnpm dev` (tsx watch) restarts on every change in `src/` and **applies pending
migrations immediately**. So:

- Never edit a migration that may have been applied. Fixes go in a **new** migration.
- After `db:generate`, finalize the SQL **before touching any other file in `src/`**. Check
  `sqlite3 data/inventory.db "select count(*) from __drizzle_migrations"` before and after.
- drizzle-kit drops `ON DELETE` actions on `ALTER TABLE … ADD … REFERENCES`: write them by hand.
  SQLite reports RESTRICT violations as `SQLITE_CONSTRAINT_TRIGGER` (already mapped to 409).
- Test a migration on a **copy** of the maintainer's DB before letting it reach the real one.

## Git: git flow + Conventional Commits

- Branches: `main` (releases, tagged `vX.Y.Z`), `develop` (integration, GitHub default),
  `feature/*`, `release/*`, `hotfix/*`. Never commit directly on `main` or `develop`.
- Tool: **git-flow-next** (`git flow feature start|finish`, `git flow release start|finish`,
  `git flow hotfix …`). Pass `-M "<conventional message>"` on finish and use `GIT_EDITOR=true`.
- Commits: English, [Conventional Commits](https://www.conventionalcommits.org/) (`feat(scope): …`,
  `fix: …`, `docs: …`, `test: …`, `build: …`, `ci: …`, `chore(release): X.Y.Z`), ending with the
  co-author trailer.
- Remotes: `local` (maintainer's server, used by git flow) and `github`. **Commit only when asked;
  push only when asked**, then push to **both**.
- Releases follow `docs/releasing.md` (versions, CHANGELOG, tag, workflows, `gh release create`).

## Verifying changes

- Always run lint, typecheck and tests. Add tests: server tests use `fastify.inject` with an
  in-memory DB and temp data dir (`apps/server/test/helpers.ts`); web tests use Testing Library
  with a fake `fetch`.
- For UI changes, check them in a real browser: a throw-away server plus a Playwright script with
  `playwright-core` (installed in a scratch dir) and `chromium.launch({ channel: 'chrome' })`,
  `devices['Pixel 7']`, `locale: 'it-IT'`. Take screenshots and look at them. jsdom misses real
  browser behaviour: a `<label>` forwarding clicks broke the item picker once, so composite
  controls use `<Field group>`.
- Report honestly what was and wasn't verified (e.g. "not tested on the maintainer's phone").
