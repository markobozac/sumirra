CREATE TABLE `app_user` (
	`id` text PRIMARY KEY NOT NULL,
	`email_encrypted` text NOT NULL,
	`email_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text DEFAULT 'user' NOT NULL,
	`verification_level` integer DEFAULT 0 NOT NULL,
	`trusted_at` text,
	`banned_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_user_email_hash_unique` ON `app_user` (`email_hash`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`before_json` text,
	`after_json` text,
	`at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`actor_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `calc_parameter_set` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`effective_from` text NOT NULL,
	`effective_to` text NOT NULL,
	`rates_json` text NOT NULL,
	`label` text NOT NULL,
	`legal_source` text NOT NULL,
	`approved_by` text,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calc_parameter_set_effective_from_unique` ON `calc_parameter_set` (`effective_from`);--> statement-breakpoint
CREATE TABLE `centre` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`full_name` text NOT NULL,
	`slug` text NOT NULL,
	`website` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `centre_slug_unique` ON `centre` (`slug`);--> statement-breakpoint
CREATE TABLE `centre_year_summary` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`clients_count` integer,
	`contracts_count` integer,
	`currency` text NOT NULL,
	`fee_12_original_cents` integer,
	`fee_12_eur_cents` integer,
	`fee_05_original_cents` integer,
	`fee_05_eur_cents` integer,
	`note` text,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "centre_year_summary_currency" CHECK("centre_year_summary"."currency" is null or "centre_year_summary"."currency" = case when "centre_year_summary"."year" <= 2022 then 'HRK' else 'EUR' end)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `centre_year_summary_key` ON `centre_year_summary` (`centre_id`,`year`);--> statement-breakpoint
CREATE TABLE `client` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`display_name` text NOT NULL,
	`match_key` text NOT NULL,
	`legal_form` text NOT NULL,
	`place` text,
	`postcode` text,
	`county` text,
	`oib` text,
	`status` text DEFAULT 'active' NOT NULL,
	`merged_into_id` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`merged_into_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `client_slug_unique` ON `client` (`slug`);--> statement-breakpoint
CREATE INDEX `client_match_key` ON `client` (`match_key`);--> statement-breakpoint
CREATE INDEX `client_postcode` ON `client` (`postcode`);--> statement-breakpoint
CREATE TABLE `client_alias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`alias` text NOT NULL,
	`normalised_alias` text NOT NULL,
	`origin` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `client_alias_key` ON `client_alias` (`client_id`,`alias`);--> statement-breakpoint
CREATE TABLE `client_appearance` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`raw_name` text NOT NULL,
	`postcode` text,
	`place` text,
	`address` text,
	`list_position` integer,
	`list_order` text NOT NULL,
	`original_client_id` integer NOT NULL,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`original_client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `client_appearance_client` ON `client_appearance` (`client_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `client_appearance_position` ON `client_appearance` (`centre_id`,`year`,`list_position`);--> statement-breakpoint
CREATE TABLE `client_reply` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`author_name` text NOT NULL,
	`body` text NOT NULL,
	`verified_by` text,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`verified_by`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `client_year_metric` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`jobs` integer,
	`contracts` integer,
	`gross_amount_original_cents` integer,
	`currency` text,
	`gross_amount_eur_cents` integer,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `client_year_metric_key` ON `client_year_metric` (`client_id`,`centre_id`,`year`);--> statement-breakpoint
CREATE TABLE `comment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`user_id` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`moderation_reason` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `comment_client` ON `comment` (`client_id`,`status`);--> statement-breakpoint
CREATE TABLE `comment_report` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`comment_id` integer NOT NULL,
	`reason` text NOT NULL,
	`reporter_id` text,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`comment_id`) REFERENCES `comment`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reporter_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `content_page` (
	`slug` text NOT NULL,
	`version` integer NOT NULL,
	`body` text NOT NULL,
	`editor_id` text,
	`changed_at` text NOT NULL,
	`change_reason` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	PRIMARY KEY(`slug`, `version`),
	FOREIGN KEY (`editor_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `foi_document` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`foi_request_id` integer NOT NULL,
	`kind` text NOT NULL,
	`storage_key` text NOT NULL,
	`unlocked_batch_id` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`foi_request_id`) REFERENCES `foi_request`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`unlocked_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `foi_request` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipient` text NOT NULL,
	`sent_at` text,
	`subject` text NOT NULL,
	`status` text NOT NULL,
	`response_due` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `follow` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`confirmed_at` text,
	`unsubscribed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `import_batch` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`started_at` text NOT NULL,
	`tool_version` text NOT NULL,
	`input_name` text NOT NULL,
	`input_hash` text NOT NULL,
	`status` text NOT NULL,
	`row_counts` text NOT NULL,
	`approved_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `import_batch_input_hash_unique` ON `import_batch` (`input_hash`);--> statement-breakpoint
