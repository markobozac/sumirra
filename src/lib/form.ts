/** Form state for the calculator: Croatian number parsing and the shareable query string. */
import type { Mode } from './calc';

export interface FormState {
  mode: Mode;
  iznos: string;
  sati: string;
  godina: string;
  zaradeno: string;
  stopa: string;
}

const NUMBER_FIELDS = ['iznos', 'sati', 'zaradeno', 'stopa'] as const;
const MODES: readonly string[] = ['net', 'budget', 'hourly'];

/**
 * Parse a number typed by a Croatian user. A comma is always the decimal separator. Without a
 * comma, dots that split the digits into groups of three are thousands ("1.000"), and any other
 * single dot is a decimal point ("7.12"). Returns NaN when the text is not a number.
 */
export function parseHrNumber(text: string): number {
  const compact = text.replace(/[\s€%]/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d*)?$/.test(compact)) {
    return Number(compact.replaceAll('.', '').replace(',', '.'));
  }
  if (/^-?(\d+([.,]\d*)?|[.,]\d+)$/.test(compact)) return Number(compact.replace(',', '.'));
  return NaN;
}

/** Query string with plain dot decimals. Values that do not parse are left out. */
export function toQuery(state: FormState): string {
  const query = new URLSearchParams({ mode: state.mode, godina: state.godina });
  for (const field of NUMBER_FIELDS) {
    const value = parseHrNumber(state[field]);
    if (Number.isFinite(value)) query.set(field, String(value));
  }
  return query.toString();
}

/** Read known, well-formed values from a query string; ignore everything else. */
export function fromQuery(search: string, years: readonly string[]): Partial<FormState> {
  const query = new URLSearchParams(search);
  const state: Partial<FormState> = {};
  const mode = query.get('mode');
  if (mode && MODES.includes(mode)) state.mode = mode as Mode;
  const year = query.get('godina');
  if (year && years.includes(year)) state.godina = year;
  for (const field of NUMBER_FIELDS) {
    const value = query.get(field);
    if (value && /^-?\d+(\.\d+)?$/.test(value)) state[field] = value.replace('.', ',');
  }
  return state;
}
