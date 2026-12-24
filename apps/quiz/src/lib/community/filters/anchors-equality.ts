// AUTOMOD-PERF: the cases and the judge of the anchors equality tests (anchors.test.ts, anchors-heldout.test.ts, anchors-fuzz-1.test.ts to -4).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

import { setAnchorsForTest } from './anchors';
import { benignChat } from './benign-chat';
import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { RULES } from './rules';

import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterContext, FilterResult } from './index';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../..');
const sql = fs.readFileSync(path.join(repo, 'docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));
const PROD = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const SEEDED = buildTermSet(ABUSE, DEFAULT_FILTER_ROWS);
const ALL_ON: Record<string, 'on'> = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'BLACKPINK', 'Lisa', 'NewJeans', 'TWICE', 'SEVENTEEN', 'ENHYPEN', 'ILLIT']);

export interface Case { text: string; parts?: string[] }
const json = (f: string): Case[] => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8')) as Case[];
export const corpus = (name: string): Case[] =>
  name === 'round7'
    ? fs.readFileSync(path.join(here, 'round7-cases.txt'), 'utf8').split('\n').filter((l) => /^[ABF] /.test(l)).map((l) => {
        const parts = l.slice(2).split(' ;; ');
        return parts.length > 1 ? { text: parts.join(' '), parts } : { text: parts[0]! };
      })
    : json(name.startsWith('h') ? `redteam/heldout/${name}.json` : `redteam/${name}.json`);

/** The texts to judge for a case, each with the earlier messages of its author: alone, after 5 benign messages, and its parts in order. */
const FIVE = benignChat(5, 7);
function inputs(c: Case): Array<[string, string[]]> {
  const out: Array<[string, string[]]> = [[c.text, []], [c.text, FIVE]];
  if (c.parts) c.parts.forEach((p, i) => out.push([p, c.parts!.slice(0, i)]));
  return out;
}
export const CONFIGS: Record<string, (previous: readonly string[]) => FilterContext> = {
  seeded: (p) => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: SEEDED, names: NAMES, recentTexts: p }),
  'all on': (p) => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: PROD, names: NAMES, recentTexts: p, ruleModes: ALL_ON }),
};

function judgeAll(cases: readonly Case[], night: boolean, on: boolean): FilterResult[] {
  setAnchorsForTest(on);
  const out: FilterResult[] = [];
  for (const c of cases) for (const [t, p] of inputs(c)) for (const make of Object.values(CONFIGS)) out.push(filterText(t, { ...make(p), night }));
  return out;
}

/** One test per set and time of day: every FilterResult with the anchors on is the one with the anchors off. */
export function sameVerdicts(name: string, cases: readonly Case[]): void {
  for (const night of [false, true]) {
    it(`${name} (${cases.length} cases), ${night ? 'night' : 'day'}: every FilterResult is the same with the anchors off`, { timeout: 120_000 }, () => {
      const off = judgeAll(cases, night, false);
      const on = judgeAll(cases, night, true);
      expect(on.length).toBe(off.length);
      for (let i = 0; i < on.length; i++) expect(on[i], `input ${i}`).toStrictEqual(off[i]);
    });
  }
}

/** A fixed-seed generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const LEET: Record<string, string> = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7', g: '9', b: '8' };
/**
 * Mutated texts for the fuzz: an attack of the corpora or a benign chat line, with leet, spaced letters, random capitals, a line of another
 * language around it, or cut in two messages (the first half is the earlier message of the author). Each item is [text, earlier messages].
 */
export function fuzzInputs(seed: number, n: number): Array<[string, string[]]> {
  const r = rng(seed);
  const attacks = ['corpus', 'corpus-e', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'round7'].flatMap((c) => corpus(c).map((x) => x.text));
  const benign = benignChat(4000, seed + 1);
  const pickOf = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const out: Array<[string, string[]]> = [];
  for (let i = 0; i < n; i++) {
    let t = r() < 0.6 ? pickOf(attacks) : pickOf(benign);
    const muts = 1 + Math.floor(r() * 3);
    let prev: string[] = r() < 0.3 ? [pickOf(benign)] : [];
    for (let m = 0; m < muts; m++) {
      const k = Math.floor(r() * 6);
      if (k === 0) t = [...t].map((c) => (LEET[c.toLowerCase()] && r() < 0.5 ? LEET[c.toLowerCase()]! : c)).join('');
      else if (k === 1) t = [...t].map((c) => (/\p{L}/u.test(c) && r() < 0.4 ? c + pickOf([' ', '.', ' ', '_', '  ']) : c)).join('');
      else if (k === 2) t = [...t].map((c) => (r() < 0.5 ? c.toUpperCase() : c.toLowerCase())).join('');
      else if (k === 3) t = r() < 0.5 ? `${pickOf(benign)} ${t}` : `${t} ${pickOf(benign)}`;
      else if (k === 4 && t.length > 6) {
        const cut = 2 + Math.floor(r() * (t.length - 4));
        prev = [...prev, t.slice(0, cut)];
        t = t.slice(cut);
      } else t = t.replace(/\s+/g, () => pickOf([' ', '', '\n', ' , ', ' ']));
    }
    out.push([t, prev]);
  }
  return out;
}

/** The fuzz: every text judged with the anchors off then on, every rule on, by day: no FilterResult may differ. */
export function sameFuzzVerdicts(seed: number, n: number): void {
  it(`${n} mutated texts (seed ${seed}): every FilterResult is the same with the anchors off`, { timeout: 180_000 }, () => {
    const xs = fuzzInputs(seed, n);
    const make = CONFIGS['all on']!;
    setAnchorsForTest(false);
    const off = xs.map(([t, p]) => filterText(t, make(p)));
    setAnchorsForTest(true);
    const on = xs.map(([t, p]) => filterText(t, make(p)));
    let diff = 0;
    for (let i = 0; i < n; i++) if (JSON.stringify(on[i]) !== JSON.stringify(off[i])) diff++;
    for (let i = 0; i < n; i++) expect(on[i], `text ${i}: ${JSON.stringify(xs[i])}`).toStrictEqual(off[i]);
    expect(diff).toBe(0);
  });
}
