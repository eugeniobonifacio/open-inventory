-- Nomi unici tra fratelli (case-insensitive); la radice è parent_id NULL → 0.
CREATE UNIQUE INDEX `categories_sibling_name_uq` ON `categories` (coalesce(`parent_id`, 0), `name` COLLATE NOCASE);
--> statement-breakpoint
CREATE UNIQUE INDEX `locations_sibling_name_uq` ON `locations` (coalesce(`parent_id`, 0), `name` COLLATE NOCASE);
--> statement-breakpoint
-- Indice full-text dei componenti (rowid = items.id), mantenuto da src/search-index.ts.
-- category/location contengono il percorso completo (es. "Laboratorio Armadio Cassetto 3").
CREATE VIRTUAL TABLE `items_fts` USING fts5(
  name, sku, description, notes, params, category, location,
  tokenize = 'unicode61 remove_diacritics 2',
  prefix = '1 2 3'
);
