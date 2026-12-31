import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import * as s from '../../src/db/schema';
import calcParams from '../../src/data/calc-params.json';
import wages from '../../src/data/min-hourly-wage.json';
import { fold, slugify } from '../../src/lib/names';
import { toCents } from '../../src/lib/money';
import * as map from './map';
import type { Prototype } from './prototype';
import { listPage, pageOf, sourceRegistry } from './sources';

export type Db = BetterSQLite3Database<typeof s>;

/** SQLite allows 32,766 bound values per statement. */
function insertAll<T extends SQLiteTable>(db: Db, table: T, rows: Array<T['$inferInsert']>) {
  const size = 500;
  for (let i = 0; i < rows.length; i += size) {
    db.insert(table)
      .values(rows.slice(i, i + size) as never)
      .run();
  }
}

export function importPrototype(db: Db, p: Prototype, batchId: number) {
  const sources = sourceRegistry();
  const provenance = (
    sourceDocumentId: number,
    page: number | null,
    quality: s.Quality,
    method?: s.Method,
  ) => ({
    sourceDocumentId,
    page,
    quality,
    method: method ?? map.methodFor(quality),
    importBatchId: batchId,
  });
  const scanned = (quality: s.Quality) => (quality === 'ocr' ? ('scan' as const) : undefined);

  const centres = p.centar.map((r) => ({
    id: r.id,
    name: r.naziv,
    fullName: r.puni_naziv,
    slug: slugify(r.naziv),
  }));

  const summaries = p.sazetak_cl5.map((r, i) => {
    const currency = map.currency(r.valuta);
    const fee12 = map.optionalMoney(r.naknada_12_izvorno, currency);
    const fee05 = map.optionalMoney(r.naknada_05_izvorno, currency);
    return {
      centreId: r.centar,
      year: r.godina,
      clientsCount: r.broj_narucitelja,
      contractsCount: r.broj_posredovanja,
      currency,
      fee12Original: fee12.original,
      fee12Eur: fee12.eur,
      fee05Original: fee05.original,
      fee05Eur: fee05.eur,
      note: map.blank(r.napomena),
      ...provenance(
        sources.get(r.centar, r.godina, 'art5'),
        pageOf('sazetak_cl5', i),
        map.quality(r.kvaliteta),
      ),
    };
  });

  const indicators = p.pokazatelj.map((r) => ({
    code: r.sifra,
    nameHr: r.naziv,
    unit: map.unit(r.jedinica),
    group: r.skupina,
  }));
  const unitOf = new Map(indicators.map((r) => [r.code, r.unit]));

  const values = p.vrijednost.map((r, i) => {
    const isMoney = unitOf.get(r.pokazatelj)?.startsWith('money') ?? false;
    if (isMoney !== Boolean(r.valuta)) {
      throw new Error(`Unit and currency disagree: ${r.centar} ${r.godina} ${r.pokazatelj}`);
    }
    const currency = r.valuta ? map.currency(r.valuta) : null;
    const amount = currency ? map.money(r.vrijednost_izvorna, currency) : null;
    const quality = map.quality(r.kvaliteta);
    return {
      centreId: r.centar,
      year: r.godina,
      indicatorCode: r.pokazatelj,
      value: amount ? null : r.vrijednost_izvorna,
      amountOriginal: amount?.original ?? null,
      currency,
      amountEur: amount?.eur ?? null,
      flagNote: map.blank(r.napomena),
      ...provenance(
        sources.get(r.centar, r.godina, 'questionnaire', { format: scanned(quality) }),
        pageOf('vrijednost', i),
        quality,
      ),
    };
  });

  const investmentKey = (r: {
    centar: string;
    godina: number;
    djelatnost: string;
    vrsta: string | null;
  }) => [r.centar, r.godina, r.djelatnost, r.vrsta ?? ''].join('|');
  // Zagreb reports investments in its questionnaire (items 5.1–5.5), the others under Art. 14.
  const investmentSource = (centre: string, year: number, quality: s.Quality) =>
    sources.get(centre, year, centre === 'ZG' ? 'questionnaire' : 'art14', {
      part: 'investments',
      format: scanned(quality),
    });
  const investmentIds = new Map<string, number>();
  const investments = p.ulaganje.map((r, i) => {
    const currency = map.currency(r.valuta);
    const amount = map.money(r.iznos_izvorni, currency);
    const quality = map.quality(r.kvaliteta);
    investmentIds.set(investmentKey(r), i + 1);
    return {
      id: i + 1,
      centreId: r.centar,
      year: r.godina,
      activity: r.djelatnost,
      type: map.blank(r.vrsta),
      amountOriginal: amount.original,
      currency,
      amountEur: amount.eur,
      note: map.blank(r.napomena),
      ...provenance(investmentSource(r.centar, r.godina, quality), pageOf('ulaganje', i), quality),
    };
  });

  const items = p.ulaganje_stavka.map((r, i) => {
    const investmentId = investmentIds.get(investmentKey(r));
    if (!investmentId) throw new Error(`Item without investment: ${investmentKey(r)}`);
    const currency = map.currency(r.valuta);
    const amount = map.money(r.iznos_izvorni, currency);
    const quality = map.quality(r.kvaliteta);
    return {
      investmentId,
      centreId: r.centar,
      year: r.godina,
      description: map.blank(r.opis),
      amountOriginal: amount.original,
      currency,
      amountEur: amount.eur,
      ...provenance(
        investmentSource(r.centar, r.godina, quality),
        pageOf('ulaganje_stavka', i),
        quality,
      ),
    };
  });

  // The next two prototype tables have no quality column. "Parsed by script, not individually
  // checked" is the weakest claim that fits, so it is the one we store.
  const unchecked = 'machine_extracted' as const;
  const projects = p.aktivnost_05.map((r, i) => {
    const currency = map.currency(r.valuta);
    const approved = map.optionalMoney(r.odobreno_izvorno, currency);
    const paid = map.optionalMoney(r.isplaceno_izvorno, currency);
    return {
      centreId: r.centar,
      year: r.godina,
      seq: map.blank(r.rb),
      title: r.naziv,
      holder: map.blank(r.nositelj),
      type: map.blank(r.vrsta),
      currency,
      approvedOriginal: approved.original,
      approvedEur: approved.eur,
      paidOriginal: paid.original,
      paidEur: paid.eur,
      ...provenance(
        sources.get(r.centar, r.godina, 'art14', { part: 'projects' }),
        pageOf('aktivnost_05', i),
        unchecked,
        'not_recorded',
      ),
    };
  });

  const others = p.ostalo_cl14.map((r, i) => {
    const code = r.valuta ? map.currency(r.valuta) : null;
    const amount =
      code && r.vrijednost_izvorna !== null ? map.money(r.vrijednost_izvorna, code) : null;
    return {
      centreId: r.centar,
      year: r.godina,
      label: r.pokazatelj,
      amountOriginal: amount?.original ?? null,
      currency: amount ? code : null,
      amountEur: amount?.eur ?? null,
      ...provenance(
        sources.get(r.centar, r.godina, 'art14', { part: 'projects' }),
        pageOf('ostalo_cl14', i),
        unchecked,
        'not_recorded',
      ),
    };
  });

  const usedSlugs = new Set<string>();
  const clients = p.narucitelj.map((r) => {
    // The id suffix keeps slugs unique and stable when names collide.
    const base = slugify(r.naziv);
    const slug = base && !usedSlugs.has(base) ? base : `${base || 'narucitelj'}-${r.id}`;
    if (usedSlugs.has(slug)) throw new Error(`Duplicate slug: ${slug}`);
    usedSlugs.add(slug);
    return {
      id: r.id,
      slug,
      displayName: r.naziv,
      matchKey: r.kljuc,
      legalForm: map.legalForm(r.pravni_oblik),
      place: map.blank(r.mjesto),
      postcode: map.blank(r.ptt),
    };
  });

  const appearances = p.narucitelj_pojava.map((r) => {
    const quality = map.quality(r.kvaliteta);
    return {
      clientId: r.narucitelj_id,
      originalClientId: r.narucitelj_id,
      centreId: r.centar,
      year: r.godina,
      rawName: r.naziv_izvorni,
      postcode: map.blank(r.ptt),
      place: map.blank(r.mjesto),
      listPosition: r.redni_broj,
      listOrder: map.listOrder(r.poredak_popisa, r.centar),
      ...provenance(
        sources.get(r.centar, r.godina, 'list', { format: map.listFormat(r.izvor) }),
        listPage(r.centar, r.godina, r.redni_broj),
        quality,
        map.listMethod(r.izvor),
      ),
    };
  });

  const displayNames = new Map(clients.map((c) => [c.id, c.displayName]));
  const aliasNames = new Map<number, Set<string>>();
  for (const row of appearances) {
    if (row.rawName === displayNames.get(row.clientId)) continue;
    const names = aliasNames.get(row.clientId) ?? new Set();
    aliasNames.set(row.clientId, names.add(row.rawName));
  }
  const aliases = [...aliasNames].flatMap(([clientId, names]) =>
    [...names].map((alias) => ({
      clientId,
      alias,
      normalisedAlias: fold(alias).replace(/\s+/g, ' ').trim(),
      origin: 'import' as const,
    })),
  );

  insertAll(db, s.centre, centres);
  insertAll(db, s.sourceDocument, [...sources.rows.values()]);
  insertAll(db, s.centreYearSummary, summaries);
  insertAll(db, s.indicator, indicators);
  insertAll(db, s.indicatorValue, values);
  insertAll(db, s.investment, investments);
  insertAll(db, s.investmentItem, items);
  insertAll(db, s.project05, projects);
  insertAll(db, s.otherArt14, others);
  insertAll(db, s.client, clients);
  insertAll(db, s.clientAppearance, appearances);
  insertAll(db, s.clientAlias, aliases);

  for (const row of clients) {
    const names = [...(aliasNames.get(row.id) ?? [])].map(fold).join(' | ');
    db.run(
      sql`insert into client_search (rowid, name, aliases, place) values (${row.id}, ${fold(row.displayName)}, ${names}, ${fold(row.place ?? '')})`,
    );
  }
}

