/** Read model for the data pages. Loads the database once per build. Never import from an island. */
import { openReadOnly } from '../db/client';
import * as s from '../db/schema';
import type { Quality } from '../db/schema';
import { HRK_PER_EUR, divRound } from './money';
import { slugify } from './names';
import type { SearchIndex } from './search';
import { normalise } from './search';

const db = openReadOnly();
const live = <T extends { deletedAt: string | null }>(rows: T[]): T[] =>
  rows.filter((row) => row.deletedAt === null);

function groupBy<T, K>(rows: readonly T[], key: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}
const listKey = (centreId: string, year: number) => `${centreId}:${year}`;
const unique = <T>(values: Iterable<T>): T[] => [...new Set(values)];

// --- Centres and documents --------------------------------------------------------------------

export const centres = live(db.select().from(s.centre).all());
export type Centre = (typeof centres)[number];
export const centreById = new Map(centres.map((c) => [c.id, c]));
export const centreName = (id: string): string => centreById.get(id)?.name ?? id;

export const DOCUMENT_TYPES = {
  art5: { slug: 'cl5', label: 'izvješće po čl. 5.' },
  art14: { slug: 'cl14', label: 'izvješće po čl. 14.' },
  questionnaire: { slug: 'upitnik', label: 'upitnik' },
  list: { slug: 'popis', label: 'popis naručitelja' },
  web_page: { slug: 'web', label: 'web-stranica' },
} as const;
const PARTS = { '': '', projects: '-projekti', investments: '-ulaganja' } as const;

export const documents = live(db.select().from(s.sourceDocument).all())
  .filter((d) => d.centreId !== null && d.year !== null)
  .map((d) => ({
    ...d,
    centreId: d.centreId as string,
    year: d.year as number,
    anchor: `${centreById.get(d.centreId as string)?.slug}-${d.year}-${DOCUMENT_TYPES[d.reportType].slug}${PARTS[d.part]}`,
  }));
export type SourceDocument = (typeof documents)[number];
const documentById = new Map(documents.map((d) => [d.id, d]));

export function documentOf(id: number): SourceDocument {
  const document = documentById.get(id);
  if (!document) throw new Error(`No source document ${id}`);
  return document;
}

/** One entry per file; a file can hold a report and a list. */
export const files = [...groupBy(documents, (d) => d.fileHash ?? `none-${d.id}`).values()];

// --- Yearly figures ---------------------------------------------------------------------------

export const summaries = live(db.select().from(s.centreYearSummary).all());
export type Summary = (typeof summaries)[number];
const summaryByKey = new Map(summaries.map((row) => [listKey(row.centreId, row.year), row]));
export const summaryOf = (centreId: string, year: number) =>
  summaryByKey.get(listKey(centreId, year));
export const years = unique(summaries.map((row) => row.year)).sort();
export const lastYear = Math.max(...years);

/** The flag on a summary row is about the fee basis, so counts do not carry it. */
export const feeQuality = (row: Summary): Quality => row.quality;

export const feePerContract = (row: Summary): number | null =>
  row.fee12Eur === null || !row.contractsCount ? null : divRound(row.fee12Eur, row.contractsCount);

export type SummaryField = 'clientsCount' | 'contractsCount' | 'fee12Eur' | 'fee05Eur';
/** Sum over the centres that report the figure. Missing values are left out, never counted as 0. */
export function yearTotal(year: number, field: SummaryField) {
  const rows = summaries.filter((row) => row.year === year && row[field] !== null);
  return {
    value: rows.reduce((sum, row) => sum + (row[field] ?? 0), 0),
    centres: rows.length,
    flagged: field.startsWith('fee') && rows.some((row) => row.quality !== 'direct'),
  };
}

export const change = (now: number | null | undefined, before: number | null | undefined) =>
  now === null || now === undefined || !before ? null : now / before - 1;

export const indicators = live(db.select().from(s.indicator).all());
const indicatorValues = live(db.select().from(s.indicatorValue).all());
export type IndicatorValue = (typeof indicatorValues)[number];
const valueByKey = new Map(
  indicatorValues.map((v) => [`${listKey(v.centreId, v.year)}:${v.indicatorCode}`, v]),
);
export const valueOf = (centreId: string, year: number, code: string) =>
  valueByKey.get(`${listKey(centreId, year)}:${code}`);
