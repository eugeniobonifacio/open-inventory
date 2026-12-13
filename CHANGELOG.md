# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The parts and movements lists load the next page by themselves when you scroll to the end.
  _Show more_ remains as a fallback.

### Fixed

- Lists with more than 200 parts or movements: the fifth _Show more_ failed with an error. Pages
  are now requested 50 at a time with an offset and appended, so there's no upper limit and pages
  already loaded aren't downloaded again.

## [0.4.0] - 2026-11-30

Purchase totals on stock-ins.

### Added

- **Purchase total on stock-ins**: next to the unit price, a _Total_ field. Type the amount paid
  (e.g. 12.99 for 5 pieces) and the unit price is computed (2.598); type the unit price and the
  total is shown. Changing the quantity recomputes the field you didn't type. Only the unit price
  is stored, as before.

## [0.3.0] - 2026-11-29

Tags, plus release and upgrade documentation.

### Added

- **Tags**: free, case-insensitive labels on parts, across categories. Tag field with suggestions in
  the part form; tag filter in search (several tags = parts with all of them); tags on cards and
  part pages (tap to filter); _Manage → Lists → Tags_ to rename (renaming onto an existing tag
  merges them) or delete. Tags are searchable as text and exported in the CSV. Unused tags are
  removed automatically.
- **Documentation**: [docs/releasing.md](docs/releasing.md) (release and hotfix procedure),
  [docs/ROADMAP.md](docs/ROADMAP.md) (planned work), README sections on updating and on running
  without Docker (with a systemd example).

### Upgrade notes

- A database migration adds the tag tables and rebuilds the search index at startup. It runs
  automatically; back up before upgrading as usual.

## [0.2.0] - 2026-11-29

Internationalization and deployment documentation.

### Added

- **Settings page** (gear icon in the header): pick the interface language (saved in the
  browser), plus version, license and source links.
- **Language detection**: saved choice, then the browser's preferred languages (exact tag, then
  base language), then English. `<html lang>` follows the active language.
- **Translations as files**: languages are discovered from `apps/web/src/i18n/locales/*.json` and
  loaded on demand. Tests check that every language has the same keys and placeholders as English.
  See [docs/translations.md](docs/translations.md).
- **Reverse proxy guide** ([docs/reverse-proxy.md](docs/reverse-proxy.md)): requirements, what
  works over plain HTTP, Caddy, nginx and Traefik examples.

### Changed

- The unit proposed for new parts, the unit suggestions and the document type suggestions follow
  the interface language (e.g. `pz`/`pcs`, `manuale`/`manual`).
- Source code comments and test names are in English.
- README, `docker-compose.yml` and links point to `ghcr.io/eugeniobonifacio/open-inventory`.

### Fixed

- The bottom navigation label and the web app manifest no longer have a hardcoded language.

## [0.1.0] - 2026-11-29

First public version: a complete rewrite of Open Inventory.

### Added

- **Browse and Manage modes**: Browse is strictly read-only; every change happens under `/manage`.
- **Catalog**: parts with free parameters, hierarchical categories and locations created on the fly.
- **Search**: one full-text search everywhere (prefix, accent-insensitive), including parameters,
  notes, supplier part numbers, categories and locations; filters for category, location (including
  sub-levels) and low stock.
- **Photos**: phone camera capture, upload, paste and drag & drop; client-side compression;
  server-side variants with EXIF orientation and metadata removal; crop and rotate editor.
- **Stock**: per-location stock derived from movements (stock-in, take, count) with mandatory
  reason and effective date; edit and delete in Manage without ever going negative; general
  movements view with filters and batch entry; minimum stock and low-stock warnings.
- **Suppliers**: supplier part numbers and product links, unit prices on stock-ins, last price paid.
- **Documents**: upload or import from URL, PDF first-page previews, safe serving (only PDFs and
  raster images open in the browser).
- **Projects**: bill of materials, buildable units, estimated cost per unit, _take parts_ for N units
  with preview, all or nothing.
- **Data**: full backup zip (database and files) and parts CSV export.
- **PWA**: installable over HTTPS, with auto-updating app shell.
- **Docker**: single Alpine-based multi-arch image (amd64, arm64) with healthcheck; GitHub Actions
  for checks and image publishing.
- Italian and English user interface.

[Unreleased]: https://github.com/eugeniobonifacio/open-inventory/compare/v0.4.0...develop
[0.4.0]: https://github.com/eugeniobonifacio/open-inventory/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/eugeniobonifacio/open-inventory/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/eugeniobonifacio/open-inventory/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/eugeniobonifacio/open-inventory/releases/tag/v0.1.0
