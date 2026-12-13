CREATE TABLE `scheduled_followups` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`lead_id` text NOT NULL,
	`quote_id` text NOT NULL,
	`scheduled_at` text NOT NULL,
	`message` text NOT NULL,
	`status` text NOT NULL,
	`revision` text NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`quote_id`) REFERENCES `quotes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `scheduled_followups_queue` ON `scheduled_followups` (`owner`,`status`,`scheduled_at`);--> statement-breakpoint
ALTER TABLE `quotes` ADD `catalog_prices` text;