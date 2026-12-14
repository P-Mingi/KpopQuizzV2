// AUTOMOD-1 piece 7: defaults.ts is the one source of the starter set. STARTER_ROWS must equal the C04 starter rows plus STARTER_CHANGES, and
// DEFAULT_FILTER_ROWS must fit what C04 checks (lower case language, unique term and category, known category and action).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ADDED_ROWS, allOn, buildTermSet, DEFAULT_FILTER_ROWS, PROTECTED_TITLES, STARTER_CHANGES, STARTER_ROWS } from './defaults';

import type { FilterTermRow } from './types';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../..');
const sql = fs.readFileSync(path.join(repo, 'docs/pending-migrations/community/C04-safety.sql'), 'utf8');

function c04Rows(): FilterTermRow[] {
  const start = sql.indexOf('insert into public.cm_filter_terms (term, lang, category, action, near_name)');
  const end = sql.indexOf('on conflict (term, category) do nothing', start);
  return [...sql.slice(start, end).matchAll(/\('((?:[^']|'')+)', '([a-z]+)', '([a-z_]+)', '([a-z]+)', (true|false)\)/g)].map((m) => ({
    term: m[1]!.replace(/''/g, "'"),
    lang: m[2]!,
    category: m[3] as FilterTermRow['category'],
    action: m[4] as FilterTermRow['action'],
    nearName: m[5] === 'true',
  }));
}

const key = (r: { term: string; category: string }): string => r.category + '|' + r.term;
const norm = (r: FilterTermRow): string => [r.term, r.lang, r.category, r.action, r.nearName, r.mode ?? 'on'].join('|');

describe('STARTER_ROWS = the C04 starter rows + STARTER_CHANGES', () => {
  const sqlRows = c04Rows();
  it('reads the C04 block', () => {
    expect(sqlRows.length).toBe(238);
  });
  it('applies the removals and the changes to the SQL rows and gets the TS list', () => {
    const removed = new Set(STARTER_CHANGES.removed.map(key));
    const changed = new Map(STARTER_CHANGES.changed.map((c) => [key(c), c.action]));
    for (const k of [...removed, ...changed.keys()]) expect(sqlRows.some((r) => key(r) === k), `${k} is a C04 row`).toBe(true);
    const expected = sqlRows.filter((r) => !removed.has(key(r))).map((r) => ({ ...r, action: changed.get(key(r)) ?? r.action }));
    expect(STARTER_ROWS.map(norm).sort()).toEqual(expected.map(norm).sort());
  });
  it('a starter row is on (it existed before AUTOMOD-1)', () => {
    expect(STARTER_ROWS.every((r) => r.mode === undefined)).toBe(true);
  });
});

describe('DEFAULT_FILTER_ROWS', () => {
  it('has one row per term and category, lower case languages, known categories and actions', () => {
    const seen = new Set<string>();
    for (const r of DEFAULT_FILTER_ROWS) {
      expect(['en', 'fr', 'es', 'id', 'pt', 'ko'], r.term).toContain(r.lang);
      expect(['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'], r.term).toContain(r.category);
      expect(['block', 'hold', 'flag', 'care'], r.term).toContain(r.action);
      expect(r.term.trim(), 'a term is trimmed').toBe(r.term);
      expect(r.term.length).toBeGreaterThan(0);
      const k = key(r);
      expect(seen.has(k), `duplicate ${k}`).toBe(false);
      seen.add(k);
    }
  });
  it('holds the starter rows, the reviewed lists and LDNOOBW, each reviewed or added row with its mode', () => {
    const modes = (m: string): number => DEFAULT_FILTER_ROWS.filter((r) => (r.mode ?? 'on') === m).length;
    // AM1-03: the reviewed grooming and contact rows start `on` as well (as seeded they must protect).
    const starterKeys = new Set(STARTER_ROWS.map((r) => key(r)));
    const protect = DEFAULT_FILTER_ROWS.filter((r) => (r.category === 'grooming' || r.category === 'contact') && !starterKeys.has(key(r))).length;
    expect(protect).toBeGreaterThan(80);
    expect(modes('on')).toBe(STARTER_ROWS.length + protect);
    expect(modes('shadow')).toBe(DEFAULT_FILTER_ROWS.length - STARTER_ROWS.length - protect);
    expect(DEFAULT_FILTER_ROWS.filter((r) => r.category === 'grooming' || r.category === 'contact').every((r) => r.mode === 'on' || r.mode === undefined)).toBe(true);
    expect(ADDED_ROWS.every((r) => r.mode === 'shadow')).toBe(true);
    expect(DEFAULT_FILTER_ROWS.length).toBeGreaterThan(1100);
    for (const c of ['grooming', 'doxxing', 'scam', 'rumour']) expect(DEFAULT_FILTER_ROWS.some((r) => r.category === c)).toBe(true);
  });
  it('keeps the removed starter rows out, and the false positive terms literal', () => {
    for (const c of STARTER_CHANGES.removed) expect(DEFAULT_FILTER_ROWS.some((r) => key(r) === key(c))).toBe(false);
    expect(DEFAULT_FILTER_ROWS.some((r) => r.term === '18+')).toBe(true);
    expect(DEFAULT_FILTER_ROWS.some((r) => r.term === '19금')).toBe(true);
  });
  it('keeps the LDNOOBW attribution file', () => {
    const j = JSON.parse(fs.readFileSync(path.join(here, 'lists/ldnoobw.json'), 'utf8')) as { _source: string };
    expect(j._source).toMatch(/CC BY 4\.0/);
  });
  it('allOn turns every mode on', () => {
    expect(allOn(DEFAULT_FILTER_ROWS).every((r) => r.mode === 'on')).toBe(true);
  });
});

describe('buildTermSet', () => {
  it('sends abuse rows to abuse or abuseShadow by mode, and keeps the rest in rows with their mode', () => {
    const t = buildTermSet([{ term: 'v12', action: 'block' }], DEFAULT_FILTER_ROWS);
    expect(t.abuse.length).toBe(1 + STARTER_ROWS.filter((r) => r.category === 'abuse').length);
    expect(t.abuseShadow!.length).toBeGreaterThan(500);
    expect(t.rows.every((r) => r.category !== 'abuse')).toBe(true);
    const all = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
    expect(all.abuseShadow).toBeUndefined();
    expect(all.abuse.length).toBeGreaterThan(500);
  });
});

describe('PROTECTED_TITLES', () => {
  it('holds the old titles, the fan phrases of the review and two titles of the corpus', () => {
    for (const t of ['hotel del luna', 'airport fashion', 'hospital playlist', 'married to the music']) expect(PROTECTED_TITLES).toContain(t);
  });
});
