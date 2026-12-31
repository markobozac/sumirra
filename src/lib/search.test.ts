import { describe, expect, it } from 'vitest';
import {
  countBits,
  createSearch,
  listMask,
  NO_FILTERS,
  normalise,
  type SearchIndex,
} from './search';

const index: SearchIndex = {
  centres: { RI: 'Rijeka', PU: 'Pula' },
  lists: [
    ['PU', 2024, 0],
    ['PU', 2025, 1],
    ['RI', 2025, 0],
  ],
  places: ['Požega', 'Đakovo'],
  forms: ['doo', 'obrt'],
  rows: [
    ['PLODINE d.d.', 0, 0, 0, 0b111],
    ['Čaša i žlica obrt', 0, 1, 1, 0b001, 'CASA ZLICA'],
    ['KONZUM PLUS d.o.o.', 'konzum', -1, 0, 0b110],
    ['PLUS TRGOVINA j.d.o.o.', 0, -1, 0, 0b100],
  ],
};
const search = createSearch(index);
const names = (patch: Partial<typeof NO_FILTERS>) =>
  search({ ...NO_FILTERS, ...patch }).results.map((r) => r.name);

describe('client search', () => {
  it('ignores case, diacritics and the spelling of legal forms', () => {
    expect(normalise('Đuro & sin D. O. O.')).toBe('duro sin doo');
    expect(normalise('X j.d.o.o.')).toBe('x jdoo');
    expect(names({ q: 'casa zlica' })).toEqual(['Čaša i žlica obrt']);
    expect(names({ q: 'konzum doo' })).toEqual(['KONZUM PLUS d.o.o.']);
    expect(names({ q: 'đakovo' })).toEqual(['Čaša i žlica obrt']);
  });
  it('puts names that start with the query first', () => {
    expect(names({ q: 'plus' })).toEqual(['PLUS TRGOVINA j.d.o.o.', 'KONZUM PLUS d.o.o.']);
  });
  it('falls back to similar names after a typing error', () => {
    const { results, approximate } = search({ ...NO_FILTERS, q: 'plodinne' });
    expect(results[0]?.name).toBe('PLODINE d.d.');
    expect(approximate).toBe(true);
    expect(names({ q: 'qqqqqq' })).toEqual([]);
  });
  it('centre and year together mean that one list', () => {
    expect(listMask(index.lists, 'PU', '2025')).toBe(0b010);
    expect(names({ centre: 'PU', year: '2024', sort: 'name' })).toEqual([
      'Čaša i žlica obrt',
      'PLODINE d.d.',
    ]);
    expect(names({ centre: 'RI', year: '2024' })).toEqual([]);
  });
  it('filters by legal form and number of lists', () => {
    expect(names({ form: 'obrt' })).toEqual(['Čaša i žlica obrt']);
    expect(names({ minLists: 2 })).toEqual(['PLODINE d.d.', 'KONZUM PLUS d.o.o.']);
    expect(countBits(0b1011)).toBe(3);
  });
});
