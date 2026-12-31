import data from '../data/min-hourly-wage.json';
import { toCents } from './money';

export interface WageRow {
  year: number;
  /** Cents. */
  monthlyEur: number;
  hourlyEur: number;
  monthlyHrk: number | null;
  hourlyHrk: number | null;
  toConfirm: boolean;
  /** Change of the hourly EUR rate from the previous year, as a ratio. */
  change: number | null;
}

export const wageSource = data.source;

/** The page for most years, plus the decree for a year that page does not cover yet. */
export const wageSources = [
  { href: data.source, label: 'Minimalna studentska satnica, markobozac.com' },
  ...data.years.flatMap((row) =>
    row.source ? [{ href: row.source, label: row.source_label }] : [],
  ),
];

export const wageRows: WageRow[] = data.years.map((row, index) => {
  const previous = data.years[index - 1];
  return {
    year: row.year,
    monthlyEur: toCents(row.monthly_eur),
    hourlyEur: toCents(row.hourly_eur),
    monthlyHrk: row.monthly_hrk === undefined ? null : toCents(row.monthly_hrk),
    hourlyHrk: row.hourly_hrk === undefined ? null : toCents(row.hourly_hrk),
    toConfirm: row.flag === 'to_confirm',
    change: previous ? toCents(row.hourly_eur) / toCents(previous.hourly_eur) - 1 : null,
  };
});

/** The row for a calendar year, or the latest one before it when the data ends earlier. */
export function wageFor(year: number): WageRow {
  const row = wageRows.findLast((candidate) => candidate.year <= year) ?? wageRows[0];
  if (!row) throw new Error('min-hourly-wage.json has no rows');
  return row;
}
