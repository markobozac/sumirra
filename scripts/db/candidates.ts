/** Fuzzy merge candidates (PRD section 12), with trigram similarity in TypeScript. */
import type { LegalForm, MergeSignals } from '../../src/db/schema';
import { similarity, trigrams } from '../../src/lib/names';

export const THRESHOLD = 0.8;
const BONUS = { postcode: 0.05, place: 0.03, legalForm: 0.02, centreOtherYears: 0.05 };
const MAX_BONUS = Object.values(BONUS).reduce((sum, value) => sum + value, 0);
const COMPANIES: readonly LegalForm[] = ['doo', 'jdoo', 'dd', 'kd', 'obrt'];

export interface CandidateClient {
  id: number;
  matchKey: string;
  legalForm: LegalForm;
  place: string | null;
  postcode: string | null;
  oib: string | null;
  /** "centre:year" for every list the client is on. */
  lists: ReadonlySet<string>;
}

export interface Candidate {
  clientA: number;
  clientB: number;
  score: number;
  signals: MergeSignals;
}

/** Pairs that must never be proposed. */
export function hardStop(a: CandidateClient, b: CandidateClient): boolean {
  if (a.oib && b.oib && a.oib !== b.oib) return true;
  const conflict = (x: LegalForm, y: LegalForm) =>
    x === 'public_institution' && COMPANIES.includes(y);
  return conflict(a.legalForm, b.legalForm) || conflict(b.legalForm, a.legalForm);
}

function sameCentreOtherYears(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  const centresOfB = new Set([...b].map((list) => list.split(':')[0]));
  let sharedCentre = false;
  for (const list of a) {
    if (b.has(list)) return false;
    if (centresOfB.has(list.split(':')[0])) sharedCentre = true;
  }
  return sharedCentre;
}

export function scorePair(a: CandidateClient, b: CandidateClient, base: number): Candidate {
  const samePlace = !!a.place && a.place.toLowerCase() === b.place?.toLowerCase();
  const signals: MergeSignals = {
    similarity: Math.round(base * 1000) / 1000,
    samePostcode: !!a.postcode && a.postcode === b.postcode,
    samePlace,
    sameLegalForm: a.legalForm === b.legalForm,
    sameCentreOtherYears: sameCentreOtherYears(a.lists, b.lists),
  };
  const score =
    base +
    (signals.samePostcode ? BONUS.postcode : 0) +
    (signals.samePlace ? BONUS.place : 0) +
    (signals.sameLegalForm ? BONUS.legalForm : 0) +
    (signals.sameCentreOtherYears ? BONUS.centreOtherYears : 0);
  return {
    clientA: Math.min(a.id, b.id),
    clientB: Math.max(a.id, b.id),
    score: Math.round(Math.min(1, score) * 1000) / 1000,
    signals,
  };
}

/** Compare clients that share the first word of the key or the postcode. */
export function findCandidates(clients: readonly CandidateClient[]): Candidate[] {
  const minSimilarity = THRESHOLD - MAX_BONUS;
  const grams = clients.map((c) => trigrams(c.matchKey));
  const blocks = new Map<string, number[]>();
  const addToBlock = (key: string, index: number) => {
    const block = blocks.get(key);
    if (block) block.push(index);
    else blocks.set(key, [index]);
  };
  clients.forEach((c, i) => {
    addToBlock(`name:${c.matchKey.split(' ')[0]}`, i);
    if (c.postcode) addToBlock(`post:${c.postcode}`, i);
  });

  const found = new Map<string, Candidate>();
  for (const block of blocks.values()) {
    block.sort((x, y) => (grams[x]?.size ?? 0) - (grams[y]?.size ?? 0));
    for (let i = 0; i < block.length; i++) {
      const left = block[i] as number;
      const a = clients[left] as CandidateClient;
      const gramsA = grams[left] as Set<string>;
      for (let j = i + 1; j < block.length; j++) {
        const right = block[j] as number;
        const gramsB = grams[right] as Set<string>;
        // Similarity cannot exceed the size ratio, and sizes only grow from here.
        if (gramsA.size < gramsB.size * minSimilarity) break;
        const base = similarity(gramsA, gramsB);
        if (base < minSimilarity) continue;
        const b = clients[right] as CandidateClient;
        if (hardStop(a, b)) continue;
        const candidate = scorePair(a, b, base);
        if (candidate.score >= THRESHOLD) {
          found.set(`${candidate.clientA}:${candidate.clientB}`, candidate);
        }
      }
    }
  }
  return [...found.values()].sort((x, y) => y.score - x.score || x.clientA - y.clientA);
}
