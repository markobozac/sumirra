/**
 * Database schema, PRD section 10 (plus the merge tables of section 12).
 * Money is integer cents with a currency, dates are ISO text. Column types stay portable;
 * SQLite-only parts (the FTS5 index) live in a hand-written migration.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

export const QUALITIES = [
  'direct',
  'calculated',
  'assumed_basis',
  'unclear_basis',
  'ocr',
  'machine_extracted',
  'manual',
] as const;
export type Quality = (typeof QUALITIES)[number];

/** How the value left its source. `not_recorded`: the prototype does not say. */
export const METHODS = [
  'pdf_text',
  'ocr',
  'xlsx',
  'script',
  'calculated',
  'manual',
  'not_recorded',
] as const;
export type Method = (typeof METHODS)[number];

export const CURRENCIES = ['HRK', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const LEGAL_FORMS = [
  'doo',
  'jdoo',
  'dd',
  'kd',
  'obrt',
  'association',
  'public_institution',
  'other',
] as const;
export type LegalForm = (typeof LEGAL_FORMS)[number];

const now = () => new Date().toISOString();
const id = () => integer('id').primaryKey({ autoIncrement: true });
const lifecycle = () => ({
  createdAt: text('created_at').notNull().$defaultFn(now),
  updatedAt: text('updated_at').notNull().$defaultFn(now).$onUpdateFn(now),
  deletedAt: text('deleted_at'),
});

/** HRK through 2022, EUR from 2023. */
const currencyMatchesYear = (
  name: string,
  table: { currency: AnySQLiteColumn; year: AnySQLiteColumn },
) =>
  check(
    name,
    sql`${table.currency} is null or ${table.currency} = case when ${table.year} <= 2022 then 'HRK' else 'EUR' end`,
  );

// --- Provenance -------------------------------------------------------------------------------

export const centre = sqliteTable('centre', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  fullName: text('full_name').notNull(),
  slug: text('slug').notNull().unique(),
  website: text('website'),
  ...lifecycle(),
});

export const importBatch = sqliteTable('import_batch', {
  id: id(),
  startedAt: text('started_at').notNull(),
  toolVersion: text('tool_version').notNull(),
  inputName: text('input_name').notNull(),
  /** SHA-256 of the input file. */
  inputHash: text('input_hash').notNull().unique(),
  status: text('status', { enum: ['staged', 'blocked', 'approved'] }).notNull(),
  rowCounts: text('row_counts', { mode: 'json' }).$type<Record<string, number>>().notNull(),
  approvedBy: text('approved_by'),
  ...lifecycle(),
});

/** Outcome of one validation check (section 11) on one batch. */
export const importCheck = sqliteTable('import_check', {
  id: id(),
  importBatchId: integer('import_batch_id')
    .notNull()
    .references(() => importBatch.id),
  /** Stable key, for example `sum_of_parts:ZG:2023:4.7_ukupno`. */
  key: text('key').notNull(),
  status: text('status', { enum: ['pass', 'warn', 'fail'] }).notNull(),
  detail: text('detail').notNull(),
  acknowledgedBy: text('acknowledged_by'),
  acknowledgedReason: text('acknowledged_reason'),
  ...lifecycle(),
});

export const sourceDocument = sqliteTable(
  'source_document',
  {
    id: id(),
    centreId: text('centre_id').references(() => centre.id),
    year: integer('year'),
    reportType: text('report_type', {
      enum: ['art5', 'art14', 'questionnaire', 'list', 'web_page'],
    }).notNull(),
    /** Set when one report is published as several files. */
    part: text('part', { enum: ['', 'projects', 'investments'] })
      .notNull()
      .default(''),
    publisherUrl: text('publisher_url'),
    /** SHA-256; null while the original is not registered. One file can hold two reports. */
    fileHash: text('file_hash'),
    storageKey: text('storage_key'),
    pageCount: integer('page_count'),
    format: text('format', { enum: ['text_pdf', 'scan', 'xlsx', 'html'] }),
    publishedAt: text('published_at'),
    ...lifecycle(),
  },
  (t) => [uniqueIndex('source_document_report').on(t.centreId, t.year, t.reportType, t.part)],
);