export const indicatorYears = (centreId: string): number[] =>
  unique(indicatorValues.filter((v) => v.centreId === centreId).map((v) => v.year)).sort();
/** A count, hours, or EUR cents. */
export const amountOf = (value: IndicatorValue): number => value.amountEur ?? value.value ?? 0;

/** Net paid out divided by students paid, in cents. */
export function netPerStudent(centreId: string, year: number): number | null {
  const net = valueOf(centreId, year, '4.2')?.amountEur;
  const students = valueOf(centreId, year, '3.5')?.value;
  return net && students ? divRound(net, students) : null;
}

export const investments = live(db.select().from(s.investment).all());
export const investmentItems = live(db.select().from(s.investmentItem).all());
export const projects = live(db.select().from(s.project05).all());
export const otherFacts = live(db.select().from(s.otherArt14).all());

// --- Checks -----------------------------------------------------------------------------------

const checks = live(db.select().from(s.importCheck).all()).filter((c) => c.status !== 'pass');
const indicatorName = new Map(indicators.map((i) => [i.code, i.nameHr]));
const YEARLY_METRICS: Record<string, string> = {
  fee_12: 'naknada od 12 %',
  fee_05: 'naknada od 0,5 %',
  hourly_rate: 'prosječna satnica',
  contracts: 'broj posredovanja',
};
const signedPercent = (text: string) => {
  const match = /(-?\d+(?:\.\d+)?) %/.exec(text)?.[1];
  if (match === undefined) throw new Error(`No percentage in check: ${text}`);
  const value = match.replace('.', ',').replace('-', '−');
  return `${value.startsWith('−') ? '' : '+'}${value} %`;
};

/** A figure in a source that failed or nearly failed a check, in words. */
export const issues = checks
  .filter((c) => !c.key.startsWith('wage_rule'))
  .map((c) => {
    const [kind = '', centreId = '', a = '', b = ''] = c.key.split(':');
    const yearFirst = kind !== 'year_over_year';
    const year = Number(yearFirst ? a : b);
    const code = yearFirst ? b : a;
    const percent = signedPercent(c.detail);
    const text = {
      sum_of_parts: `${indicatorName.get(code) ?? code}: zbroj dijelova odstupa od navedenog ukupnog iznosa za ${percent}.`,
      year_over_year: `Nagla promjena: ${YEARLY_METRICS[code] ?? code}, ${percent} u odnosu na ${year - 1}.`,
      count_agreement: `Broj redaka u popisu odstupa od broja naručitelja u izvješću za ${percent}.`,
    }[kind];
    if (!text) throw new Error(`Unknown check: ${c.key}`);
    return { centreId, year, code, kind, text, note: c.acknowledgedReason };
  })
  .concat(
    indicatorValues
      .filter((v) => v.flagNote !== null && v.quality !== 'ocr')
      .map((v) => ({
        centreId: v.centreId,
        year: v.year,
        code: v.indicatorCode,
        kind: 'flag',
        text: `${indicatorName.get(v.indicatorCode)}: ${v.flagNote}.`,
        note: null,
      })),
  );
export type Issue = (typeof issues)[number];
export const issuesOf = (centreId: string, year: number, code?: string): Issue[] =>
  issues.filter(
    (i) => i.centreId === centreId && i.year === year && (code === undefined || i.code === code),
  );

// --- Clients ----------------------------------------------------------------------------------

const appearances = live(db.select().from(s.clientAppearance).all());
export type Appearance = (typeof appearances)[number];
const appearancesByClient = groupBy(appearances, (a) => a.clientId);

/** One published client list: a centre and a year. */
export const lists = [...groupBy(appearances, (a) => listKey(a.centreId, a.year)).values()]
  .map((rows) => {
    const [first] = rows as [Appearance, ...Appearance[]];
    return {
      centreId: first.centreId,
      year: first.year,
      order: first.listOrder,
      quality: first.quality,
      rows: rows.length,
      clients: new Set(rows.map((r) => r.clientId)).size,
      document: documentOf(first.sourceDocumentId),
    };
  })
  .sort((a, b) => a.centreId.localeCompare(b.centreId) || a.year - b.year);
