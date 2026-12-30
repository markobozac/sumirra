import { describe, expect, it } from 'vitest';
import {
  countAgreement,
  currencyByYear,
  feeRatio,
  sumOfParts,
  wageRule,
  yearOverYear,
} from './validate';

const zg = (year: number, values: Record<string, number>) =>
  Object.entries(values).map(([code, value]) => ({ centreId: 'ZG', year, code, value }));
const statuses = (results: Array<{ status: string }>) => results.map((r) => r.status);

describe('import checks (PRD section 11)', () => {
  it('sum of parts: 0.5 % tolerance, incomplete breakdowns skipped', () => {
    const students = (dr: number) =>
      zg(2025, { '3.5': 1000, '3.6_red': 600, '3.6_izv': 300, '3.6_dr': dr });
    expect(statuses(sumOfParts(students(105)))).toEqual(['pass']);
    expect(statuses(sumOfParts(students(106)))).toEqual(['fail']);
    expect(sumOfParts(zg(2025, { '3.5': 1000, '3.6_red': 600 }))).toEqual([]);
  });

  it('fee ratio: 1.17–1.19, and close to the calculator', () => {
    expect(statuses(feeRatio(zg(2025, { '4.1': 1180, '4.2': 1000 }), 1.18))).toEqual([
      'pass',
      'pass',
    ]);
    expect(statuses(feeRatio(zg(2025, { '4.1': 1200, '4.2': 1000 }), 1.18))).toEqual([
      'fail',
      'warn',
    ]);
  });

  it('year over year: warns above 40 %, only for consecutive years', () => {
    const row = (year: number, contractsCount: number) => ({
      centreId: 'OS',
      year,
      clientsCount: null,
      contractsCount,
      fee12Eur: null,
      fee05Eur: null,
    });
    const run = (...summaries: ReturnType<typeof row>[]) =>
      statuses(yearOverYear({ summaries, indicators: [] }));
    expect(run(row(2019, 100), row(2020, 141))).toEqual(['warn']);
    expect(run(row(2019, 100), row(2020, 60))).toEqual(['pass']);
    expect(run(row(2020, 100), row(2022, 200))).toEqual([]);
  });

  it('count agreement: 5 % between list and report', () => {
    const summaries = [
      {
        centreId: 'RI',
        year: 2022,
        clientsCount: 100,
        contractsCount: null,
        fee12Eur: null,
        fee05Eur: null,
      },
    ];
    const run = (rows: number) =>
      statuses(countAgreement({ summaries, listRows: [{ centreId: 'RI', year: 2022, rows }] }));
    expect(run(105)).toEqual(['pass']);
    expect(run(106)).toEqual(['warn']);
  });

  it('currency: HRK through 2022, EUR from 2023', () => {
    const row = (year: number, currency: 'HRK' | 'EUR') => ({
      table: 't',
      centreId: 'ZG',
      year,
      currency,
    });
    expect(statuses(currencyByYear([row(2022, 'HRK'), row(2023, 'EUR')]))).toEqual(['pass']);
    expect(statuses(currencyByYear([row(2023, 'HRK')]))).toEqual(['fail']);
  });

  it('wage rule: a flagged exception warns, an unflagged one fails', () => {
    const row = (flag: string | null) => ({ year: 2021, monthlyEur: 56407, hourlyEur: 339, flag });
    expect(statuses(wageRule([row('to_confirm')]))).toEqual(['warn']);
    expect(statuses(wageRule([row(null)]))).toEqual(['fail']);
  });
});
