/** Validation checks from PRD section 11. Pure functions over plain rows. */
import type { Currency } from '../../src/db/schema';

export interface CheckResult {
  key: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface CheckInput {
  summaries: Array<{
    centreId: string;
    year: number;
    clientsCount: number | null;
    contractsCount: number | null;
    fee12Eur: number | null;
    fee05Eur: number | null;
  }>;
  /** Indicator values as numbers: EUR cents for money, plain numbers otherwise. */
  indicators: Array<{ centreId: string; year: number; code: string; value: number }>;
  listRows: Array<{ centreId: string; year: number; rows: number }>;
  /** Every stored currency with the year and table it belongs to. */
  currencies: Array<{ table: string; centreId: string; year: number; currency: Currency }>;
  wages: Array<{ year: number; monthlyEur: number; hourlyEur: number; flag: string | null }>;
  /** Client cost divided by net pay in the active calculator parameters (1.18). */
  multiplier: number;
}

/** Totals and their parts in the Zagreb questionnaire. */
export const SUMS: Record<string, string[][]> = {
  '2.2': [['2.3_obrt', '2.3_tvrtka', '2.3_javna', '2.3_udruga', '2.3_opg', '2.3_ostalo']],
  'clanovi_1.1': [['cl_red_start', 'cl_izv_start', 'cl_dr_start']],
  'clanovi_31.12': [['cl_red_end', 'cl_izv_end', 'cl_dr_end']],
  '3.1': [['spol_ugovori_M', 'spol_ugovori_Z']],
  '3.5': [
    ['3.6_red', '3.6_izv', '3.6_dr'],
    ['spol_stud_M', 'spol_stud_Z'],
  ],
  '4.1': [['4.2', '4.3', '4.4', '4.5', '4.6']],
  '4.2': [['spol_iznos_M', 'spol_iznos_Z']],
  '4.7_ukupno': [
    [
      '4.7_place_posr',
      '4.7_place_zaj',
      '4.7_mat_posr',
      '4.7_mat_prehrana',
      '4.7_mat_smjestaj',
      '4.7_ostalo',
    ],
  ],
};
/** Parts that some years leave out because the form had no such line. */
const OPTIONAL_PARTS = new Set(['4.7_ostalo']);

/** |value − reference| ≤ limit % of the reference, without dividing (105/100 − 1 > 0.05 in floats). */
const within = (value: number, reference: number, limitPercent: number) =>
  Math.abs(value - reference) * 100 <= Math.abs(reference) * limitPercent;

const percent = (ratio: number) => `${(ratio * 100).toFixed(2)} %`;

function indicatorLookup(rows: CheckInput['indicators']) {
  const values = new Map(rows.map((r) => [`${r.centreId}:${r.year}:${r.code}`, r.value]));
  const reports = [...new Set(rows.map((r) => `${r.centreId}:${r.year}`))].sort();
  return { reports, get: (report: string, code: string) => values.get(`${report}:${code}`) };
}

export function sumOfParts(rows: CheckInput['indicators']): CheckResult[] {
  const { reports, get } = indicatorLookup(rows);
  const results: CheckResult[] = [];
  for (const report of reports) {
    for (const [total, breakdowns] of Object.entries(SUMS)) {
      const expected = get(report, total);
      if (!expected) continue;
      for (const parts of breakdowns) {
        if (parts.some((p) => get(report, p) === undefined && !OPTIONAL_PARTS.has(p))) continue;
        const sum = parts.reduce((acc, part) => acc + (get(report, part) ?? 0), 0);
        const deviation = sum / expected - 1;
        results.push({
          key: `sum_of_parts:${report}:${total}:${(parts[0] as string).replace(/_[^_]*$/, '')}`,
          status: within(sum, expected, 0.5) ? 'pass' : 'fail',
          detail: `parts differ from the total by ${percent(deviation)}`,
        });
      }
    }
  }
  return results;
}

export function feeRatio(rows: CheckInput['indicators'], multiplier: number): CheckResult[] {
  const { reports, get } = indicatorLookup(rows);
  return reports.flatMap((report) => {
    const paid = get(report, '4.1');
    const net = get(report, '4.2');
    if (!paid || !net) return [];
    const ratio = paid / net;
    const drift = ratio / multiplier - 1;
    return [
      {
        key: `fee_ratio:${report}`,
        status: ratio >= 1.17 && ratio <= 1.19 ? ('pass' as const) : ('fail' as const),
        detail: `paid / net = ${ratio.toFixed(4)}, allowed 1.17–1.19`,
      },
      {
        key: `calc_multiplier:${report}`,
        status: Math.abs(drift) <= 0.005 ? ('pass' as const) : ('warn' as const),
        detail: `differs from the calculator multiplier ${multiplier} by ${percent(drift)}`,
      },
    ];
  });
}

/** Consecutive years only: across a missing year the change is not year-over-year. */
export function yearOverYear(input: Pick<CheckInput, 'summaries' | 'indicators'>): CheckResult[] {
  const series = new Map<string, Map<number, number>>();
  const add = (key: string, year: number, value: number | null) => {
    if (value === null) return;
    series.set(key, (series.get(key) ?? new Map<number, number>()).set(year, value));
  };
  for (const r of input.summaries) {
    add(`${r.centreId}:contracts`, r.year, r.contractsCount);
    add(`${r.centreId}:fee_12`, r.year, r.fee12Eur);
    add(`${r.centreId}:fee_05`, r.year, r.fee05Eur);
  }
  for (const r of input.indicators) {
    if (r.code === '3.7') add(`${r.centreId}:hourly_rate`, r.year, r.value);
  }
  return [...series].flatMap(([key, values]) =>
    [...values].flatMap(([year, value]) => {
      const previous = values.get(year - 1);
      if (!previous) return [];
      const change = value / previous - 1;
      return [
        {
          key: `year_over_year:${key}:${year}`,
          status: !within(value, previous, 40) ? ('warn' as const) : ('pass' as const),
          detail: `changed by ${percent(change)} from ${year - 1}`,
        },
      ];
    }),
  );
}

export function countAgreement(input: Pick<CheckInput, 'summaries' | 'listRows'>): CheckResult[] {
  return input.listRows.flatMap(({ centreId, year, rows }) => {
    const reported = input.summaries.find(
      (r) => r.centreId === centreId && r.year === year,
    )?.clientsCount;
    if (!reported) return [];
    const deviation = rows / reported - 1;
    return [
      {
        key: `count_agreement:${centreId}:${year}`,
        status: within(rows, reported, 5) ? ('pass' as const) : ('warn' as const),
        detail: `${rows} list rows, ${reported} clients reported (${percent(deviation)})`,
      },
    ];
  });
}

export function currencyByYear(rows: CheckInput['currencies']): CheckResult[] {
  const wrong = rows.filter((r) => r.currency !== (r.year <= 2022 ? 'HRK' : 'EUR'));
  return [
    {
      key: 'currency_by_year',
      status: wrong.length ? 'fail' : 'pass',
      detail: wrong.length
        ? wrong.map((r) => `${r.table} ${r.centreId} ${r.year} ${r.currency}`).join('; ')
        : `${rows.length} amounts: HRK through 2022, EUR from 2023`,
    },
  ];
}

/** Published hourly minimum = monthly minimum / 160, within 0.01 EUR (F21). */
export function wageRule(rows: CheckInput['wages']): CheckResult[] {
  return rows.map((r) => {
    const matches = Math.abs(r.monthlyEur / 160 - r.hourlyEur) <= 1;
    return {
      key: `wage_rule:${r.year}`,
      status: matches ? 'pass' : r.flag ? 'warn' : 'fail',
      detail: `${(r.monthlyEur / 100).toFixed(2)} / 160 = ${(r.monthlyEur / 16000).toFixed(4)}, published ${(r.hourlyEur / 100).toFixed(2)}${r.flag ? ` (${r.flag})` : ''}`,
    };
  });
}

export const runChecks = (input: CheckInput): CheckResult[] => [
  ...sumOfParts(input.indicators),
  ...feeRatio(input.indicators, input.multiplier),
  ...yearOverYear(input),
  ...countAgreement(input),
  ...currencyByYear(input.currencies),
  ...wageRule(input.wages),
];