/** Fill `min_hourly_wage` and `calc_parameter_set` from the M1 JSON files. */
export function importParameters(db: Db, batchId: number) {
  const source = db
    .insert(s.sourceDocument)
    .values({ reportType: 'web_page', publisherUrl: wages.source, format: 'html' })
    .returning({ id: s.sourceDocument.id })
    .get();

  const wageSourceId = (url: string) =>
    db
      .insert(s.sourceDocument)
      .values({ reportType: 'web_page', publisherUrl: url, format: 'html' })
      .returning({ id: s.sourceDocument.id })
      .get().id;

  insertAll(
    db,
    s.minHourlyWage,
    wages.years.map((r) => {
      const inHrk = r.monthly_hrk !== undefined && r.hourly_hrk !== undefined;
      return {
        year: r.year,
        currency: inHrk ? ('HRK' as const) : ('EUR' as const),
        monthlyOriginal: toCents(r.monthly_hrk ?? r.monthly_eur),
        monthlyEur: toCents(r.monthly_eur),
        hourlyOriginal: toCents(r.hourly_hrk ?? r.hourly_eur),
        hourlyEur: toCents(r.hourly_eur),
        effectiveFrom: `${r.year}-01-01`,
        flag: r.flag ?? null,
        quality: 'manual' as const,
        method: 'manual' as const,
        sourceDocumentId: r.source ? wageSourceId(r.source) : source.id,
        importBatchId: batchId,
      };
    }),
  );

  insertAll(
    db,
    s.calcParameterSet,
    Object.entries(calcParams.years).map(([year, params]) => ({
      effectiveFrom: `${year}-01-01`,
      effectiveTo: `${year}-12-31`,
      rates: { client_rates: calcParams.client_rates, ...params },
      label: calcParams.label,
      legalSource: calcParams.source,
      importBatchId: batchId,
    })),
  );
}
