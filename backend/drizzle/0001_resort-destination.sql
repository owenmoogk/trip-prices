DROP INDEX `resorts_name_unique`;--> statement-breakpoint
-- Every resort before this came from the Toronto → Riviera Maya search. The default
-- only fills those rows; new rows always set the destination.
ALTER TABLE `resorts` ADD `destination` text NOT NULL DEFAULT 'Mayan Riviera, Mexico';--> statement-breakpoint
CREATE UNIQUE INDEX `resorts_name_destination` ON `resorts` (`name`,`destination`);
