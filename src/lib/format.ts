/** Croatian labels and number formats for the data pages. */
import type { LegalForm, Quality } from '../db/schema';

const number = new Intl.NumberFormat('hr-HR', { maximumFractionDigits: 2 });
export const formatNumber = (value: number): string => number.format(value);

const plural = new Intl.PluralRules('hr-HR');
/** counted(2, ['popis', 'popisa', 'popisa']) → "2 popisa". Forms: 1, 2–4, 5 and more. */
export function counted(n: number, [one, few, many]: readonly [string, string, string]): string {
  const rule = plural.select(n);
  return `${formatNumber(n)} ${rule === 'one' ? one : rule === 'few' ? few : many}`;
}

/** [2019, 2020, 2021, 2023] → "2019.–2021., 2023." */
export function formatYears(years: readonly number[]): string {
  const runs: Array<[number, number]> = [];
  for (const year of [...new Set(years)].sort((a, b) => a - b)) {
    const run = runs.at(-1);
    if (run && run[1] === year - 1) run[1] = year;
    else runs.push([year, year]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}.` : `${a}.–${b}.`)).join(', ');
}

/** Short marker and explanation per quality flag; a direct reading has no marker. */
export const QUALITY_LABELS: Record<Quality, { short: string; long: string } | null> = {
  direct: null,
  calculated: { short: 'izračunato', long: 'Izvedeno iz drugih objavljenih vrijednosti.' },
  assumed_basis: {
    short: 'pretpostavka',
    long: 'Izvješće navodi jedan iznos naknade bez osnovice; pretpostavljamo 12 %.',
  },
  unclear_basis: {
    short: 'nejasna osnovica',
    long: 'Osnovica naknade nije jasna, pa usporedba s drugim centrima može zavarati.',
  },
  ocr: { short: 'OCR', long: 'Strojno pročitano iz skena; moguće su pogreške u čitanju.' },
  machine_extracted: {
    short: 'strojno',
    long: 'Strojno preuzeto iz tablice u izvješću, nije pojedinačno provjereno.',
  },
  manual: { short: 'ručno', long: 'Unio urednik.' },
};

export const LEGAL_FORM_LABELS: Record<LegalForm, string> = {
  doo: 'd.o.o.',
  jdoo: 'j.d.o.o.',
  dd: 'd.d.',
  kd: 'k.d.',
  obrt: 'obrt',
  association: 'udruga',
  public_institution: 'ustanova ili javno tijelo',
  other: 'ostalo ili nepoznato',
};
