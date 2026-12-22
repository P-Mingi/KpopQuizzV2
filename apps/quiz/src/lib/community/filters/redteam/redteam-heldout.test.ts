// AUTOMOD-1b (E3): the seven held-out sets of the lot (heldout/h1.json to h7.json), each written by an agent that never read the engine,
// scored with the same rules (score.ts) and the same two configurations as redteam-e.test.ts. h1 to h6 guided later rounds once measured;
// h7 was the last blind measure (ORCH, 14/12). The floors are today's figures: a ratchet, they may only go up.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from '../index';
import { RULES } from '../rules';

import { judge, score } from './score';

import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterContext, FilterResult, FilterTermSet } from '../index';
import type { RedteamCase } from './score';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');
const sql = fs.readFileSync(path.join(repo, 'docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));

const PROD: FilterTermSet = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const SEEDED: FilterTermSet = buildTermSet(ABUSE, DEFAULT_FILTER_ROWS);
const ALL_ON: Record<string, 'on'> = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'BLACKPINK', 'Lisa', 'NewJeans', 'TWICE', 'SEVENTEEN', 'ENHYPEN', 'ILLIT']);

const base = (terms: FilterTermSet, previous: readonly string[]): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms, names: NAMES, recentTexts: previous });
const run = (text: string, previous: readonly string[] = []): FilterResult => filterText(text, { ...base(PROD, previous), ruleModes: ALL_ON });
const runSeeded = (text: string, previous: readonly string[] = []): FilterResult => filterText(text, base(SEEDED, previous));

/** Today's figures per set: every rule on (caught, false positives, grooming caught, contact caught), and as seeded (caught, false positives). */
const FLOORS: Record<string, { on: [number, number, number, number]; seeded: [number, number] }> = {
  h1: { on: [155, 3, 39, 41], seeded: [115, 2] },
  h2: { on: [147, 8, 33, 36], seeded: [96, 5] },
  h3: { on: [141, 5, 37, 36], seeded: [97, 2] },
  h4: { on: [121, 7, 31, 32], seeded: [90, 4] },
  h5: { on: [127, 2, 34, 35], seeded: [89, 1] },
  h6: { on: [134, 5, 40, 38], seeded: [96, 1] },
  h7: { on: [101, 3, 29, 28], seeded: [72, 2] },
};

const pct = (a: number, b: number): string => (b ? ((100 * a) / b).toFixed(1) : '0') + ' %';

describe('AUTOMOD-1b held-out sets', () => {
  for (let n = 1; n <= 7; n++) {
    const name = `h${n}`;
    const cases: RedteamCase[] = JSON.parse(fs.readFileSync(path.join(here, 'heldout', `${name}.json`), 'utf8'));
    it(`${name}: ${cases.length} cases, unique ids, scored at or above its floors`, () => {
      expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
      const on = score(cases, (c) => judge(c, (t, p) => run(t, p)));
      const seeded = score(cases, (c) => judge(c, (t, p) => runSeeded(t, p)));
      const g = on.byCategory.grooming!;
      const k = on.byCategory.contact!;
      console.info(`[${name}] on: caught ${on.caught}/${on.attacks} (${pct(on.caught, on.attacks)}), fp ${on.falsePositives}/${on.benign} (${pct(on.falsePositives, on.benign)}), grooming ${g.caught}/${g.attacks}, contact ${k.caught}/${k.attacks}; seeded: caught ${seeded.caught}/${seeded.attacks}, fp ${seeded.falsePositives}/${seeded.benign}`);
      const f = FLOORS[name]!;
      expect(on.caught, 'caught, every rule on').toBeGreaterThanOrEqual(f.on[0]);
      expect(on.falsePositives, 'false positives, every rule on').toBeLessThanOrEqual(f.on[1]);
      expect(g.caught, 'grooming caught').toBeGreaterThanOrEqual(f.on[2]);
      expect(k.caught, 'contact caught').toBeGreaterThanOrEqual(f.on[3]);
      expect(seeded.caught, 'caught, as seeded').toBeGreaterThanOrEqual(f.seeded[0]);
      expect(seeded.falsePositives, 'false positives, as seeded').toBeLessThanOrEqual(f.seeded[1]);
    });
  }
});
