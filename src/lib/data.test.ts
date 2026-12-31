/** Facts the pages must show, checked against the built database (`npm run db:build` first). */
import { describe, expect, it } from 'vitest';
import * as data from './data';
import { counted, formatYears } from './format';
import { createSearch, NO_FILTERS } from './search';

describe('read model', () => {
  it('Zagreb 2025: 44,563 students paid at 7.12 EUR per hour (F4)', () => {
    expect(data.valueOf('ZG', 2025, '3.5')?.value).toBe(44_563);
    expect(data.valueOf('ZG', 2025, '3.7')?.amountEur).toBe(712);
    expect(data.netPerStudent('ZG', 2025)).toBe(356_254);
  });
  it('a total is the sum of its rows and says how many centres it covers (F3)', () => {
    const total = data.yearTotal(2025, 'contractsCount');
    expect(total).toMatchObject({ value: 312505 + 59462 + 16778 + 41649 + 50809, centres: 5 });
    expect(data.yearTotal(2025, 'clientsCount').centres).toBe(3);
    expect(data.yearTotal(2025, 'fee05Eur').flagged).toBe(true);
  });
  it('alphabetical lists never give a rank (F8)', () => {
    for (const client of data.clients) {
      const ranked = client.rows.some((r) => r.listOrder === 'importance');
      if (!ranked) expect(client.bestRank).toBeNull();
    }
    const top = data.topClients(20);
    expect(top[0]?.centres).toHaveLength(5);
    expect(top).toEqual([...top].sort(data.byPresence));
  });
  it('every fact points to a registered document', () => {
    const facts = [
      ...data.summaries,
      ...data.investments,
      ...data.investmentItems,
      ...data.projects,
      ...data.otherFacts,
    ];
    for (const fact of facts) expect(data.documentOf(fact.sourceDocumentId).anchor).toBeTruthy();
    expect(new Set(data.documents.map((d) => d.anchor)).size).toBe(data.documents.length);
  });
  it('lists all 8 accepted discrepancies with their reason', () => {
    const accepted = data.issues.filter((i) => i.note !== null);
    expect(accepted).toHaveLength(8);
    expect(data.issuesOf('ZG', 2022, '3.5')[0]?.text).toContain('+8,63 %');
  });
  it('the search index returns exactly the clients of a source list (F1)', () => {
    const index = data.searchIndex();
    const search = createSearch(index);
    for (const list of data.lists) {
      const filters = { ...NO_FILTERS, centre: list.centreId, year: String(list.year) };
      expect(search(filters).results).toHaveLength(list.clients);
    }
    const plodine = search({ ...NO_FILTERS, q: 'plodine' }).results[0];
    expect(plodine?.listCount).toBe(28);
    const slugs = new Set(search(NO_FILTERS).results.map((r) => r.slug));
    expect(slugs).toEqual(new Set(data.clients.map((c) => c.slug)));
  });
});

describe('Croatian formats', () => {
  it('counts and year ranges', () => {
    const forms = ['popis', 'popisa', 'popisa'] as const;
    expect(counted(21, forms)).toBe('21 popis');
    expect(counted(3105, forms)).toBe('3.105 popisa');
    expect(formatYears([2023, 2019, 2020, 2020])).toBe('2019.–2020., 2023.');
  });
});
