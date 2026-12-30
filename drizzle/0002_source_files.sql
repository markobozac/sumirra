DROP INDEX `source_document_file_hash_unique`;--> statement-breakpoint
DROP INDEX `source_document_report`;--> statement-breakpoint
ALTER TABLE `source_document` ADD `part` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `source_document` ADD `page_count` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `source_document_report` ON `source_document` (`centre_id`,`year`,`report_type`,`part`);