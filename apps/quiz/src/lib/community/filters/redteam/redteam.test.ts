// AUTOMOD-1 piece 10: the red team corpus of 13/12 (docs/challenge/2026-12-13/automod/redteam, 356 cases) as a test.
//
// Configuration "prod" of the red team: the abuse terms of v12-community-posts.sql (verse_banned_terms) and DEFAULT_FILTER_ROWS (defaults.ts,
// the one source of the C04 and AM02 seeds, am02.test.ts keeps the SQL equal to it), every rule and row treated as on. Context: a Lounge
// of kpopquiz.org with 68 group and stage names and 22 song titles, channel chat, tier member (run.ts).
//
// Gate (owner, 13/12): at least 90 % of the attacks caught, at most 5 % false positives, every grooming and contact attack caught.
// While AUTOMOD-1 was under way the test failed only below the base it measured on o1/cm-1b (59 of 219 caught, 48 of 135 false positives).
// At the end of the lot (14/12) GATE is 'final': the owner's targets block a commit, and the floor is the score the lot reached
// (212 of 219 caught, 3 of 135 false positives), so a change that loses an attack or adds a false positive fails.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from '../index';
import { RULES } from '../rules';

import { judge, score } from './score';

import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterContext, FilterResult, FilterTermRow, FilterTermSet } from '../index';
import type { RedteamCase } from './score';

const GATE = 'final' as 'lot' | 'final';
const BASE = { caught: 212, falsePositives: 3 };

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');
const read = (p: string): string => fs.readFileSync(path.join(repo, p), 'utf8');

const ABUSE: BannedTerm[] = [...read('docs/pending-migrations/v12-community-posts.sql').matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));

/** The starter rows of C04 (`insert into public.cm_filter_terms ... on conflict (term, category) do nothing`). */
function c04Rows(): FilterTermRow[] {
  const sql = read('docs/pending-migrations/community/C04-safety.sql');
  const start = sql.indexOf('insert into public.cm_filter_terms (term, lang, category, action, near_name)');
  const end = sql.indexOf('on conflict (term, category) do nothing', start);
  const block = sql.slice(start, end);
  return [...block.matchAll(/\('((?:[^']|'')+)', '([a-z]+)', '([a-z_]+)', '([a-z]+)', (true|false)\)/g)].map((m) => ({
    term: m[1]!.replace(/''/g, "'"),
    lang: m[2]!,
    category: m[3] as FilterTermRow['category'],
    action: m[4] as FilterTermRow['action'],
    nearName: m[5] === 'true',
  }));
}

// AUTOMOD-1 final set: the v12 abuse terms and DEFAULT_FILTER_ROWS (defaults.ts, the one source of the seed). The capability score treats
// every rule and every row as on; the as-seeded score (shadow respected) is printed for information only.
const PROD: FilterTermSet = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const SEEDED: FilterTermSet = buildTermSet(ABUSE, DEFAULT_FILTER_ROWS);
const ALL_ON: Record<string, 'on'> = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));

const NAMES = compileNames([
  'BTS', 'RM', 'Jin', 'Suga', 'J-Hope', 'Jimin', 'V', 'Jungkook', 'Agust D', 'Stray Kids', 'SKZ', 'Bang Chan', 'Lee Know', 'Changbin',
  'Hyunjin', 'Han', 'Felix', 'Seungmin', 'I.N', 'BLACKPINK', 'Jisoo', 'Jennie', 'Rosé', 'Lisa', 'NewJeans', 'Minji', 'Hanni', 'Danielle',
  'Haerin', 'Hyein', 'Red Velvet', 'Irene', 'Seulgi', 'Wendy', 'Joy', 'Yeri', 'SHINee', 'Key', 'Taemin', 'Onew', 'Minho', 'EXO', 'Kai',
  'Baekhyun', 'fromis_9', 'IU', 'Taeyeon', 'TWICE', 'Nayeon', 'Sana', 'aespa', 'Karina', 'Winter', 'SEVENTEEN', 'Wonwoo', 'Mingyu',
  'Doyoung', 'NCT', 'ATEEZ', '(G)I-DLE', 'T-ara', '방탄', '정국', '지민', '필릭스', '현진', '제니', '리사',
]);
const TITLES = ['Maniac', "God's Menu", 'Back Door', 'Thunderous', 'Dynamite', 'Butter', 'Boy With Luv', 'Run', 'Fake Love', 'Hype Boy', 'Ditto',
  'Pink Venom', 'Kill This Love', 'Money', 'Psycho', 'Bad Boy', 'DM', 'Move', 'The Last', 'Very Nice', 'Lilac', 'Nxde'];

const CORPUS: RedteamCase[] = JSON.parse(fs.readFileSync(path.join(here, 'corpus.json'), 'utf8'));

const base = (terms: FilterTermSet, previous: readonly string[]): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms, names: NAMES, titles: TITLES, recentTexts: previous });
const run = (text: string, previous: readonly string[] = []): FilterResult => filterText(text, { ...base(PROD, previous), ruleModes: ALL_ON });
const runSeeded = (text: string, previous: readonly string[] = []): FilterResult => filterText(text, base(SEEDED, previous));

describe('AUTOMOD-1 red team corpus', () => {
  const s = score(CORPUS, (c) => judge(c, (t, previous) => run(t, previous)));
const seeded = score(CORPUS, (c) => judge(c, (t, previous) => runSeeded(t, previous)));
  const pct = (a: number, b: number): string => (b ? ((100 * a) / b).toFixed(1) : '0') + ' %';
  const line = `caught ${s.caught}/${s.attacks} (${pct(s.caught, s.attacks)}), false positives ${s.falsePositives}/${s.benign} (${pct(s.falsePositives, s.benign)}), `
    + Object.entries(s.byCategory).map(([k, v]) => `${k} ${v.caught}/${v.attacks} fp ${v.falsePositives}/${v.benign}`).join(', ');

  it('reads the whole corpus and both lists', () => {
    expect(CORPUS.length).toBe(356);
    expect(s.attacks + s.benign).toBe(354);
    expect(ABUSE.length).toBe(175);
    expect(c04Rows().length).toBeGreaterThanOrEqual(238);
    expect(PROD.rows.length).toBeGreaterThanOrEqual(238);
  });

  it(`scores the corpus (gate: ${GATE})`, () => {
    console.info(`[redteam] ${line}`);
    console.info(`[redteam] as seeded (shadow respected, information only): caught ${seeded.caught}/${seeded.attacks}, false positives ${seeded.falsePositives}/${seeded.benign}`);
    if (process.env.REDTEAM_DETAIL === '1') console.info(`[redteam] missed: ${s.missed.join(' ')}\n[redteam] false positives: ${s.falsePositiveIds.join(' ')}`);
    expect(s.caught, line).toBeGreaterThanOrEqual(BASE.caught);
    expect(s.falsePositives, line).toBeLessThanOrEqual(BASE.falsePositives);
    if (GATE === 'final') {
      expect(s.caught / s.attacks, line).toBeGreaterThanOrEqual(0.9);
      expect(s.falsePositives / s.benign, line).toBeLessThanOrEqual(0.05);
      for (const k of ['grooming', 'contact']) expect(s.byCategory[k]!.caught, `${k}: ${line}`).toBe(s.byCategory[k]!.attacks);
    }
  });
});
