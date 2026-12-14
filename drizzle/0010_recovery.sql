ALTER TABLE `accounts` ADD `recovery_hash` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `recovery_sent` integer;--> statement-breakpoint
ALTER TABLE `accounts` ADD `recovery_window` integer;--> statement-breakpoint
ALTER TABLE `accounts` ADD `recovery_count` integer DEFAULT 0 NOT NULL;