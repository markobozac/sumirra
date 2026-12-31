/** Client search that runs in the browser on a prebuilt index. Pure: no DOM, no fetch. */
import { fold, slugify, trigrams } from './names';

/** Compact JSON written at build time. One bit per client list in `lists`. */
export interface SearchIndex {
  centres: Record<string, string>;
  /** [centre id, year, 1 when read by OCR]; the position is the bit number. */
  lists: Array<[string, number, 0 | 1]>;
  places: string[];
  forms: string[];
  /** [name, slug or 0 when it follows from the name, place or -1, form, list bits, other names] */
  rows: Array<[string, string | 0, number, number, number, string?]>;
}

export interface Entry {
  name: string;
  slug: string;
  place: string;
  form: number;
  bits: number;
  listCount: number;
  /** Normalised name, for ranking and sorting. */
  key: string;
  /** Normalised name, other names and place, each word after a space. */
  text: string;
}

export interface Filters {
  q: string;
  centre: string;
  year: string;
  form: string;
  minLists: number;
  sort: 'relevance' | 'lists' | 'name';
}
export const NO_FILTERS: Filters = {
  q: '',
  centre: '',
  year: '',
  form: '',
  minLists: 1,
  sort: 'relevance',
};

/** Fold, unify legal forms (d.o.o. → doo) and reduce punctuation to single spaces. */
export const normalise = (text: string): string =>
  fold(text)
    .replace(/\bj\.?\s?d\.?\s?o\.?\s?o\b\.?/g, 'jdoo')
    .replace(/\bd\.?\s?o\.?\s?o\b\.?/g, 'doo')
    .replace(/\bd\.\s?d\b\.?/g, 'dd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function countBits(bits: number): number {
  let count = 0;
  for (let rest = bits; rest; rest &= rest - 1) count++;
  return count;
}

export const decode = (index: SearchIndex): Entry[] =>
  index.rows.map(([name, slug, place, form, bits, others]) => {
    const placeName = index.places[place] ?? '';
    const key = normalise(name);
    return {
      name,
      slug: slug || slugify(name),
      place: placeName,
      form,
      bits,
      listCount: countBits(bits),
      key,
      text: ` ${key} ${others ? normalise(others) + ' ' : ''}${normalise(placeName)}`,
    };
  });

/** Bits of the lists that match a centre and a year; an empty filter matches all. */
export const listMask = (lists: SearchIndex['lists'], centre: string, year: string): number =>
  lists.reduce(
    (mask, [c, y], bit) =>
      (!centre || c === centre) && (!year || String(y) === year) ? mask | (1 << bit) : mask,
    0,
  );

/** 0 when a word is missing; words that start a word of the entry count more. */
function wordScore(entry: Entry, words: readonly string[], phrase: string): number {
  let score = 0;
  for (const word of words) {
    if (entry.text.includes(` ${word}`)) score += 3;
    else if (word.length > 2 && entry.text.includes(word)) score += 1;
    else return 0;
  }
  if (entry.key === phrase) score += 8;
  else if (entry.key.startsWith(phrase)) score += 4;
  return score;
}

const FUZZY_MINIMUM = 0.5;

export function createSearch(index: SearchIndex) {
  const entries = decode(index);
  const collator = new Intl.Collator('hr');
  let postings: Map<string, number[]> | undefined;

  /** Typing errors: share of the query's trigrams that the entry contains. */
  function fuzzy(phrase: string): Map<Entry, number> {
    if (!postings) {
      postings = new Map();
      for (const [i, entry] of entries.entries()) {
        for (const gram of trigrams(entry.text)) {
          const list = postings.get(gram);
          if (list) list.push(i);
          else postings.set(gram, [i]);
        }
      }
    }
    const grams = trigrams(phrase);
    const shared = new Uint8Array(entries.length);
    for (const gram of grams) for (const i of postings.get(gram) ?? []) shared[i]!++;
    const found = new Map<Entry, number>();
    shared.forEach((count, i) => {
      const share = count / grams.size;
      if (share >= FUZZY_MINIMUM) found.set(entries[i]!, share);
    });
    return found;
  }

  return function search(filters: Filters): { results: Entry[]; approximate: boolean } {
    const mask = listMask(index.lists, filters.centre, filters.year);
    const passes = (entry: Entry) =>
      (entry.bits & mask) !== 0 &&
      entry.listCount >= filters.minLists &&
      (!filters.form || index.forms[entry.form] === filters.form);

    const phrase = normalise(filters.q);
    const words = phrase.split(' ').filter(Boolean);
    let scores = new Map<Entry, number>();
    let approximate = false;
    if (words.length) {
      for (const entry of entries) {
        const score = wordScore(entry, words, phrase);
        if (score) scores.set(entry, score);
      }
      if (scores.size === 0 && phrase.length >= 3) {
        scores = fuzzy(phrase);
        approximate = scores.size > 0;
      }
    }
    const results = (words.length ? [...scores.keys()] : entries).filter(passes);
    const byName = (a: Entry, b: Entry) => collator.compare(a.name, b.name);
    const byLists = (a: Entry, b: Entry) => b.listCount - a.listCount;
    results.sort(
      filters.sort === 'name'
        ? byName
        : filters.sort === 'lists'
          ? (a, b) => byLists(a, b) || byName(a, b)
          : (a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || byLists(a, b) || byName(a, b),
    );
    return { results, approximate };
  };
}
