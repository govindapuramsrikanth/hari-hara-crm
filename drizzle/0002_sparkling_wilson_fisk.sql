CREATE TABLE `market_profiles` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`details` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE TABLE `market_weeks` (
	`owner` text NOT NULL,
	`profile_id` text NOT NULL,
	`week` text NOT NULL,
	`public_values` text,
	`insight_values` text,
	PRIMARY KEY(`owner`, `profile_id`, `week`)
);
--> statement-breakpoint
ALTER TABLE `leads` ADD `campaign` text;--> statement-breakpoint
ALTER TABLE `leads` ADD `content_url` text;--> statement-breakpoint
ALTER TABLE `scheduled_followups` ADD `approved_at` text;--> statement-breakpoint
ALTER TABLE `scheduled_followups` ADD `approved_phone` text;