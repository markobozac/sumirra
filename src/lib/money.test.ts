import { describe, expect, it } from 'vitest';
import wages from '../data/min-hourly-wage.json';
import { divRound, formatCents, formatPercent, hrkToEurCents, toCents } from './money';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('money', () => {
  it('converts decimals to cents half up, without float drift', () => {
    expect(toCents(1.005)).toBe(101);
    expect(toCents(1.115)).toBe(112);
    expect(toCents(8.4016)).toBe(840);
    expect(toCents(1e-7)).toBe(0);
    expect(toCents(-1.5)).toBe(-150);
  });

  it('divides half up', () => {
    expect(divRound(5, 10)).toBe(1);
    expect(divRound(4, 10)).toBe(0);
    expect(divRound(-15, 10)).toBe(-2);
  });

  it('converts HRK at the fixed rate', () => {
    expect(hrkToEurCents(toCents(3750))).toBe(49771);
  });

  it('formats for hr-HR', () => {
    expect(plain(formatCents(118000))).toBe('1.180,00 €');
    expect(plain(formatPercent(0.12))).toBe('12 %');
  });
});

describe('minimum hourly wage data', () => {
  it('follows monthly / 160 within 0.01, except the row marked to_confirm', () => {
    const exceptions = wages.years
      .filter((row) => Math.abs(row.monthly_eur / 160 - row.hourly_eur) > 0.01)
      .map((row) => row.year);
    expect(exceptions).toEqual([2021]);
    expect(wages.years.filter((row) => 'flag' in row).map((row) => row.year)).toEqual(exceptions);
  });
});
