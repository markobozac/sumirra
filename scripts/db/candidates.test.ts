import { describe, expect, it } from 'vitest';
import { findCandidates, type CandidateClient } from './candidates';

const make = (
  id: number,
  matchKey: string,
  extra: Partial<CandidateClient> = {},
): CandidateClient => ({
  id,
  matchKey,
  legalForm: 'doo',
  place: 'Rijeka',
  postcode: '51000',
  oib: null,
  lists: new Set([`RI:${2018 + id}`]),
  ...extra,
});

describe('merge candidates', () => {
  it('proposes near-identical names, lower id first', () => {
    const [candidate, ...rest] = findCandidates([
      make(2, 'BEIERSDORF DOOO'),
      make(1, 'BEIERSDORF DOO'),
    ]);
    expect(rest).toEqual([]);
    expect(candidate).toMatchObject({ clientA: 1, clientB: 2 });
    expect(candidate?.signals.sameCentreOtherYears).toBe(true);
    expect(candidate?.score).toBeGreaterThanOrEqual(0.8);
  });

  it('gives no bonus for a shared centre when both are on the same list', () => {
    const lists = new Set(['RI:2020']);
    const [candidate] = findCandidates([
      make(1, 'BEIERSDORF DOO', { lists }),
      make(2, 'BEIERSDORF DOOO', { lists }),
    ]);
    expect(candidate?.signals.sameCentreOtherYears).toBe(false);
  });

  it('respects the hard stops', () => {
    const name = 'CENTAR ZA KULTURU TRESNJEVKA';
    expect(
      findCandidates([make(1, name), make(2, `${name} A`, { legalForm: 'public_institution' })]),
    ).toEqual([]);
    expect(
      findCandidates([make(1, name, { oib: '1' }), make(2, `${name} A`, { oib: '2' })]),
    ).toEqual([]);
  });

  it('ignores different names in the same postcode', () => {
    expect(findCandidates([make(1, 'PLODINE DD'), make(2, 'KONZUM DD')])).toEqual([]);
  });
});
