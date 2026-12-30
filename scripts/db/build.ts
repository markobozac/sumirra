/**
 * npm run db:build — build data/sumirra.sqlite from scratch.
 *
 * The file is written under a temporary name and moved into place only when the import finishes
 * and its numbers match the prototype. Failed validation checks leave the batch `blocked` and the
 * exit code 1. An editor signs off known problems in data/acknowledgements.json:
 *   [{ "key": "sum_of_parts:…", "by": "name", "reason": "…" }]
 */
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, rmSync } from 'node:fs';
import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as s from '../../src/db/schema';
import { DB_FILE } from '../../src/db/client';
import { findCandidates } from './candidates';
import { compareWithPrototype } from './compare';
import { importParameters, importPrototype, type Db } from './import';
import { PROTOTYPE_FILE, readPrototype, TABLES } from './prototype';
import { ORIGINALS_FOLDER, verifyOriginals } from './sources';
import { runChecks, type CheckInput, type CheckResult } from './validate';

const TOOL_VERSION = '2';
const ACKNOWLEDGEMENTS = 'data/acknowledgements.json';
const PARAMETER_FILES = ['src/data/min-hourly-wage.json', 'src/data/calc-params.json'];
const SOURCE_FILES = ['data/source-documents.json', 'data/source-pages.json'];

interface Acknowledgement {
  key: string;
  by: string;
  reason: string;
}

const hash = (...files: string[]) => {
  const digest = createHash('sha256');
  for (const file of files) digest.update(readFileSync(file));
  return digest.digest('hex');
};

function startBatch(db: Db, inputName: string, inputHash: string) {
  return db
    .insert(s.importBatch)
    .values({
      startedAt: new Date().toISOString(),
      toolVersion: TOOL_VERSION,
      inputName,
      inputHash,
      status: 'staged',
      rowCounts: {},
    })
    .returning({ id: s.importBatch.id })
    .get().id;
}

function readCheckInput(db: Db, sqlite: Database.Database): CheckInput {
  const all = <T>(query: string) => sqlite.prepare(query).all() as T[];
  const rates = db.select().from(s.calcParameterSet).all().at(-1)?.rates.client_rates;
  if (!rates) throw new Error('No calculator parameters');
  const sum = rates.pension + rates.health + rates.centre_fee + rates.assembly_fee;
  const withCurrency = [
    'centre_year_summary',
    'indicator_value',
    'investment',
    'investment_item',
    'project_05',
    'other_art14',
  ];
  return {
    summaries: db.select().from(s.centreYearSummary).all(),
    indicators: all(
      `select centre_id centreId, year, indicator_code code, coalesce(amount_eur_cents, value) value from indicator_value`,
    ),
    listRows: all(
      `select centre_id centreId, year, count(*) rows from client_appearance group by 1, 2`,
    ),
    currencies: all(
      withCurrency
        .map(
          (t) =>
            `select '${t}' "table", centre_id centreId, year, currency from ${t} where currency is not null`,
        )
        .join(' union all '),
    ),
    wages: db.select().from(s.minHourlyWage).all(),
    multiplier: Math.round((1 + sum) * 10_000) / 10_000,
  };
}

function storeCandidates(db: Db, sqlite: Database.Database): number {
  const lists = new Map<number, Set<string>>();
  const appearances = sqlite
    .prepare(`select client_id, centre_id || ':' || year from client_appearance`)
    .raw()
    .all() as Array<[number, string]>;
  for (const [client, list] of appearances) {
    lists.set(client, (lists.get(client) ?? new Set()).add(list));
  }
  const candidates = findCandidates(
    db
      .select()
      .from(s.client)
      .all()
      .map((c) => ({ ...c, lists: lists.get(c.id) ?? new Set<string>() })),
  );
  for (let i = 0; i < candidates.length; i += 500) {
    db.insert(s.mergeCandidate)
      .values(candidates.slice(i, i + 500))
      .run();
  }
  return candidates.length;
}

/** Store the results and return the ones that still need an editor. */
function storeChecks(db: Db, batchId: number, checks: CheckResult[]): CheckResult[] {
  const signed = new Map(
    (JSON.parse(readFileSync(ACKNOWLEDGEMENTS, 'utf8')) as Acknowledgement[]).map((a) => [
      a.key,
      a,
    ]),
  );
  db.insert(s.importCheck)
    .values(
      checks.map((c) => ({
        importBatchId: batchId,
        ...c,
        acknowledgedBy: signed.get(c.key)?.by,
        acknowledgedReason: signed.get(c.key)?.reason,
      })),
    )
    .run();
  return checks.filter((c) => c.status !== 'pass' && !signed.has(c.key));
}

const temporary = `${DB_FILE}.tmp`;
rmSync(temporary, { force: true });
const sqlite = new Database(temporary);
sqlite.pragma('foreign_keys = ON');
const db = drizzle(sqlite, { schema: s });
migrate(db, { migrationsFolder: 'drizzle' });

const prototype = readPrototype();
const open = db.transaction(() => {
  const main = startBatch(
    db,
    [PROTOTYPE_FILE, ...SOURCE_FILES].join(', '),
    hash(PROTOTYPE_FILE, ...SOURCE_FILES),
  );
  importPrototype(db, prototype, main);
  const parameters = startBatch(db, PARAMETER_FILES.join(', '), hash(...PARAMETER_FILES));
  importParameters(db, parameters);
  console.log(`merge candidates: ${storeCandidates(db, sqlite)}`);

  const unresolved = storeChecks(db, main, runChecks(readCheckInput(db, sqlite)));
  const rowCounts = Object.fromEntries(
    Object.values(TABLES).map((t) => [
      t,
      sqlite.prepare(`select count(*) from ${t}`).pluck().get() as number,
    ]),
  );
  const status = unresolved.some((c) => c.status === 'fail') ? 'blocked' : 'staged';
  db.update(s.importBatch).set({ rowCounts, status }).where(eq(s.importBatch.id, main)).run();
  return unresolved;
});

const originals = verifyOriginals();
const problems = [...compareWithPrototype(sqlite, prototype), ...(originals ?? [])];
const foreignKeys = sqlite.pragma('foreign_key_check') as unknown[];
if (foreignKeys.length) problems.push(`${foreignKeys.length} broken foreign keys`);
sqlite.exec('analyze; vacuum;');
sqlite.close();

if (problems.length) {
  console.error(`Does not match the inputs, ${DB_FILE} left as it was:`);
  for (const problem of problems) console.error(`  ${problem}`);
  rmSync(temporary);
  process.exit(1);
}
renameSync(temporary, DB_FILE);
console.log(`${DB_FILE} built; every row matches the prototype and the counts in PRD section 20.`);

console.log(
  originals
    ? 'original reports: every registered file matches its hash.'
    : `original reports: folder "${ORIGINALS_FOLDER}" not found, hashes not checked.`,
);

for (const status of ['fail', 'warn'] as const) {
  const rows = open.filter((c) => c.status === status);
  if (rows.length) console.log(`\n${status.toUpperCase()} (${rows.length}), needs an editor:`);
  for (const row of rows) console.log(`  ${row.key}: ${row.detail}`);
}
if (open.some((c) => c.status === 'fail')) {
  console.error('\nThe batch is blocked until every FAIL is resolved or acknowledged.');
  process.exit(1);
}
