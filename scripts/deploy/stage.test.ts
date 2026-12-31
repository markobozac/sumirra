import { describe, expect, it } from 'vitest';
import { formatManifest, parseManifest, plan } from './stage.ts';

const a = 'a'.repeat(64);
const b = 'b'.repeat(64);

describe('deployment plan', () => {
  it('sends only changed files, assets first and the home page last', () => {
    const old = new Map([
      ['index.html', a],
      ['same.html', a],
      ['old.html', a],
    ]);
    const next = new Map([
      ['index.html', b],
      ['narucitelji/x.html', b],
      ['same.html', a],
      ['_astro/new.css', b],
    ]);
    const { batches, removed } = plan(old, next, 2);
    expect(batches.map((batch) => batch.paths)).toEqual([
      ['_astro/new.css', 'narucitelji/x.html'],
      ['index.html'],
    ]);
    expect(removed).toEqual(['old.html']);
  });

  it('continues after an interrupted upload', () => {
    const next = new Map([
      ['1.html', a],
      ['2.html', a],
      ['3.html', a],
    ]);
    const first = plan(new Map(), next, 1).batches[0];
    const rest = plan(first?.manifest ?? new Map(), next, 10);
    expect(rest.batches.map((batch) => batch.paths)).toEqual([['2.html', '3.html']]);
  });

  it('reads back its own manifest and refuses paths outside the site', () => {
    const manifest = new Map([['centri/zagreb/index.html', a]]);
    expect(parseManifest(formatManifest(manifest))).toEqual(manifest);
    for (const path of ['../index.php', '/etc/x', 'a"; rm -r .', '.htaccess'])
      expect(() => parseManifest(`${a}  ${path}\n`)).toThrow('Bad manifest line');
  });
});
