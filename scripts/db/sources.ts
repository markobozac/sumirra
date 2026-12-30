/** Which original report, and which page of it, each prototype row comes from. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { sourceDocument } from '../../src/db/schema';
import documents from '../../data/source-documents.json';
import located from '../../data/source-pages.json';

/** The originals stay on the editor's machine; the build works without them. */
export const ORIGINALS_FOLDER = 'SC Izvješća';

type Row = typeof sourceDocument.$inferInsert & { id: number };
type ReportType = 'art5' | 'art14' | 'questionnaire' | 'list';
/** Varaždin publishes its Art. 14 report as two files. */
type Part = 'projects' | 'investments';
type Located = keyof typeof located.rows;
export type PageRange = [page: number, first: number, last: number];

/** Hands out one source document per centre, year, report type and part. */
export function sourceRegistry() {
  const rows = new Map<string, Row>();
  return {
    rows,
    get(
      centreId: string,
      year: number,
      reportType: ReportType,
      options: { part?: Part; format?: Row['format'] } = {},
    ): number {
      const file = documents.find(
        (d) =>
          d.centre === centreId &&
          d.year === year &&
          d.reportTypes.includes(reportType) &&
          (d.part === null || d.part === options.part),
      );
      const part = (file?.part ?? '') as Part | '';
      const key = [centreId, year, reportType, part].join(':');
      let row = rows.get(key);
      if (!row) {
        row = {
          id: rows.size + 1,
          centreId,
          year,
          reportType,
          part,
          fileHash: file?.sha256,
          storageKey: file?.file,
          pageCount: file?.pages,
          format: file?.format as Row['format'],
        };
        rows.set(key, row);
      }
      row.format ??= options.format;
      return row.id;
    },
  };
}

/** Page of the n-th row (from 0) of a prototype table; null when it was not found. */
export function pageOf(table: Located, index: number): number | null {
  return (located.rows[table] as Record<string, number>)[index + 1] ?? null;
}

export function pageInRanges(ranges: PageRange[] | undefined, position: number): number | null {
  return ranges?.find(([, first, last]) => first <= position && position <= last)?.[0] ?? null;
}

export function listPage(centreId: string, year: number, position: number): number | null {
  const lists = located.lists as unknown as Record<string, PageRange[]>;
  return pageInRanges(lists[`${centreId}:${year}`], position);
}

/** Compare the originals with the registered hashes. Returns null when the folder is absent. */
export function verifyOriginals(): string[] | null {
  if (!existsSync(ORIGINALS_FOLDER)) return null;
  // macOS may store accented file names decomposed.
  const names = new Map(readdirSync(ORIGINALS_FOLDER).map((n) => [n.normalize('NFC'), n]));
  return documents.flatMap(({ file, sha256 }) => {
    const name = names.get(file);
    if (!name) return [`missing original: ${file}`];
    const hash = createHash('sha256').update(readFileSync(`${ORIGINALS_FOLDER}/${name}`));
    return hash.digest('hex') === sha256
      ? []
      : [`original changed since it was registered: ${file}`];
  });
}