const provenance = () => ({
  quality: text('quality', { enum: QUALITIES }).notNull(),
  sourceDocumentId: integer('source_document_id')
    .notNull()
    .references(() => sourceDocument.id),
  /** Page of the file, from 1; null when the value could not be located in it. */
  page: integer('page'),
  method: text('method', { enum: METHODS }).notNull(),
  importBatchId: integer('import_batch_id')
    .notNull()
    .references(() => importBatch.id),
});
const centreYear = () => ({
  centreId: text('centre_id')
    .notNull()
    .references(() => centre.id),
  year: integer('year').notNull(),
});

// --- Facts ------------------------------------------------------------------------------------

export const centreYearSummary = sqliteTable(
  'centre_year_summary',
  {
    id: id(),
    ...centreYear(),
    clientsCount: integer('clients_count'),
    contractsCount: integer('contracts_count'),
    currency: text('currency', { enum: CURRENCIES }).notNull(),
    fee12Original: integer('fee_12_original_cents'),
    fee12Eur: integer('fee_12_eur_cents'),
    fee05Original: integer('fee_05_original_cents'),
    fee05Eur: integer('fee_05_eur_cents'),
    note: text('note'),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    uniqueIndex('centre_year_summary_key').on(t.centreId, t.year),
    currencyMatchesYear('centre_year_summary_currency', t),
  ],
);

export const indicator = sqliteTable('indicator', {
  code: text('code').primaryKey(),
  nameHr: text('name_hr').notNull(),
  unit: text('unit', { enum: ['count', 'money', 'money_per_hour', 'hours'] }).notNull(),
  group: text('group').notNull(),
  ...lifecycle(),
});

export const indicatorValue = sqliteTable(
  'indicator_value',
  {
    id: id(),
    ...centreYear(),
    indicatorCode: text('indicator_code')
      .notNull()
      .references(() => indicator.code),
    /** Counts and hours. Money uses the cents columns instead. */
    value: real('value'),
    amountOriginal: integer('amount_original_cents'),
    currency: text('currency', { enum: CURRENCIES }),
    amountEur: integer('amount_eur_cents'),
    flagNote: text('flag_note'),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    uniqueIndex('indicator_value_key').on(t.centreId, t.year, t.indicatorCode),
    currencyMatchesYear('indicator_value_currency', t),
    check(
      'indicator_value_one_kind',
      sql`(${t.value} is null) <> (${t.amountOriginal} is null) and (${t.amountOriginal} is null) = (${t.currency} is null) and (${t.amountOriginal} is null) = (${t.amountEur} is null)`,
    ),
  ],
);

const money = () => ({
  amountOriginal: integer('amount_original_cents').notNull(),
  currency: text('currency', { enum: CURRENCIES }).notNull(),
  amountEur: integer('amount_eur_cents').notNull(),
});

export const investment = sqliteTable(
  'investment',
  {
    id: id(),
    ...centreYear(),
    activity: text('activity').notNull(),
    type: text('type'),
    ...money(),
    note: text('note'),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    uniqueIndex('investment_key').on(t.centreId, t.year, t.activity, t.type),
    currencyMatchesYear('investment_currency', t),
  ],
);

export const investmentItem = sqliteTable(
  'investment_item',
  {
    id: id(),
    investmentId: integer('investment_id')
      .notNull()
      .references(() => investment.id),
    ...centreYear(),
    /** Null for the two items the prototype has no description for. */
    description: text('description'),
    ...money(),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    index('investment_item_investment').on(t.investmentId),
    currencyMatchesYear('investment_item_currency', t),
  ],
);

export const project05 = sqliteTable(
  'project_05',
  {
    id: id(),
    ...centreYear(),
    seq: text('seq'),
    title: text('title').notNull(),
    holder: text('holder'),
    type: text('type'),
    currency: text('currency', { enum: CURRENCIES }).notNull(),
    approvedOriginal: integer('approved_original_cents'),
    approvedEur: integer('approved_eur_cents'),
    paidOriginal: integer('paid_original_cents'),
    paidEur: integer('paid_eur_cents'),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    index('project_05_centre_year').on(t.centreId, t.year),
    currencyMatchesYear('project_05_currency', t),
  ],
);

export const otherArt14 = sqliteTable(
  'other_art14',
  {
    id: id(),
    ...centreYear(),
    label: text('label').notNull(),
    /** Null when the report states a fact without an amount. */
    amountOriginal: integer('amount_original_cents'),
    currency: text('currency', { enum: CURRENCIES }),
    amountEur: integer('amount_eur_cents'),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    uniqueIndex('other_art14_key').on(t.centreId, t.year, t.label),
    currencyMatchesYear('other_art14_currency', t),
  ],
);

