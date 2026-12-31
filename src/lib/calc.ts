/** Student contract calculator. Pure: no DOM, no clock, no I/O. All results are integer cents. */
import calcParams from '../data/calc-params.json';
import wageData from '../data/min-hourly-wage.json';
import { applyRate, divRound, toBasisPoints, toCents, toScaled } from './money';

export type Mode = 'net' | 'budget' | 'hourly';
export type Year = 2024 | 2025 | 2026 | 2027;

export interface CalcInput {
  mode: Mode;
  /** EUR: net total, client budget, or net per hour, depending on the mode. */
  amount: number;
  /** Optional for 'net' and 'budget'; with 'hourly' it gives totals. */
  hours?: number;
  year: Year;
  /** EUR net already earned on student contracts this year. Default 0. */
  earnedThisYear?: number;
  /** Default comes from the parameters for the year. */
  taxRate?: number;
}

export type Warning =
  | 'below_min_hourly'
  | 'crosses_dependent_limit'
  | 'crosses_tax_free_limit'
  | 'unknown_dependent_limit';

/** Everything that needs a contract total. */
export interface CalcTotals {
  net: number;
  pension: number;
  health: number;
  centreFee: number;
  assemblyFee: number;
  clientTotal: number;
  taxable: number;
  tax: number;
  paidOut: number;
  roomTaxFree: number;
  roomDependent: number | null;
}

export interface CalcResult {
  /** Null only in hourly mode without hours, where no contract total exists. */
  totals: CalcTotals | null;
  hourlyNet?: number;
  clientPerHour?: number;
  /** Budget mode: clientTotal minus the entered budget (rounding, at most a cent or two). */
  budgetDifference?: number;
  warnings: Warning[];
}

export type InputField = 'mode' | 'amount' | 'hours' | 'year' | 'earnedThisYear' | 'taxRate';
export type CalcOutcome = { ok: true; result: CalcResult } | { ok: false; errors: InputField[] };

export interface YearParams {
  tax_free_limit: number;
  tax_free_limit_flag?: string;
  dependent_limit: number | null;
  dependent_limit_flag?: string;
  default_tax_rate: number;
}

export interface CalcParams {
  client_rates: { pension: number; health: number; centre_fee: number; assembly_fee: number };
  years: Record<string, YearParams>;
  /** Minimum net hourly rate in EUR by year. */
  minHourly: Record<string, number>;
}

export const LIMITS = { amount: 1_000_000, hours: 10_000, earned: 1_000_000, taxRate: 0.4 };

export const DEFAULT_PARAMS: CalcParams = {
  client_rates: calcParams.client_rates,
  years: calcParams.years,
  minHourly: Object.fromEntries(wageData.years.map((row) => [String(row.year), row.hourly_eur])),
};

const inRange = (value: number, max: number) =>
  Number.isFinite(value) && value >= 0 && value <= max;

export function calculate(input: CalcInput, params: CalcParams = DEFAULT_PARAMS): CalcOutcome {
  const { mode, amount, hours, year, earnedThisYear = 0 } = input;
  const yearParams = params.years[String(year)];
  const minHourly = params.minHourly[String(year)];
  const taxRate = input.taxRate ?? yearParams?.default_tax_rate ?? 0;

  const errors: InputField[] = [];
  if (!['net', 'budget', 'hourly'].includes(mode)) errors.push('mode');
  if (!inRange(amount, LIMITS.amount)) errors.push('amount');
  if (hours !== undefined && !inRange(hours, LIMITS.hours)) errors.push('hours');
  if (!yearParams || minHourly === undefined) errors.push('year');
  if (!inRange(earnedThisYear, LIMITS.earned)) errors.push('earnedThisYear');
  if (!inRange(taxRate, LIMITS.taxRate)) errors.push('taxRate');
  if (errors.length || !yearParams || minHourly === undefined) return { ok: false, errors };

  const rates = params.client_rates;
  // 1.18 in basis points, summed as integers.
  const multiplier =
    10_000 +
    toBasisPoints(rates.pension) +
    toBasisPoints(rates.health) +
    toBasisPoints(rates.centre_fee) +
    toBasisPoints(rates.assembly_fee);

  const amountCents = toCents(amount);
  const minCents = toCents(minHourly);
  // Hours are kept to two decimals, as integer hundredths.
  const hoursE2 = hours === undefined ? undefined : toScaled(hours, 2);

  const result: CalcResult = { totals: null, warnings: [] };
  let net: number | null;

  if (mode === 'hourly') {
    net = hoursE2 === undefined ? null : divRound(amountCents * hoursE2, 100);
    result.hourlyNet = amountCents;
    result.clientPerHour = divRound(amountCents * multiplier, 10_000);
    if (amountCents < minCents) result.warnings.push('below_min_hourly');
  } else {
    net = mode === 'net' ? amountCents : divRound(amountCents * 10_000, multiplier);
    if (hoursE2) {
      result.hourlyNet = divRound(net * 100, hoursE2);
      // Compare unrounded, so 6.559 does not pass as 6.56.
      if (net * 100 < minCents * hoursE2) result.warnings.push('below_min_hourly');
    }
  }

  const dependentLimit =
    yearParams.dependent_limit === null ? null : toCents(yearParams.dependent_limit);

  if (net !== null) {
    const pension = applyRate(net, rates.pension);
    const health = applyRate(net, rates.health);
    const centreFee = applyRate(net, rates.centre_fee);
    const assemblyFee = applyRate(net, rates.assembly_fee);
    const clientTotal = net + pension + health + centreFee + assemblyFee;
    if (mode === 'budget') result.budgetDifference = clientTotal - amountCents;

    const earned = toCents(earnedThisYear);
    const total = earned + net;
    const limit = toCents(yearParams.tax_free_limit);
    const taxable = Math.max(0, total - limit) - Math.max(0, earned - limit);
    const tax = applyRate(taxable, taxRate);

    result.totals = {
      net,
      pension,
      health,
      centreFee,
      assemblyFee,
      clientTotal,
      taxable,
      tax,
      paidOut: net - tax,
      roomTaxFree: Math.max(0, limit - total),
      roomDependent: dependentLimit === null ? null : Math.max(0, dependentLimit - total),
    };

    if (dependentLimit !== null && earned < dependentLimit && dependentLimit <= total) {
      result.warnings.push('crosses_dependent_limit');
    }
    if (earned < limit && limit <= total) result.warnings.push('crosses_tax_free_limit');
  }
  if (dependentLimit === null) result.warnings.push('unknown_dependent_limit');

  return { ok: true, result };
}
