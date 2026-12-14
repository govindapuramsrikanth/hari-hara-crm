CREATE TABLE `business_invites` (
	`email` text PRIMARY KEY NOT NULL,
	`digest` text NOT NULL,
	`expires` integer NOT NULL
);