CREATE TABLE `import_check` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`import_batch_id` integer NOT NULL,
	`key` text NOT NULL,
	`status` text NOT NULL,
	`detail` text NOT NULL,
	`acknowledged_by` text,
	`acknowledged_reason` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `indicator` (
	`code` text PRIMARY KEY NOT NULL,
	`name_hr` text NOT NULL,
	`unit` text NOT NULL,
	`group` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `indicator_value` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`indicator_code` text NOT NULL,
	`value` real,
	`amount_original_cents` integer,
	`currency` text,
	`amount_eur_cents` integer,
	`flag_note` text,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`indicator_code`) REFERENCES `indicator`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "indicator_value_currency" CHECK("indicator_value"."currency" is null or "indicator_value"."currency" = case when "indicator_value"."year" <= 2022 then 'HRK' else 'EUR' end),
	CONSTRAINT "indicator_value_one_kind" CHECK(("indicator_value"."value" is null) <> ("indicator_value"."amount_original_cents" is null) and ("indicator_value"."amount_original_cents" is null) = ("indicator_value"."currency" is null) and ("indicator_value"."amount_original_cents" is null) = ("indicator_value"."amount_eur_cents" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `indicator_value_key` ON `indicator_value` (`centre_id`,`year`,`indicator_code`);--> statement-breakpoint
CREATE TABLE `investment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`activity` text NOT NULL,
	`type` text,
	`amount_original_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`amount_eur_cents` integer NOT NULL,
	`note` text,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "investment_currency" CHECK("investment"."currency" is null or "investment"."currency" = case when "investment"."year" <= 2022 then 'HRK' else 'EUR' end)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `investment_key` ON `investment` (`centre_id`,`year`,`activity`,`type`);--> statement-breakpoint
CREATE TABLE `investment_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`investment_id` integer NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`description` text,
	`amount_original_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`amount_eur_cents` integer NOT NULL,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`investment_id`) REFERENCES `investment`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "investment_item_currency" CHECK("investment_item"."currency" is null or "investment_item"."currency" = case when "investment_item"."year" <= 2022 then 'HRK' else 'EUR' end)
);
--> statement-breakpoint
CREATE INDEX `investment_item_investment` ON `investment_item` (`investment_id`);--> statement-breakpoint
CREATE TABLE `merge_candidate` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_a` integer NOT NULL,
	`client_b` integer NOT NULL,
	`score` real NOT NULL,
	`signals_json` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_a`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`client_b`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "merge_candidate_ordered" CHECK("merge_candidate"."client_a" < "merge_candidate"."client_b")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merge_candidate_pair` ON `merge_candidate` (`client_a`,`client_b`);--> statement-breakpoint
CREATE INDEX `merge_candidate_queue` ON `merge_candidate` (`status`,`score`);--> statement-breakpoint
CREATE TABLE `merge_event` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`survivor_id` integer NOT NULL,
	`merged_ids_json` text NOT NULL,
	`moved_appearance_ids_json` text NOT NULL,
	`actor_id` text,
	`reason` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`survivor_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `min_hourly_wage` (
	`year` integer PRIMARY KEY NOT NULL,
	`currency` text NOT NULL,
	`min_monthly_gross_original_cents` integer NOT NULL,
	`min_monthly_gross_eur_cents` integer NOT NULL,
	`hourly_original_cents` integer NOT NULL,
	`hourly_eur_cents` integer NOT NULL,
	`effective_from` text NOT NULL,
	`decree_source_id` integer,
	`decision_source_id` integer,
	`flag` text,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`decree_source_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decision_source_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `not_same_pair` (
	`client_a` integer NOT NULL,
	`client_b` integer NOT NULL,
	`actor_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	PRIMARY KEY(`client_a`, `client_b`),
	FOREIGN KEY (`client_a`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`client_b`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "not_same_pair_ordered" CHECK("not_same_pair"."client_a" < "not_same_pair"."client_b")
);
--> statement-breakpoint
CREATE TABLE `other_art14` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`label` text NOT NULL,
	`amount_original_cents` integer,
	`currency` text,
	`amount_eur_cents` integer,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "other_art14_currency" CHECK("other_art14"."currency" is null or "other_art14"."currency" = case when "other_art14"."year" <= 2022 then 'HRK' else 'EUR' end)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `other_art14_key` ON `other_art14` (`centre_id`,`year`,`label`);--> statement-breakpoint
CREATE TABLE `project_05` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`seq` text,
	`title` text NOT NULL,
	`holder` text,
	`type` text,
	`currency` text NOT NULL,
	`approved_original_cents` integer,
	`approved_eur_cents` integer,
	`paid_original_cents` integer,
	`paid_eur_cents` integer,
	`quality` text NOT NULL,
	`source_document_id` integer NOT NULL,
	`page` integer,
	`method` text NOT NULL,
	`import_batch_id` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_document_id`) REFERENCES `source_document`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_05_currency" CHECK("project_05"."currency" is null or "project_05"."currency" = case when "project_05"."year" <= 2022 then 'HRK' else 'EUR' end)
);
--> statement-breakpoint
CREATE INDEX `project_05_centre_year` ON `project_05` (`centre_id`,`year`);--> statement-breakpoint
CREATE TABLE `rating` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`user_id` text NOT NULL,
	`paid_on_time` integer NOT NULL,
	`matched_agreement` integer NOT NULL,
	`conditions` integer NOT NULL,
	`would_return` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "rating_range" CHECK("rating"."paid_on_time" between 1 and 5 and "rating"."matched_agreement" between 1 and 5 and "rating"."conditions" between 1 and 5 and "rating"."would_return" between 1 and 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rating_one_per_user` ON `rating` (`client_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `registry_match` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`registry_id` text NOT NULL,
	`oib` text,
	`activity_code` text,
	`confidence` real NOT NULL,
	`confirmed_by` text,
	`confirmed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`confirmed_by`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `scorecard_result` (
	`centre_id` text NOT NULL,
	`year` integer NOT NULL,
	`rule_set_id` integer NOT NULL,
	`score` real NOT NULL,
	`evidence_json` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	PRIMARY KEY(`centre_id`, `year`, `rule_set_id`),
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rule_set_id`) REFERENCES `scorecard_rule_set`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `scorecard_rule_set` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`version` text NOT NULL,
	`effective_from` text NOT NULL,
	`rules_json` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scorecard_rule_set_version_unique` ON `scorecard_rule_set` (`version`);--> statement-breakpoint
CREATE TABLE `slug_redirect` (
	`entity` text NOT NULL,
	`old_slug` text NOT NULL,
	`new_slug` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	PRIMARY KEY(`entity`, `old_slug`)
);
--> statement-breakpoint
CREATE TABLE `source_document` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`centre_id` text,
	`year` integer,
	`report_type` text NOT NULL,
	`publisher_url` text,
	`file_hash` text,
	`storage_key` text,
	`format` text,
	`published_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`centre_id`) REFERENCES `centre`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `source_document_file_hash_unique` ON `source_document` (`file_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `source_document_report` ON `source_document` (`centre_id`,`year`,`report_type`);--> statement-breakpoint
CREATE TABLE `takedown_request` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`requester` text NOT NULL,
	`basis` text NOT NULL,
	`status` text NOT NULL,
	`decided_by` text,
	`decided_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`decided_by`) REFERENCES `app_user`(`id`) ON UPDATE no action ON DELETE no action
);
