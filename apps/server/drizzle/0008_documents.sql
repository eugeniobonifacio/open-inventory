ALTER TABLE `attachments` ADD `title` text;--> statement-breakpoint
ALTER TABLE `attachments` ADD `doc_type` text;--> statement-breakpoint
ALTER TABLE `attachments` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `attachments` ADD `has_thumb` integer DEFAULT false NOT NULL;