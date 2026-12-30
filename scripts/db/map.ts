/** Prototype vocabulary → schema vocabulary. Unknown input throws instead of guessing. */
import type { Currency, LegalForm, Method, Quality } from '../../src/db/schema';
import { hrkToEurCents, toCents } from '../../src/lib/money';

function lookup<T>(what: string, table: Record<string, T>) {
  return (key: string): T => {
    if (!Object.hasOwn(table, key)) throw new Error(`Unknown ${what}: ${JSON.stringify(key)}`);
    return table[key] as T;
  };
}

export const quality = lookup<Quality>('quality', {
  izravno: 'direct',
  izračunato: 'calculated',
  pretpostavka: 'assumed_basis',
  osnovica_nejasna: 'unclear_basis',
  ocr: 'ocr',
  strojno: 'machine_extracted',
});

/** The prototype records a method for client lists only; elsewhere the flag may imply one. */
export const methodFor = (value: Quality): Method =>
  value === 'ocr'
    ? 'ocr'
    : value === 'calculated'
      ? 'calculated'
      : value === 'machine_extracted'
        ? 'script'
        : 'not_recorded';

export const listMethod = lookup<Method>('list source', {
  'pdf-tekst': 'pdf_text',
  'ocr-sken': 'ocr',
  xlsx: 'xlsx',
});

export const listFormat = lookup<'text_pdf' | 'scan' | 'xlsx'>('list source', {
  'pdf-tekst': 'text_pdf',
  'ocr-sken': 'scan',
  xlsx: 'xlsx',
});

export const currency = lookup<Currency>('currency', { HRK: 'HRK', kn: 'HRK', EUR: 'EUR' });

export const legalForm = lookup<LegalForm>('legal form', {
  'd.o.o.': 'doo',
  'j.d.o.o.': 'jdoo',
  'd.d.': 'dd',
  'k.d.': 'kd',
  obrt: 'obrt',
  udruga: 'association',
  'ustanova/javno': 'public_institution',
  ostalo: 'other',
});

export const unit = lookup<'count' | 'money' | 'money_per_hour' | 'hours'>('unit', {
  broj: 'count',
  novac: 'money',
  'novac/sat': 'money_per_hour',
  sati: 'hours',
});

/**
 * The prototype has one label for "by importance or other". PRD section 13 names the centres
 * whose lists are ranked: Rijeka 2023–2025, Pula and Split. Any other list stays unknown.
 */
export function listOrder(
  label: string,
  centre: string,
): 'alphabetical' | 'importance' | 'unknown' {
  if (label === 'abecedno') return 'alphabetical';
  if (label !== 'prema važnosti/ostalo') throw new Error(`Unknown list order: ${label}`);
  return ['RI', 'PU', 'ST'].includes(centre) ? 'importance' : 'unknown';
}

export function money(amount: number, code: Currency): { original: number; eur: number } {
  const original = toCents(amount);
  return { original, eur: code === 'HRK' ? hrkToEurCents(original) : original };
}

export const optionalMoney = (amount: number | null, code: Currency) =>
  amount === null ? { original: null, eur: null } : money(amount, code);

/** Empty text means "nothing recorded". */
export const blank = (text: string | null): string | null => (text?.trim() ? text : null);
