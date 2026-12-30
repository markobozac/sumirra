/** Money helpers. Every amount is an integer number of cents. */

/** Fixed conversion rate, 7.5345 HRK per EUR. */
export const HRK_PER_EUR = 7.5345;
const HRK_PER_EUR_E4 = 75345;

/** Integer a / b, rounded half up (half away from zero for negatives). Exact for |a| < 2^53. */
export function divRound(a: number, b: number): number {
  const abs = Math.abs(a);
  const rest = abs % b;
  const quotient = (abs - rest) / b + (rest * 2 >= b ? 1 : 0);
  return a < 0 && quotient !== 0 ? -quotient : quotient;
}

/**
 * Scale a decimal number to an integer (digits = 2 turns EUR into cents), rounded half up on
 * its decimal digits. This avoids the binary-float trap where 1.005 * 100 is 100.49999999999999.
 */
export function toScaled(value: number, digits: number): number {
  let text = String(value);
  if (text.includes('e')) text = value.toFixed(12);
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = text.replace('-', '').split('.');
  const padded = fraction.padEnd(digits + 1, '0');
  const scaled = Number(whole + padded.slice(0, digits)) + (Number(padded[digits]) >= 5 ? 1 : 0);
  return negative && scaled !== 0 ? -scaled : scaled;
}

export const toCents = (value: number): number => toScaled(value, 2);

/** A rate such as 0.12 as basis points (1200). */
export const toBasisPoints = (rate: number): number => toScaled(rate, 4);

export const applyRate = (cents: number, rate: number): number =>
  divRound(cents * toBasisPoints(rate), 10_000);

export const hrkToEurCents = (hrkCents: number): number =>
  divRound(hrkCents * 10_000, HRK_PER_EUR_E4);

const currencyFormat = {
  EUR: new Intl.NumberFormat('hr-HR', { style: 'currency', currency: 'EUR' }),
  HRK: new Intl.NumberFormat('hr-HR', { style: 'currency', currency: 'HRK' }),
};

export const formatCents = (cents: number, currency: 'EUR' | 'HRK' = 'EUR'): string =>
  currencyFormat[currency].format(cents / 100);

/** Format a ratio (0.12) as "12 %". */
export function formatPercent(ratio: number, digits = 1, signed = false): string {
  return new Intl.NumberFormat('hr-HR', {
    style: 'percent',
    maximumFractionDigits: digits,
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(ratio);
}
