ALTER TABLE `centers` ADD `gallery` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `centers` ADD `stats_years` integer;--> statement-breakpoint
ALTER TABLE `centers` ADD `stats_patients` integer;