-- Data effettiva del movimento (es. data d'acquisto). I movimenti esistenti prendono la data di inserimento.
ALTER TABLE `movements` ADD `date` text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE `movements` SET `date` = date(`created_at`) WHERE `date` = '';
--> statement-breakpoint
CREATE INDEX `movements_item_date_idx` ON `movements` (`item_id`,`date`);
