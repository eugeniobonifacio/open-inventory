# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

[0.1.0]: https://github.com/eugeniobonifacio/open-inventory/releases/tag/v0.1.0
