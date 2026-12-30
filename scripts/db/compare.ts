/**
 * Compare the built database with the prototype and with the numbers in PRD section 20.
 * Reads the new tables with plain SQL, so it does not share code with the import.
 */
import type Database from 'better-sqlite3';
import { TABLES, type Prototype } from './prototype';

/** PRD section 20. */
const PRD_ROWS: Record<keyof Prototype, number> = {
  centar: 6,
  sazetak_cl5: 36,
  pokazatelj: 69,
  vrijednost: 322,
  ulaganje: 200,
  ulaganje_stavka: 590,
  aktivnost_05: 417,
  ostalo_cl14: 22,
  narucitelj: 33_105,
  narucitelj_pojava: 76_117,
};
const PRD_LIST_ROWS = { RI: 28_145, PU: 10_637, VZ: 19_495, OS: 13_653, ST: 4_187 };

type Row = Record<string, unknown>;

export function compareWithPrototype(db: Database.Database, p: Prototype): string[] {
  const problems: string[] = [];
  const expect = (what: string, actual: unknown, wanted: unknown) => {
    if (actual !== wanted) problems.push(`${what}: ${String(actual)}, expected ${String(wanted)}`);
  };
  const scalar = (query: string) => db.prepare(query).pluck().get() as number;

  for (const [old, table] of Object.entries(TABLES) as Array<[keyof Prototype, string]>) {
    const count = scalar(`select count(*) from ${table}`);
    expect(`${table} rows vs prototype`, count, p[old].length);
    expect(`${table} rows vs PRD`, count, PRD_ROWS[old]);
  }
  for (const [centre, rows] of Object.entries(PRD_LIST_ROWS)) {
    expect(
      `list rows ${centre}`,
      scalar(`select count(*) from client_appearance where centre_id = '${centre}'`),
      rows,
    );
  }
  expect('list rows ZG', scalar(`select count(*) from client_appearance where centre_id='ZG'`), 0);
  expect('OCR rows', scalar(`select count(*) from client_appearance where quality='ocr'`), 12_367);
  for (const [quality, rows] of [
    ['unclear_basis', 3],
    ['assumed_basis', 9],
  ] as const) {
    expect(
      `summary rows ${quality}`,
      scalar(`select count(*) from centre_year_summary where quality='${quality}'`),
      rows,
    );
  }
  expect(
    'clients in more than one centre (PRD 12)',
    scalar('select count(*) from mv_client_presence where centres > 1'),
    3_590,
  );

  /** Row by row, in insertion order. Amounts must match to the cent, EUR within half a cent. */
  const rowByRow = (table: string, old: Row[], pairs: Record<string, string>, order = 'id') => {
    const rows = db.prepare(`select * from ${table} order by ${order}`).all() as Row[];
    let shown = 0;
    old.forEach((before, i) => {
      for (const [from, to] of Object.entries(pairs)) {
        const was = before[from] === '' ? null : before[from];
        const is = rows[i]?.[to] ?? null;
        const same =
          to.endsWith('_cents') && was !== null
            ? is !== null &&
              Math.abs(Number(is) / 100 - Number(was)) <= (to.includes('_eur_') ? 0.00501 : 1e-6)
            : is === was;
        if (!same && shown++ < 5) {
          problems.push(`${table} row ${i + 1} ${to}: ${String(is)}, prototype ${String(was)}`);
        }
      }
    });
    if (shown > 5) problems.push(`${table}: ${shown} differences in total`);
  };
  const place = { centar: 'centre_id', godina: 'year' };
  const amount = { iznos_izvorni: 'amount_original_cents', iznos_eur: 'amount_eur_cents' };
  rowByRow('centre_year_summary', p.sazetak_cl5, {
    ...place,
    broj_narucitelja: 'clients_count',
    broj_posredovanja: 'contracts_count',
    naknada_12_izvorno: 'fee_12_original_cents',
    naknada_12_eur: 'fee_12_eur_cents',
    naknada_05_izvorno: 'fee_05_original_cents',
    naknada_05_eur: 'fee_05_eur_cents',
    valuta: 'currency',
    napomena: 'note',
  });
  const isMoney = (r: Prototype['vrijednost'][number]) => Boolean(r.valuta);
  rowByRow(
    '(select * from indicator_value where currency is not null)',
    p.vrijednost.filter(isMoney),
    {
      ...place,
      pokazatelj: 'indicator_code',
      vrijednost_izvorna: 'amount_original_cents',
      vrijednost_eur: 'amount_eur_cents',
      valuta: 'currency',
      napomena: 'flag_note',
    },
  );
  rowByRow(
    '(select * from indicator_value where currency is null)',
    p.vrijednost.filter((r) => !isMoney(r)),
    { ...place, pokazatelj: 'indicator_code', vrijednost_izvorna: 'value', napomena: 'flag_note' },
  );
  rowByRow('investment', p.ulaganje, {
    ...place,
    ...amount,
    djelatnost: 'activity',
    vrsta: 'type',
    valuta: 'currency',
    napomena: 'note',
  });
  rowByRow('investment_item', p.ulaganje_stavka, { ...place, ...amount, opis: 'description' });
  rowByRow('project_05', p.aktivnost_05, {
    ...place,
    rb: 'seq',
    naziv: 'title',
    nositelj: 'holder',
    vrsta: 'type',
    odobreno_izvorno: 'approved_original_cents',
    odobreno_eur: 'approved_eur_cents',
    isplaceno_izvorno: 'paid_original_cents',
  });
  rowByRow('other_art14', p.ostalo_cl14, {
    ...place,
    pokazatelj: 'label',
    vrijednost_izvorna: 'amount_original_cents',
  });
  rowByRow('client', p.narucitelj, {
    id: 'id',
    naziv: 'display_name',
    kljuc: 'match_key',
    mjesto: 'place',
    ptt: 'postcode',
  });
  rowByRow('client_appearance', p.narucitelj_pojava, {
    ...place,
    narucitelj_id: 'client_id',
    naziv_izvorni: 'raw_name',
    ptt: 'postcode',
    mjesto: 'place',
    redni_broj: 'list_position',
  });
  return problems;
}