export type ClientList = (typeof lists)[number];
const listByKey = new Map(lists.map((l, bit) => [listKey(l.centreId, l.year), { ...l, bit }]));
export const listOf = (centreId: string, year: number) => listByKey.get(listKey(centreId, year));
export const listYears = unique(lists.map((l) => l.year)).sort();
if (lists.length > 31) throw new Error('The search index holds at most 31 lists in one integer');

const aliases = groupBy(live(db.select().from(s.clientAlias).all()), (a) => a.clientId);

export const clients = live(db.select().from(s.client).all())
  .filter((c) => c.status === 'active')
  .map((c) => {
    const rows = (appearancesByClient.get(c.id) ?? []).sort(
      (a, b) =>
        a.year - b.year ||
        a.centreId.localeCompare(b.centreId) ||
        (a.listPosition ?? 0) - (b.listPosition ?? 0),
    );
    const ranks = rows.flatMap((r) =>
      r.listOrder === 'importance' && r.listPosition !== null ? [r.listPosition] : [],
    );
    const seen = new Set([normalise(c.displayName)]);
    const otherNames = [
      ...(aliases.get(c.id) ?? []).map((a) => a.alias),
      ...rows.map((r) => r.rawName),
    ].filter((name) => {
      const key = normalise(name);
      return !seen.has(key) && seen.add(key);
    });
    return {
      id: c.id,
      slug: c.slug,
      name: c.displayName,
      legalForm: c.legalForm,
      place: c.place,
      postcode: c.postcode,
      otherNames,
      rows,
      centres: unique(rows.map((r) => r.centreId)),
      years: unique(rows.map((r) => r.year)).sort(),
      lists: unique(rows.map((r) => listKey(r.centreId, r.year))),
      bestRank: ranks.length ? Math.min(...ranks) : null,
    };
  });
export type Client = (typeof clients)[number];

const last = Number.MAX_SAFE_INTEGER;
/** By presence: centres, then years, then lists, then the best place on a list by importance. */
export const byPresence = (a: Client, b: Client) =>
  b.centres.length - a.centres.length ||
  b.years.length - a.years.length ||
  b.lists.length - a.lists.length ||
  (a.bestRank ?? last) - (b.bestRank ?? last) ||
  a.name.localeCompare(b.name, 'hr');

export const topClients = (limit: number): Client[] =>
  [...clients].sort(byPresence).slice(0, limit);

/** Most widespread clients of one centre: years on its lists, then the best place by importance. */
export function topClientsOf(centreId: string, limit: number) {
  return clients
    .filter((c) => c.centres.includes(centreId))
    .map((client) => {
      const rows = client.rows.filter((r) => r.centreId === centreId);
      const ranks = rows.flatMap((r) =>
        r.listOrder === 'importance' && r.listPosition !== null ? [r.listPosition] : [],
      );
      return {
        client,
        years: unique(rows.map((r) => r.year)),
        bestRank: ranks.length ? Math.min(...ranks) : null,
      };
    })
    .sort(
      (a, b) =>
        b.years.length - a.years.length ||
        (a.bestRank ?? last) - (b.bestRank ?? last) ||
        byPresence(a.client, b.client),
    )
    .slice(0, limit);
}

export function searchIndex(): SearchIndex {
  const places = unique(clients.map((c) => c.place).filter((p) => p !== null)).sort();
  const placeAt = new Map(places.map((p, i) => [p, i]));
  return {
    centres: Object.fromEntries(centres.map((c) => [c.id, c.name])),
    lists: lists.map((l) => [l.centreId, l.year, l.quality === 'ocr' ? 1 : 0]),
    places,
    forms: [...s.LEGAL_FORMS],
    rows: clients.map((c) => {
      const row: SearchIndex['rows'][number] = [
        c.name,
        slugify(c.name) === c.slug ? 0 : c.slug,
        c.place === null ? -1 : (placeAt.get(c.place) ?? -1),
        s.LEGAL_FORMS.indexOf(c.legalForm),
        c.lists.reduce((bits, key) => bits | (1 << (listByKey.get(key)?.bit ?? 0)), 0),
      ];
      if (c.otherNames.length) row.push(c.otherNames.join(' | '));
      return row;
    }),
  };
}

export { HRK_PER_EUR };
