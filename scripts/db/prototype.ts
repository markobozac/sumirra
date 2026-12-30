/** Typed, read-only access to the prototype database (Croatian table names). */
import Database from 'better-sqlite3';

export const PROTOTYPE_FILE = 'data/prototype/sumirra.db';

type Num = number | null;
type Str = string | null;

export interface Prototype {
  centar: Array<{ id: string; naziv: string; puni_naziv: string }>;
  sazetak_cl5: Array<{
    centar: string;
    godina: number;
    broj_narucitelja: Num;
    broj_posredovanja: Num;
    naknada_12_izvorno: Num;
    naknada_05_izvorno: Num;
    valuta: string;
    naknada_12_eur: Num;
    naknada_05_eur: Num;
    kvaliteta: string;
    napomena: Str;
  }>;
  pokazatelj: Array<{ sifra: string; naziv: string; jedinica: string; skupina: string }>;
  vrijednost: Array<{
    centar: string;
    godina: number;
    pokazatelj: string;
    vrijednost_izvorna: number;
    valuta: Str;
    vrijednost_eur: Num;
    kvaliteta: string;
    napomena: Str;
  }>;
  ulaganje: Array<{
    centar: string;
    godina: number;
    djelatnost: string;
    vrsta: Str;
    iznos_izvorni: number;
    valuta: string;
    iznos_eur: number;
    kvaliteta: string;
    napomena: Str;
  }>;
  ulaganje_stavka: Array<{
    centar: string;
    godina: number;
    djelatnost: string;
    vrsta: Str;
    opis: string;
    iznos_izvorni: number;
    valuta: string;
    iznos_eur: number;
    kvaliteta: string;
  }>;
  aktivnost_05: Array<{
    centar: string;
    godina: number;
    rb: Str;
    naziv: string;
    odobreno_izvorno: Num;
    isplaceno_izvorno: Num;
    valuta: string;
    odobreno_eur: Num;
    vrsta: Str;
    nositelj: Str;
  }>;
  ostalo_cl14: Array<{
    centar: string;
    godina: number;
    pokazatelj: string;
    vrijednost_izvorna: Num;
    valuta: Str;
  }>;
  narucitelj: Array<{
    id: number;
    naziv: string;
    kljuc: string;
    pravni_oblik: string;
    mjesto: Str;
    ptt: Str;
    broj_pojavljivanja: number;
  }>;
  narucitelj_pojava: Array<{
    narucitelj_id: number;
    centar: string;
    godina: number;
    naziv_izvorni: string;
    ptt: Str;
    mjesto: Str;
    redni_broj: number;
    poredak_popisa: string;
    izvor: string;
    kvaliteta: string;
  }>;
}

/** Prototype table → table in the new schema. */
export const TABLES = {
  centar: 'centre',
  sazetak_cl5: 'centre_year_summary',
  pokazatelj: 'indicator',
  vrijednost: 'indicator_value',
  ulaganje: 'investment',
  ulaganje_stavka: 'investment_item',
  aktivnost_05: 'project_05',
  ostalo_cl14: 'other_art14',
  narucitelj: 'client',
  narucitelj_pojava: 'client_appearance',
} as const satisfies Record<keyof Prototype, string>;

export function readPrototype(file = PROTOTYPE_FILE): Prototype {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    return Object.fromEntries(
      Object.keys(TABLES).map((table) => [
        table,
        db.prepare(`select * from ${table} order by rowid`).all(),
      ]),
    ) as unknown as Prototype;
  } finally {
    db.close();
  }
}