export const minHourlyWage = sqliteTable('min_hourly_wage', {
  year: integer('year').primaryKey(),
  /** The published pair in its original currency: HRK through 2022, EUR from 2023. */
  currency: text('currency', { enum: CURRENCIES }).notNull(),
  monthlyOriginal: integer('min_monthly_gross_original_cents').notNull(),
  monthlyEur: integer('min_monthly_gross_eur_cents').notNull(),
  hourlyOriginal: integer('hourly_original_cents').notNull(),
  hourlyEur: integer('hourly_eur_cents').notNull(),
  effectiveFrom: text('effective_from').notNull(),
  decreeSourceId: integer('decree_source_id').references(() => sourceDocument.id),
  decisionSourceId: integer('decision_source_id').references(() => sourceDocument.id),
  /** `to_confirm` while the published value contradicts the rule. */
  flag: text('flag'),
  ...provenance(),
  ...lifecycle(),
});

export interface CalcRates {
  client_rates: { pension: number; health: number; centre_fee: number; assembly_fee: number };
  tax_free_limit: number;
  tax_free_limit_flag?: string;
  dependent_limit: number | null;
  dependent_limit_flag?: string;
  default_tax_rate: number;
}

/** One row per calendar year. `approved_by` stays null until an expert confirms the rates. */
export const calcParameterSet = sqliteTable('calc_parameter_set', {
  id: id(),
  effectiveFrom: text('effective_from').notNull().unique(),
  effectiveTo: text('effective_to').notNull(),
  rates: text('rates_json', { mode: 'json' }).$type<CalcRates>().notNull(),
  label: text('label').notNull(),
  legalSource: text('legal_source').notNull(),
  approvedBy: text('approved_by'),
  importBatchId: integer('import_batch_id')
    .notNull()
    .references(() => importBatch.id),
  ...lifecycle(),
});

// --- Clients ----------------------------------------------------------------------------------

export const client = sqliteTable(
  'client',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    displayName: text('display_name').notNull(),
    matchKey: text('match_key').notNull(),
    legalForm: text('legal_form', { enum: LEGAL_FORMS }).notNull(),
    place: text('place'),
    postcode: text('postcode'),
    county: text('county'),
    oib: text('oib'),
    status: text('status', { enum: ['active', 'merged', 'hidden'] })
      .notNull()
      .default('active'),
    mergedIntoId: integer('merged_into_id').references((): AnySQLiteColumn => client.id),
    ...lifecycle(),
  },
  (t) => [index('client_match_key').on(t.matchKey), index('client_postcode').on(t.postcode)],
);

