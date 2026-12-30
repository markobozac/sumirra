import { describe, expect, it } from 'vitest';
import { fold, similarity, slugify, trigrams } from './names';

describe('names', () => {
  it('folds Croatian letters, including đ', () => {
    expect(fold('Đuro ĐAKOVIĆ, Čačšž')).toBe('duro dakovic, cacsz');
  });

  it('makes slugs', () => {
    expect(slugify('  Čistoća & Sjaj d.o.o. ')).toBe('cistoca-sjaj-d-o-o');
    expect(slugify('***')).toBe('');
  });

  it('matches pg_trgm on its documented example', () => {
    expect([...trigrams('cat')].sort()).toEqual(['  c', ' ca', 'at ', 'cat']);
    expect(similarity(trigrams('word'), trigrams('two words'))).toBeCloseTo(0.363636, 5);
    expect(similarity(trigrams(''), trigrams(''))).toBe(0);
  });
});
