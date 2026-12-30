import { describe, expect, it } from 'vitest';
import { fromQuery, parseHrNumber, toQuery } from './form';

const YEARS = ['2024', '2025', '2026'];

describe('parseHrNumber', () => {
  it.each([
    ['7,12', 7.12],
    ['7.12', 7.12],
    ['1.000', 1000],
    ['1.000,50', 1000.5],
    ['1.000.000', 1_000_000],
    ['1000.5', 1000.5],
    [' 1 200 € ', 1200],
    ['20 %', 20],
    ['-5', -5],
  ])('%s → %d', (text, value) => expect(parseHrNumber(text)).toBe(value));

  it.each(['', 'abc', '1,2,3', '1.00.0', ','])('rejects "%s"', (text) =>
    expect(parseHrNumber(text)).toBeNaN(),
  );
});

describe('query string', () => {
  const state = {
    mode: 'net',
    iznos: '1.000,50',
    sati: '',
    godina: '2026',
    zaradeno: '0',
    stopa: '20',
  } as const;

  it('round-trips the form', () => {
    expect(fromQuery(`?${toQuery(state)}`, YEARS)).toEqual({
      mode: 'net',
      iznos: '1000,5',
      godina: '2026',
      zaradeno: '0',
      stopa: '20',
    });
  });

  it('ignores unknown or malformed values', () => {
    expect(fromQuery('?mode=x&godina=1999&iznos=<b>&stopa=1e9', YEARS)).toEqual({});
  });
});