export const clientAppearance = sqliteTable(
  'client_appearance',
  {
    id: id(),
    clientId: integer('client_id')
      .notNull()
      .references(() => client.id),
    ...centreYear(),
    rawName: text('raw_name').notNull(),
    postcode: text('postcode'),
    place: text('place'),
    address: text('address'),
    listPosition: integer('list_position'),
    listOrder: text('list_order', { enum: ['alphabetical', 'importance', 'unknown'] }).notNull(),
    originalClientId: integer('original_client_id')
      .notNull()
      .references(() => client.id),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [
    index('client_appearance_client').on(t.clientId),
    uniqueIndex('client_appearance_position').on(t.centreId, t.year, t.listPosition),
  ],
);

export const clientAlias = sqliteTable(
  'client_alias',
  {
    id: id(),
    clientId: integer('client_id')
      .notNull()
      .references(() => client.id),
    alias: text('alias').notNull(),
    normalisedAlias: text('normalised_alias').notNull(),
    origin: text('origin', { enum: ['import', 'merge'] }).notNull(),
    ...lifecycle(),
  },
  (t) => [uniqueIndex('client_alias_key').on(t.clientId, t.alias)],
);

/** Phase 2: filled when centres report volumes per client. */
export const clientYearMetric = sqliteTable(
  'client_year_metric',
  {
    id: id(),
    clientId: integer('client_id')
      .notNull()
      .references(() => client.id),
    ...centreYear(),
    jobs: integer('jobs'),
    contracts: integer('contracts'),
    grossOriginal: integer('gross_amount_original_cents'),
    currency: text('currency', { enum: CURRENCIES }),
    grossEur: integer('gross_amount_eur_cents'),
    ...provenance(),
    ...lifecycle(),
  },
  (t) => [uniqueIndex('client_year_metric_key').on(t.clientId, t.centreId, t.year)],
);

/** Phase 2: registry candidates. */
export const registryMatch = sqliteTable('registry_match', {
  id: id(),
  clientId: integer('client_id')
    .notNull()
    .references(() => client.id),
  registryId: text('registry_id').notNull(),
  oib: text('oib'),
  activityCode: text('activity_code'),
  confidence: real('confidence').notNull(),
  confirmedBy: text('confirmed_by').references(() => appUser.id),
  confirmedAt: text('confirmed_at'),
  ...lifecycle(),
});

export interface MergeSignals {
  similarity: number;
  samePostcode: boolean;
  samePlace: boolean;
  sameLegalForm: boolean;
  /** On lists of the same centre, but never in the same year. */
  sameCentreOtherYears: boolean;
}

export const mergeCandidate = sqliteTable(
  'merge_candidate',
  {
    id: id(),
    clientA: integer('client_a')
      .notNull()
      .references(() => client.id),
    clientB: integer('client_b')
      .notNull()
      .references(() => client.id),
    score: real('score').notNull(),
    signals: text('signals_json', { mode: 'json' }).$type<MergeSignals>().notNull(),
    status: text('status', { enum: ['open', 'merged', 'rejected', 'deferred'] })
      .notNull()
      .default('open'),
    ...lifecycle(),
  },
  (t) => [
    uniqueIndex('merge_candidate_pair').on(t.clientA, t.clientB),
    index('merge_candidate_queue').on(t.status, t.score),
    check('merge_candidate_ordered', sql`${t.clientA} < ${t.clientB}`),
  ],
);

export const notSamePair = sqliteTable(
  'not_same_pair',
  {
    clientA: integer('client_a')
      .notNull()
      .references(() => client.id),
    clientB: integer('client_b')
      .notNull()
      .references(() => client.id),
    actorId: text('actor_id').references(() => appUser.id),
    ...lifecycle(),
  },
  (t) => [
    primaryKey({ columns: [t.clientA, t.clientB] }),
    check('not_same_pair_ordered', sql`${t.clientA} < ${t.clientB}`),
  ],
);

export const mergeEvent = sqliteTable('merge_event', {
  id: id(),
  kind: text('kind', { enum: ['merge', 'unmerge'] }).notNull(),
  survivorId: integer('survivor_id')
    .notNull()
    .references(() => client.id),
  mergedIds: text('merged_ids_json', { mode: 'json' }).$type<number[]>().notNull(),
  movedAppearanceIds: text('moved_appearance_ids_json', { mode: 'json' })
    .$type<number[]>()
    .notNull(),
  actorId: text('actor_id').references(() => appUser.id),
  reason: text('reason'),
  ...lifecycle(),
});

/** Old public slugs, for 301 redirects. */
export const slugRedirect = sqliteTable(
  'slug_redirect',
  {
    entity: text('entity', { enum: ['client', 'centre'] }).notNull(),
    oldSlug: text('old_slug').notNull(),
    newSlug: text('new_slug').notNull(),
    ...lifecycle(),
  },
  (t) => [primaryKey({ columns: [t.entity, t.oldSlug] })],
);

// --- Community and admin (empty until M4–M6) --------------------------------------------------

export const appUser = sqliteTable('app_user', {
  id: text('id').primaryKey(),
  emailEncrypted: text('email_encrypted').notNull(),
  emailHash: text('email_hash').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role', { enum: ['user', 'moderator', 'editor', 'admin'] })
    .notNull()
    .default('user'),
  verificationLevel: integer('verification_level').notNull().default(0),
  trustedAt: text('trusted_at'),
  bannedAt: text('banned_at'),
  ...lifecycle(),
});

export const comment = sqliteTable(
  'comment',
  {
    id: id(),
    clientId: integer('client_id')
      .notNull()
      .references(() => client.id),
    userId: text('user_id')
      .notNull()
      .references(() => appUser.id),
    body: text('body').notNull(),
    status: text('status', { enum: ['pending', 'published', 'hidden', 'removed'] })
      .notNull()
      .default('pending'),
    moderationReason: text('moderation_reason'),
    ...lifecycle(),
  },
  (t) => [index('comment_client').on(t.clientId, t.status)],
);

export const rating = sqliteTable(
  'rating',
  {
    id: id(),
    clientId: integer('client_id')
      .notNull()
      .references(() => client.id),
    userId: text('user_id')
      .notNull()
      .references(() => appUser.id),
    paidOnTime: integer('paid_on_time').notNull(),
    matchedAgreement: integer('matched_agreement').notNull(),
    conditions: integer('conditions').notNull(),
    wouldReturn: integer('would_return').notNull(),
    ...lifecycle(),
  },
  (t) => [
    uniqueIndex('rating_one_per_user').on(t.clientId, t.userId),
    check(
      'rating_range',
      sql`${t.paidOnTime} between 1 and 5 and ${t.matchedAgreement} between 1 and 5 and ${t.conditions} between 1 and 5 and ${t.wouldReturn} between 1 and 5`,
    ),
  ],
);

export const clientReply = sqliteTable('client_reply', {
  id: id(),
  clientId: integer('client_id')
    .notNull()
    .references(() => client.id),
  authorName: text('author_name').notNull(),
  body: text('body').notNull(),
  verifiedBy: text('verified_by').references(() => appUser.id),
  status: text('status', { enum: ['pending', 'published', 'hidden', 'removed'] }).notNull(),
  ...lifecycle(),
});

export const commentReport = sqliteTable('comment_report', {
  id: id(),
  commentId: integer('comment_id')
    .notNull()
    .references(() => comment.id),
  reason: text('reason').notNull(),
  reporterId: text('reporter_id').references(() => appUser.id),
  status: text('status', { enum: ['open', 'upheld', 'dismissed'] }).notNull(),
  ...lifecycle(),
});

export const takedownRequest = sqliteTable('takedown_request', {
  id: id(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  requester: text('requester').notNull(),
  basis: text('basis').notNull(),
  status: text('status', { enum: ['open', 'accepted', 'rejected'] }).notNull(),
  decidedBy: text('decided_by').references(() => appUser.id),
  decidedAt: text('decided_at'),
  ...lifecycle(),
});

export const follow = sqliteTable('follow', {
  id: id(),
  email: text('email').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  confirmedAt: text('confirmed_at'),
  unsubscribedAt: text('unsubscribed_at'),
  ...lifecycle(),
});

export const foiRequest = sqliteTable('foi_request', {
  id: id(),
  recipient: text('recipient').notNull(),
  sentAt: text('sent_at'),
  subject: text('subject').notNull(),
  status: text('status').notNull(),
  responseDue: text('response_due'),
  ...lifecycle(),
});

export const foiDocument = sqliteTable('foi_document', {
  id: id(),
  foiRequestId: integer('foi_request_id')
    .notNull()
    .references(() => foiRequest.id),
  kind: text('kind', { enum: ['request', 'reply', 'appeal'] }).notNull(),
  storageKey: text('storage_key').notNull(),
  unlockedBatchId: integer('unlocked_batch_id').references(() => importBatch.id),
  ...lifecycle(),
});

export const scorecardRuleSet = sqliteTable('scorecard_rule_set', {
  id: id(),
  version: text('version').notNull().unique(),
  effectiveFrom: text('effective_from').notNull(),
  rules: text('rules_json', { mode: 'json' }).notNull(),
  ...lifecycle(),
});

export const scorecardResult = sqliteTable(
  'scorecard_result',
  {
    ...centreYear(),
    ruleSetId: integer('rule_set_id')
      .notNull()
      .references(() => scorecardRuleSet.id),
    score: real('score').notNull(),
    evidence: text('evidence_json', { mode: 'json' }).notNull(),
    ...lifecycle(),
  },
  (t) => [primaryKey({ columns: [t.centreId, t.year, t.ruleSetId] })],
);

export const contentPage = sqliteTable(
  'content_page',
  {
    slug: text('slug').notNull(),
    version: integer('version').notNull(),
    body: text('body').notNull(),
    editorId: text('editor_id').references(() => appUser.id),
    changedAt: text('changed_at').notNull(),
    changeReason: text('change_reason'),
    ...lifecycle(),
  },
  (t) => [primaryKey({ columns: [t.slug, t.version] })],
);

export const auditLog = sqliteTable('audit_log', {
  id: id(),
  actorId: text('actor_id').references(() => appUser.id),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull(),
  before: text('before_json', { mode: 'json' }),
  after: text('after_json', { mode: 'json' }),
  at: text('at').notNull().$defaultFn(now),
  ...lifecycle(),
});
