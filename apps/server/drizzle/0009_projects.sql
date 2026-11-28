CREATE TABLE `bom_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`item_id` integer NOT NULL,
	`quantity` real NOT NULL,
	`note` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bom_lines_project_item_uq` ON `bom_lines` (`project_id`,`item_id`);--> statement-breakpoint
CREATE INDEX `bom_lines_item_idx` ON `bom_lines` (`item_id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'planned' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "projects_status_ck" CHECK("projects"."status" IN ('planned', 'active', 'done'))
);
--> statement-breakpoint
ALTER TABLE `movements` ADD `project_id` integer REFERENCES projects(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX `movements_project_idx` ON `movements` (`project_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `projects_name_uq` ON `projects` (`name` COLLATE NOCASE);