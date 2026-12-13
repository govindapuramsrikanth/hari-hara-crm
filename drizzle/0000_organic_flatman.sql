CREATE TABLE `activity` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`lead_id` text NOT NULL,
	`kind` text NOT NULL,
	`note` text NOT NULL,
	`due` text,
	`created` text NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `activity_owner_lead` ON `activity` (`owner`,`lead_id`);--> statement-breakpoint
CREATE TABLE `leads` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`source` text NOT NULL,
	`location` text NOT NULL,
	`language` text NOT NULL,
	`interest` text NOT NULL,
	`notes` text NOT NULL,
	`stage` text NOT NULL,
	`due` text,
	`first_reply` text,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `leads_owner_phone` ON `leads` (`owner`,`phone`);--> statement-breakpoint
CREATE TABLE `quotes` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`lead_id` text NOT NULL,
	`customer` text NOT NULL,
	`phone` text NOT NULL,
	`location` text NOT NULL,
	`machine` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price` integer NOT NULL,
	`terms` text NOT NULL,
	`created` text NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `quotes_owner_lead` ON `quotes` (`owner`,`lead_id`);