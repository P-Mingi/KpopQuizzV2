import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ABUSE_SEED } from './abuse-seed';
import { DEFAULT_FILTER_ROWS } from './defaults';
import { SELF_HARM_SEED, assembleNight, assembleRuleModes, assembleTerms, dropFilterCache, loadFilterData, useFilterReader } from './load';
import { DEFAULT_NIGHT_WINDOW } from './night';
import { filterText } from './engine';

type Res = { data: unknown[] | null; error: { message: string } | null };

/** A fake service-role client: `tables` maps a table name to its answer, or to a function of the selected columns. */
function fakeDb(tables: Record<string, Res | ((cols: string) => Res)>): { from: (t: string) => unknown } {
  return {
    from: (t: string) => ({
      select: (cols: string) => {
        const q = { order: () => q, eq: () => q, range: () => Promise.resolve((() => { const r = tables[t]; return typeof r === 'function' ? r(cols) : r ?? { data: [], error: null }; })()) };
        return q;
      },
    }),
  };
}

let db: { from: (t: string) => unknown };
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => db }));

const down: Res = { data: null, error: { message: 'relation does not exist' } };

describe('assembleTerms', () => {
  it('uses the embedded abuse list when verse_banned_terms is unreadable or empty', () => {
    expect(assembleTerms(null, []).abuse).toEqual(ABUSE_SEED);
    expect(assembleTerms([], []).abuse).toEqual(ABUSE_SEED);
  });

  it('uses the database abuse list when there is one, and adds the abuse rows of cm_filter_terms', () => {
    const t = assembleTerms([{ term: 'idiotface', action: 'block' }], [
      { term: 'jerkwad', lang: 'en', category: 'abuse', action: 'flag', near_name: false },
      { term: 'doofus', lang: 'en', category: 'abuse', action: 'block', near_name: false, mode: 'on' },
    ]);
    expect(t.abuse).toEqual([{ term: 'idiotface', action: 'block' }, { term: 'jerkwad', action: 'flag' }, { term: 'doofus', action: 'block' }]);
    expect(t.abuseShadow).toBeUndefined();
  });

  it('drops off rows, keeps shadow rows with their mode, routes shadow abuse rows to abuseShadow', () => {
    const t = assembleTerms(null, [
      { term: 'a1', lang: 'en', category: 'contact', action: 'block', near_name: false, mode: 'off' },
      { term: 'a2', lang: 'en', category: 'grooming', action: 'hold', near_name: false, mode: 'shadow' },
      { term: 'a3', lang: 'en', category: 'scam', action: 'flag', near_name: true },
      { term: 'a4', lang: 'en', category: 'abuse', action: 'block', near_name: false, mode: 'shadow' },
      { term: 'a5', lang: 'en', category: 'abuse', action: 'block', near_name: false, mode: 'off' },
      { term: 'a6', lang: 'en', category: 'abuse', action: 'flag', near_name: false, mode: 'shadow' },
    ]);
    expect(t.rows).toEqual([
      { term: 'a2', lang: 'en', category: 'grooming', action: 'hold', nearName: false, mode: 'shadow' },
      { term: 'a3', lang: 'en', category: 'scam', action: 'flag', nearName: true },
    ]);
    expect(t.abuseShadow).toEqual([{ term: 'a4', action: 'block' }, { term: 'a6', action: 'flag' }]);
    expect(t.abuse).toEqual(ABUSE_SEED);
  });

  it('an unreadable cm_filter_terms is the launch seed rows', () => {
    expect(assembleTerms([{ term: 'x', action: 'block' }], null).rows).toBe(DEFAULT_FILTER_ROWS);
  });
});

describe('AM1-09 the self-harm help card fails closed, as abuse does', () => {
  const care = (terms: Parameters<typeof filterText>[1]['terms']): ReturnType<typeof filterText> =>
    filterText('i want to die', { site: 'kpop', channel: 'chat', tier: 'member', terms, names: [] });

  it('the self-harm seed is the self-harm rows of the launch seed, in the six languages of the list', () => {
    expect(SELF_HARM_SEED.length).toBeGreaterThan(30);
    expect(SELF_HARM_SEED.every((r) => r.category === 'self_harm' && r.action === 'care')).toBe(true);
    expect(new Set(SELF_HARM_SEED.map((r) => r.lang))).toEqual(new Set(['en', 'fr', 'es', 'id', 'pt', 'ko']));
  });

  it('an empty cm_filter_terms keeps the self-harm rows, so the help card still shows', () => {
    const t = assembleTerms(null, []);
    expect(t.rows).toEqual(SELF_HARM_SEED);
    const r = care(t);
    expect(r.verdict).toBe('care');
    expect(r.care).toBe(true);
  });

  it('an unreadable cm_filter_terms keeps them too (the launch seed rows)', () => {
    const r = care(assembleTerms(null, null));
    expect(r.verdict).toBe('care');
    expect(r.care).toBe(true);
  });

  it('a table that has rows is read as it is: an owner who emptied a category keeps that choice, and no seed row is added', () => {
    const t = assembleTerms(null, [{ term: 'hotel', lang: 'en', category: 'sasaeng', action: 'hold', near_name: true }]);
    expect(t.rows).toEqual([{ term: 'hotel', lang: 'en', category: 'sasaeng', action: 'hold', nearName: true }]);
  });

  it('through the loader: an empty table and a failed read both give the help card', async () => {
    useFilterReader(null);
    for (const cm_filter_terms of [{ data: [], error: null } as Res, down]) {
      dropFilterCache();
      db = fakeDb({ verse_banned_terms: down, cm_filter_terms, cm_automod_rules: down, cm_automod_settings: down });
      const d = await loadFilterData();
      expect(care(d.terms).verdict).toBe('care');
      expect(d.terms.abuse).toEqual(ABUSE_SEED);
    }
  });
});

