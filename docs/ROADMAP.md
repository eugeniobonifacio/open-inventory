# Roadmap

Planned work, ideas and known technical debt. What has already shipped is in
[CHANGELOG.md](../CHANGELOG.md). Items are roughly ordered by value. Each one lists the why, a
suggested design and the pitfalls already known.

Ground rules that every item must respect (see also [CLAUDE.md](../CLAUDE.md)):

- **Browse mode is strictly read-only.** Every write lives under `/manage/*`.
- **Stock changes only through movements** with a mandatory reason (and an effective date).
  They must never make a location's stock negative.
- **Migrations are append-only**: never edit one that has been generated and applied.
- **Every UI string goes through i18n**, in `it.json` and `en.json` (the completeness test
  enforces it).

---

## Features

### 1. QR labels for locations (and parts)

**Why.** Print a label for a drawer or box; scanning it with the phone camera opens what it
contains. This was in the original plan ("later").

**Design.**

- _Manage → Lists → Locations_: "Print labels" for one location, a subtree or a selection.
  It opens a print-optimized page (A4 sheet of labels, CSS `@media print`) with the QR code, the
  path and the name.
- The QR encodes an absolute URL: `<PUBLIC_URL>/?loc=<id>` (Browse search filtered on that
  location, sub-levels included). It needs a new `PUBLIC_URL` setting (env, shown in _Settings_),
  because the server can't know the address phones will use. Fallback: `window.location.origin`.
- Generate QR codes client-side (e.g. the `qrcode` npm package, MIT), no server dependency.
- Possibly also part labels (`/items/<id>`).

**Pitfalls.** Over plain HTTP, scanning works with the phone's own camera app (it just opens the
URL). An in-app scanner needs HTTPS: see item 10.

### 2. Optional login

**Why.** There's no authentication today. That's fine on a trusted LAN, but not when the app is
exposed. Also in the original plan ("later").

**Design.**

- Off by default (current behaviour). Enabled with env, e.g. `AUTH_MODE=password` and an admin
  password hash, or a small users table.
- An option to keep **Browse public and protect only Manage** fits the two-mode model well.
- Session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` when served over HTTPS), Fastify hook on
  `/api` routes that write, plus a login page.
- Movements could then record who made them (new nullable `user_id` column).

**Pitfalls.** Backups and the CSV export must be protected too. Document the interaction with
reverse-proxy auth (already described in `docs/reverse-proxy.md`).

### 3. Transfer between locations

**Why.** Moving parts from one drawer to another takes two movements today (take + stock-in).

**Design.** A "Transfer" action in the movement dialog (from location → to location, quantity,
reason, date). Store it as **two linked movements** (new `transfer_id` or `pair_id` column), so the
"stock = sum of movements per location" model stays unchanged. Editing or deleting one side
affects both. Show it as a single line in the history.

**Pitfalls.** The non-negative check applies to the source location. The project BOM "take"
already picks from several locations: keep it separate.

### 4. Import from CSV / Excel

**Why.** Starting from an existing spreadsheet means entering every part by hand today.

**Design.**

- _Manage → Lists → Data → Import_: upload a CSV (and XLSX via a small parser), then map columns
  (name, code, category path, location path, unit, quantity, minimum, tags, parameters, supplier
  and supplier code).
- **Preview with a dry run**: what will be created or updated, and errors per row. Then confirm.
- Reuse `ensurePath` for categories and locations, the tag upsert, and an initial stock-in with
  reason "Import" plus the file name.
- Match existing parts by code (SKU) to update instead of duplicating.

**Pitfalls.** Decimal commas and separators (`;` in Italian Excel), encodings, large files
(stream or paginate). Everything should happen in one transaction, or report partial results
clearly.

### 5. Restore a backup from the UI

**Why.** Restoring a backup is a manual operation today (stop, unzip, start).

**Design.** _Manage → Lists → Data → Restore_: upload the backup zip, validate it (contains
`inventory.db` with the expected tables, migrations not newer than the app), take an automatic
backup of the current data, swap the database and files atomically (write to a temp dir, then
rename), reopen the DB connection, run migrations and rebuild the search index.

**Pitfalls.** It's destructive: ask for an explicit confirmation (type "RESTORE"), protect it with
login once item 2 exists, and handle the open SQLite connection and WAL files.

### 6. Search inside document titles and types

**Why.** Searching "application note" or a datasheet title should find the part.

**Design.** Add a `documents` column to `items_fts` (a new migration that recreates the FTS table,
as done for suppliers and tags) and include `title`, `doc_type` and `original_name` in
`search-index.ts`. Reindex the part when its documents change.

### 7. Remember the last catalog search

**Why.** Going from a filtered list to _Locations_ or _Projects_ and back to _Parts_ loses the
search and the filters.

**Design.** Save the last catalog search params per mode in `sessionStorage` (wrapped in
try/catch) and use them when navigating to `/` or `/manage` from the navigation bar; the header
search icon focuses the field as now.

### 8. Shopping list from low stock

**Why.** "What do I need to buy, and from whom?"

**Design.** A Browse page listing low-stock parts grouped by their last supplier, with the
quantity to reach the minimum, supplier part numbers and links, and the last price. Export it as
CSV. Optionally include the shortfall of a project for N units (from the BOM preview).

### 9. Inventory value

**Why.** A total value of the stock, and per category or location.

**Design.** Stock × last price (or the average of stock-ins). A small report page; parts without a
price are listed separately, as the project cost already does.

### 10. In-app barcode/QR scanner

**Why.** Scanning manufacturer or supplier barcodes (e.g. LCSC/Mouser labels with DataMatrix) to
find or create parts quickly.

**Design.** Use `BarcodeDetector` where available, with a JS fallback (e.g. `zxing-wasm`). Scanning
a code searches it (supplier codes are already indexed); if nothing is found, offer to create the
part in Manage with the code prefilled.

**Pitfalls.** `getUserMedia` needs a **secure context (HTTPS)**. Over plain HTTP, keep using the
file input with `capture` (photos only) and the phone's camera app for QR codes (item 1).

### 11. More languages

The structure is ready (`docs/translations.md`). New languages need translations reviewed by
native speakers. Good candidates: German, French, Spanish.

### 12. Smaller items

- **Tag colours**: an optional colour per tag (needs a column and a picker in the Tags page).
- **API default unit**: `itemInput.unit` defaults to `pz`. The web app always sends the localized
  default, but API clients that omit the unit get `pz`.
- **Edit the movement type**: today it's fixed after creation (delete and recreate instead).

---

## Technical debt

- **End-to-end tests in CI.** Flows were verified with ad-hoc Playwright scripts driving the local
  Chrome (`playwright-core` with `channel: 'chrome'`). Turn the important ones (create part with
  photo, movement, batch entry, BOM take, tags filter) into a Playwright suite run in CI.
- **Bundle size.** The main JS chunk is about 400 KB (pdf.js is already split out). Add route-level
  code splitting (lazy routes for Manage pages, the photo editor and the projects pages).
- **Merge commit messages.** When `git flow release finish` merges `main` back into `develop`, it
  uses git's default message ("Merge branch 'main' into develop"), which isn't a Conventional
  Commit. Merge commits are usually exempt, but a custom message would be more consistent.
- **Test titles vs data.** Test names are in English, but fixture data stays Italian ("LED rosso",
  "Cassetto"). That's intentional: it's realistic data, and the tests assert on Italian UI strings
  with `it|en` regexes.
- **Dependabot.** Weekly PRs target `develop`; review and merge them, or group them more
  aggressively if they become noisy.
