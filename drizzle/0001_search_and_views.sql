-- SQLite-only: full-text name search. `scripts/db/import.ts` fills it with folded text, because
-- remove_diacritics does not map đ to d.
CREATE VIRTUAL TABLE client_search USING fts5(
  name, aliases, place,
  tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
-- The mv_* names follow the PRD. SQLite has no materialised views; these are read at build time.
CREATE VIEW mv_client_presence AS
SELECT
  client_id,
  count(DISTINCT centre_id) AS centres,
  count(DISTINCT year) AS years,
  count(DISTINCT centre_id || ':' || year) AS lists,
  min(year) AS first_year,
  max(year) AS last_year,
  min(CASE WHEN list_order = 'importance' THEN list_position END) AS best_importance_rank,
  max(CASE WHEN quality = 'ocr' THEN 1 ELSE 0 END) AS has_ocr
FROM client_appearance
WHERE deleted_at IS NULL
GROUP BY client_id;
--> statement-breakpoint
CREATE VIEW mv_year_centre AS
SELECT
  s.year, s.centre_id, s.clients_count, s.contracts_count,
  s.currency, s.fee_12_original_cents, s.fee_12_eur_cents,
  s.fee_05_original_cents, s.fee_05_eur_cents, s.quality, s.note,
  (SELECT count(*) FROM client_appearance a
    WHERE a.centre_id = s.centre_id AND a.year = s.year AND a.deleted_at IS NULL) AS listed_rows
FROM centre_year_summary s
WHERE s.deleted_at IS NULL;
--> statement-breakpoint
CREATE VIEW mv_centre_series AS
SELECT
  v.centre_id, v.indicator_code, v.year, v.value,
  v.amount_original_cents, v.currency, v.amount_eur_cents, v.quality, v.flag_note
FROM indicator_value v
WHERE v.deleted_at IS NULL;