describe('assembleRuleModes and assembleNight', () => {
  it('keeps the three modes and ignores anything else', () => {
    expect(assembleRuleModes([{ id: 'a', mode: 'on' }, { id: 'b', mode: 'shadow' }, { id: 'c', mode: 'off' }, { id: 'd', mode: 'maybe' }, { id: 'e', mode: null }])).toEqual({ a: 'on', b: 'shadow', c: 'off' });
    expect(assembleRuleModes(null)).toEqual({});
  });
  it('reads the night window, a bad one is the default', () => {
    expect(assembleNight({ day_start: '09:00', day_end: '23:00', tz: 'Europe/Paris' })).toEqual({ day_start: '09:00', day_end: '23:00', tz: 'Europe/Paris' });
    expect(assembleNight(null)).toBe(DEFAULT_NIGHT_WINDOW);
    expect(assembleNight({ day_start: 'late' })).toBe(DEFAULT_NIGHT_WINDOW);
  });
});

describe('loadFilterData', () => {
  beforeEach(() => { useFilterReader(null); dropFilterCache(); });
  afterEach(() => { useFilterReader(null); });

  it('reads modes, rule overrides and the night window', async () => {
    db = fakeDb({
      verse_banned_terms: { data: [{ term: 'idiotface', action: 'block' }], error: null },
      cm_filter_terms: { data: [{ term: 'dating', lang: 'en', category: 'private_life', action: 'hold', near_name: true, mode: 'shadow' }], error: null },
      cm_automod_rules: { data: [{ id: 'abuse_term', mode: 'shadow' }], error: null },
      cm_automod_settings: { data: [{ key: 'night', value: { day_start: '07:00', day_end: '23:00', tz: 'Europe/Paris' } }], error: null },
    });
    const d = await loadFilterData();
    expect(d.terms.abuse).toEqual([{ term: 'idiotface', action: 'block' }]);
    expect(d.terms.rows).toEqual([{ term: 'dating', lang: 'en', category: 'private_life', action: 'hold', nearName: true, mode: 'shadow' }]);
    expect(d.ruleModes).toEqual({ abuse_term: 'shadow' });
    expect(d.night).toEqual({ day_start: '07:00', day_end: '23:00', tz: 'Europe/Paris' });
  });

  it('the abuse list is the embedded one when verse_banned_terms cannot be read', async () => {
    db = fakeDb({ verse_banned_terms: down, cm_filter_terms: { data: [], error: null } });
    const d = await loadFilterData();
    expect(d.terms.abuse).toEqual(ABUSE_SEED);
    expect(d.terms.abuse.length).toBeGreaterThan(150);
  });

  it('before AM01 (no mode column, no automod tables) it behaves as before, with the embedded abuse list', async () => {
    db = fakeDb({
      verse_banned_terms: { data: [{ term: 'idiotface', action: 'block' }], error: null },
      cm_filter_terms: (cols) => (cols.includes('mode') ? down : { data: [{ term: 'hotel', lang: 'EN', category: 'sasaeng', action: 'hold', near_name: true }], error: null }),
      cm_automod_rules: down,
      cm_automod_settings: down,
    });
    const d = await loadFilterData();
    expect(d.terms.rows).toEqual([{ term: 'hotel', lang: 'EN', category: 'sasaeng', action: 'hold', nearName: true }]);
    expect(d.ruleModes).toEqual({});
    expect(d.night).toBe(DEFAULT_NIGHT_WINDOW);
  });

  it('with cm_filter_terms missing altogether the launch seed rows stand and abuse still filters', async () => {
    db = fakeDb({ verse_banned_terms: down, cm_filter_terms: down, cm_automod_rules: down, cm_automod_settings: down });
    const d = await loadFilterData();
    expect(d.terms.rows).toBe(DEFAULT_FILTER_ROWS);
    expect(d.terms.abuse).toEqual(ABUSE_SEED);
  });

  it('is cached for 60 seconds', async () => {
    db = fakeDb({ verse_banned_terms: { data: [{ term: 'one', action: 'block' }], error: null } });
    const a = await loadFilterData();
    db = fakeDb({ verse_banned_terms: { data: [{ term: 'two', action: 'block' }], error: null } });
    expect(await loadFilterData()).toBe(a);
    dropFilterCache();
    expect((await loadFilterData()).terms.abuse).toEqual([{ term: 'two', action: 'block' }]);
  });
});
