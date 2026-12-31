/** The search index as JSON, with a version so a changed index is never served from a cache. */
import { createHash } from 'node:crypto';
import { clients, searchIndex } from './data';
import { link } from './paths';
import { fold } from './names';

export const indexJson = JSON.stringify(searchIndex());
const version = createHash('sha256').update(indexJson).digest('hex').slice(0, 10);
export const indexUrl = link(`/narucitelji/indeks.json?v=${version}`);

export const clientPath = (slug: string): string => link(`/narucitelji/${slug}.html`);

const LETTER_PAGE = 500;
const collator = new Intl.Collator('hr', { numeric: true });
/** Alphabetical pages of up to 500 clients, so every client can be reached without JavaScript. */
export const letterPages = [
  ...Map.groupBy(clients, (c) => {
    const initial = /[a-z0-9]/.exec(fold(c.name))?.[0] ?? '0';
    return /[a-z]/.test(initial) ? initial : '0';
  }),
]
  .sort(([a], [b]) => a.localeCompare(b))
  .flatMap(([letter, group]) => {
    const sorted = [...group].sort((a, b) => collator.compare(a.name, b.name));
    const pages = Math.ceil(sorted.length / LETTER_PAGE);
    return Array.from({ length: pages }, (_, i) => ({
      letter,
      label: letter === '0' ? '0–9' : letter.toUpperCase(),
      page: i + 1,
      pages,
      path: `/popis-narucitelja/${letter}/${i + 1}.html`,
      clients: sorted.slice(i * LETTER_PAGE, (i + 1) * LETTER_PAGE),
    }));
  });
export const letters = letterPages.filter((p) => p.page === 1);
