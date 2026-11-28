-- Completa la 0005 (che su alcuni database di sviluppo è stata applicata in una versione parziale).
-- Tutto è idempotente: funziona sia dopo la 0005 parziale sia su un database nuovo.

-- 1) Nomi fornitore unici, senza distinguere maiuscole.
CREATE UNIQUE INDEX IF NOT EXISTS `suppliers_name_uq` ON `suppliers` (`name` COLLATE NOCASE);
--> statement-breakpoint

-- 2) movements.supplier_id deve essere ON DELETE SET NULL (un fornitore usato solo nei movimenti
--    si può eliminare). SQLite non modifica le FK: si ricrea la tabella copiando i dati.
CREATE TABLE `movements_new` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`location_id` integer,
	`type` text NOT NULL,
	`delta` real NOT NULL,
	`note` text,
	`supplier_id` integer,
	`unit_price` real,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "movements_type_ck" CHECK("type" IN ('in', 'out', 'adjust'))
);
--> statement-breakpoint
INSERT INTO `movements_new` (`id`, `item_id`, `location_id`, `type`, `delta`, `note`, `supplier_id`, `unit_price`, `created_at`)
  SELECT `id`, `item_id`, `location_id`, `type`, `delta`, `note`, `supplier_id`, `unit_price`, `created_at` FROM `movements`;
--> statement-breakpoint
DROP TABLE `movements`;
--> statement-breakpoint
ALTER TABLE `movements_new` RENAME TO `movements`;
--> statement-breakpoint
CREATE INDEX `movements_item_idx` ON `movements` (`item_id`,`location_id`);
--> statement-breakpoint
CREATE INDEX `movements_location_idx` ON `movements` (`location_id`);
--> statement-breakpoint

-- 3) Indice di ricerca con fornitori e codici fornitore. All'avvio SearchIndex.rebuildIfStale()
--    lo ripopola, perché i conteggi non coincidono più.
DROP TABLE IF EXISTS `items_fts`;
--> statement-breakpoint
CREATE VIRTUAL TABLE `items_fts` USING fts5(
  name, sku, description, notes, params, category, location, suppliers,
  tokenize = 'unicode61 remove_diacritics 2',
  prefix = '1 2 3'
);
