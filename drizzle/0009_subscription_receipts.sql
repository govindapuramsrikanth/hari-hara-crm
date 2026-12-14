CREATE TABLE `subscription_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`buyer` text NOT NULL,
	`paise` integer NOT NULL,
	`paid` text NOT NULL,
	`method` text NOT NULL,
	`created` integer NOT NULL,
	`voided` integer,
	FOREIGN KEY (`buyer`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
