CREATE TABLE `movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`location_id` integer,
	`type` text NOT NULL,
	`delta` real NOT NULL,
	`note` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "movements_type_ck" CHECK("movements"."type" IN ('in', 'out', 'adjust'))
);
--> statement-breakpoint
CREATE INDEX `movements_item_idx` ON `movements` (`item_id`,`location_id`);--> statement-breakpoint
CREATE INDEX `movements_location_idx` ON `movements` (`location_id`);