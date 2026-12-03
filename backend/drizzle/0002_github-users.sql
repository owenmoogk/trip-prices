-- Sign-in moves from username and password to GitHub, so every existing account (and
-- its sessions and favorites) is deleted: people start fresh by signing in with GitHub.
DELETE FROM `sessions`;--> statement-breakpoint
DELETE FROM `favorites`;--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`github_id` integer NOT NULL,
	`login` text NOT NULL,
	`name` text,
	`avatar_url` text NOT NULL,
	`created_at` text NOT NULL,
	`last_login_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_github_id_unique` ON `users` (`github_id`);
