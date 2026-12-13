CREATE TABLE `quote_settings` (
	`owner` text PRIMARY KEY NOT NULL,
	`revision` text NOT NULL,
	`settings` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `quotes` ADD `snapshot` text;