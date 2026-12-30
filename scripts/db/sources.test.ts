import { describe, expect, it } from 'vitest';
import documents from '../../data/source-documents.json';
import located from '../../data/source-pages.json';
import { listPage, pageInRanges, sourceRegistry, type PageRange } from './sources';

describe('sourceRegistry', () => {
  it('links the two halves of a Varaždin Art. 14 report to different files', () => {
    const sources = sourceRegistry();
    const projects = sources.get('VZ', 2022, 'art14', { part: 'projects' });
    const investments = sources.get('VZ', 2022, 'art14', { part: 'investments' });
    expect(projects).not.toBe(investments);
    const [a, b] = [...sources.rows.values()];
    expect(a?.fileHash).toBeTruthy();
    expect(a?.fileHash).not.toBe(b?.fileHash);
  });

  it('uses one document when the report is a single file', () => {
    const sources = sourceRegistry();
    const projects = sources.get('RI', 2022, 'art14', { part: 'projects' });
    expect(sources.get('RI', 2022, 'art14', { part: 'investments' })).toBe(projects);
  });

  it('keeps a document without a file when no original is registered', () => {
    const sources = sourceRegistry();
    sources.get('ST', 2019, 'art5');
    expect([...sources.rows.values()][0]?.fileHash).toBeUndefined();
  });
});

describe('pages', () => {
  const ranges: PageRange[] = [
    [1, 1, 40],
    [2, 43, 90],
  ];
  it('finds the page of a list position and leaves gaps unknown', () => {
    expect(pageInRanges(ranges, 40)).toBe(1);
    expect(pageInRanges(ranges, 41)).toBeNull();
    expect(pageInRanges(ranges, 43)).toBe(2);
    expect(listPage('OS', 2020, 1)).toBeNull();
  });

  it('has ordered, non-overlapping ranges within the document', () => {
    for (const [key, list] of Object.entries(located.lists)) {
      const [centre, year] = key.split(':');
      const file = documents.find(
        (d) => d.centre === centre && d.year === Number(year) && d.reportTypes.includes('list'),
      );
      let previous = 0;
      for (const [page, first, last] of list as PageRange[]) {
        expect(first, key).toBeGreaterThan(previous);
        expect(last, key).toBeGreaterThanOrEqual(first);
        expect(page, key).toBeLessThanOrEqual(file?.pages ?? 0);
        previous = last;
      }
    }
  });
});
