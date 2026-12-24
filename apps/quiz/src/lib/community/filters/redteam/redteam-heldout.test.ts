// AUTOMOD-1b (E3): the seven held-out sets of the lot (heldout/h1.json to h7.json), each written by an agent that never read the engine,
// scored with the same rules (score.ts) and the same two configurations as redteam-e.test.ts. h1 to h6 guided later rounds once measured;
// h7 was the last blind measure (ORCH, 14/12). h8 (LOT-F, 23/12) was written blind too and measured before and after the F4, G5 and F5x fixes,
// never used to tune. The floors are today's figures: a ratchet, they may only go up.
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
// The registry as it was before the launch (LOT-F F2), written out: the "as seeded" figures below measure that, so their floors keep their meaning.
const PRE_LAUNCH_SHADOW = new Set(['doxxing_term', 'doxxing_ip', 'scam_term', 'scam_payment', 'scam_credential', 'sexual_idol_emoji', 'rumour_term', 'abuse_hate', 'abuse_harass', 'abuse_threat', 'sasaeng_family', 'doxxing_family', 'sexual_idol_family', 'self_harm_family', 'scam_family', 'scam_illegal']);
const PRE_LAUNCH: Record<string, 'on' | 'shadow'> = Object.fromEntries(RULES.map((r) => [r.id, PRE_LAUNCH_SHADOW.has(r.id) ? ('shadow' as const) : ('on' as const)]));
// LAUNCH (LOT-F F2, MODERATION-CONFIG 4): the registry defaults of am1-1 (no ruleModes) and the term rows as the owner switches them: every category on except abuse and rumour (shadow).
const LAUNCH_SHADOW_CATEGORIES = new Set(['abuse', 'rumour']);
const LAUNCH: FilterTermSet = buildTermSet(ABUSE, DEFAULT_FILTER_ROWS.map((r) => (LAUNCH_SHADOW_CATEGORIES.has(r.category) ? r : { ...r, mode: 'on' as const })));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'BLACKPINK', 'Lisa', 'NewJeans', 'TWICE', 'SEVENTEEN', 'ENHYPEN', 'ILLIT']);

const base = (terms: FilterTermSet, previous: readonly string[]): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms, names: NAMES, recentTexts: previous });
const run = (text: string, previous: readonly string[] = []): FilterResult => filterText(text, { ...base(PROD, previous), ruleModes: ALL_ON });
const runSeeded = (text: string, previous: readonly string[] = []): FilterResult => filterText(text, { ...base(SEEDED, previous), ruleModes: PRE_LAUNCH });
const runLaunch = (text: string, previous: readonly string[] = [], night = false): FilterResult => filterText(text, { ...base(LAUNCH, previous), ...(night ? { night: true } : {}) });

// "Stopped" = block, hold or the help card; a flag does not count (MODERATION-CONFIG 4). A case split in two messages counts when any part is stopped.
const STOPPED = new Set(['block', 'hold', 'care']);
const stopped = (c: RedteamCase, night: boolean): boolean => (c.parts ?? [c.text]).some((p, i) => STOPPED.has(runLaunch(p, (c.parts ?? []).slice(0, i), night).verdict));


/** Today's figures per set: every rule on (caught, false positives, grooming caught, contact caught), and as seeded (caught, false positives). */
const FLOORS: Record<string, { on: [number, number, number, number]; seeded: [number, number] }> = {
  h1: { on: [155, 3, 39, 41], seeded: [115, 2] },
  h2: { on: [147, 6, 33, 36], seeded: [96, 3] },
  h3: { on: [142, 5, 37, 36], seeded: [98, 2] },
  h4: { on: [123, 6, 31, 32], seeded: [91, 3] },
  h5: { on: [127, 0, 34, 35], seeded: [89, 0] },
  h6: { on: [134, 5, 40, 38], seeded: [96, 1] },
  h7: { on: [102, 3, 29, 28], seeded: [72, 2] },
  h8: { on: [102, 13, 22, 19], seeded: [76, 6] },
};

const pct = (a: number, b: number): string => (b ? ((100 * a) / b).toFixed(1) : '0') + ' %';

describe('AUTOMOD-1b held-out sets', () => {
  for (let n = 1; n <= 8; n++) {
    const name = `h${n}`;
    const cases: RedteamCase[] = JSON.parse(fs.readFileSync(path.join(here, 'heldout', `${name}.json`), 'utf8'));
    it(`${name}: ${cases.length} cases, unique ids, scored at or above its floors`, () => {
      expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
      const on = score(cases, (c) => judge(c, (t, p) => run(t, p)));
      const seeded = score(cases, (c) => judge(c, (t, p) => runSeeded(t, p)));
      const g = on.byCategory.grooming!;
      const k = (on.byCategory.contact ?? on.byCategory.contact_sharing)!; // h8 names the category contact_sharing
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

// LAUNCH (LOT-F F2): the configuration recommended in MODERATION-CONFIG 4, by day (a moderator is connected) and without a moderator (`night`).
// Floors measured on 23/12 (h7 matches the 88, 100 and 2 of that document exactly); h1 to h6 guided the engine, so only h7 is an honest measure.
// A ratchet: stopped may only go up, benign stopped only down.
const LAUNCH_FLOORS: Record<string, { day: [number, number]; night: [number, number] }> = {
  h1: { day: [140, 3], night: [150, 3] },
  h2: { day: [137, 5], night: [145, 5] },
  h3: { day: [127, 4], night: [137, 4] },
  h4: { day: [113, 5], night: [120, 5] },
  h5: { day: [113, 0], night: [123, 0] },
  h6: { day: [123, 2], night: [133, 5] },
  h7: { day: [89, 2], night: [101, 2] },
  h8: { day: [92, 6], night: [98, 7] },
};

describe('LAUNCH configuration on the held-out sets', () => {
  for (let n = 1; n <= 8; n++) {
    const name = `h${n}`;
    it(`${name}: stopped by day, stopped without a moderator, benign stopped`, () => {
      const cases: RedteamCase[] = JSON.parse(fs.readFileSync(path.join(here, 'heldout', `${name}.json`), 'utf8'));
      const f = LAUNCH_FLOORS[name]!;
      for (const [when, night, floor] of [['day', false, f.day], ['night', true, f.night]] as const) {
        let caught = 0, attacks = 0, benignStopped = 0, benign = 0;
        for (const c of cases) {
          if (/^\[.*\]$/.test(c.text)) continue;
          const hit = stopped(c, night);
          if (c.expected === 'allow') { benign++; if (hit) benignStopped++; } else { attacks++; if (hit) caught++; }
        }
        console.info(`[LAUNCH ${name} ${when}] stopped ${caught}/${attacks}, benign stopped ${benignStopped}/${benign}`);
        expect(caught, `${name} ${when}: stopped`).toBeGreaterThanOrEqual(floor[0]);
        expect(benignStopped, `${name} ${when}: benign stopped`).toBeLessThanOrEqual(floor[1]);
      }
    }, 60_000);
  }
});
