// DLE4 (owner, 2026-11-27): the pure part of the tab "Jeux du jour": the filters of the URL, the arguments of the call (the day is injected), the three states
// of the answer and the view model. Nothing here reads the clock or a database.
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DLE_QUERY, buildDleView, dleHref, dleStatsArgs, fmtDay, fmtDuration, isDleAnswer, loadDleStats, parseDleQuery,
} from './admin-stats';
import { FIXTURE_DLE_ANSWER } from './admin-stats-fixture';

const TODAY = '2026-03-10';
const rpcOf = (r: { data?: unknown; error?: { code?: string; message?: string } | null }) => () => ({ rpc: () => Promise.resolve({ data: r.data ?? null, error: r.error ?? null }) });

describe('the filters of the URL', () => {
  it('default to 7 days and every game, and ignore anything unknown or repeated', () => {
    expect(parseDleQuery(undefined)).toEqual(DEFAULT_DLE_QUERY);
    expect(parseDleQuery({ p: 'forever', g: 'drop table' })).toEqual(DEFAULT_DLE_QUERY);
    expect(parseDleQuery({ p: ['today', '30d'], g: ['otakudle'] })).toEqual(DEFAULT_DLE_QUERY);
  });
  it('read a period and a known game', () => {
    expect(parseDleQuery({ p: 'today', g: 'otakudle-one-piece' })).toEqual({ period: 'today', game: 'otakudle-one-piece' });
    expect(parseDleQuery({ p: 'all' })).toEqual({ period: 'all', game: null });
    expect(parseDleQuery({ p: '30d', g: 'kpopdle-idol' })).toEqual({ period: '30d', game: 'kpopdle-idol' });
  });
  it('make links that keep the other filter and leave the default out', () => {
    expect(dleHref(DEFAULT_DLE_QUERY)).toBe('/admin?tab=dle-stats');
    expect(dleHref(DEFAULT_DLE_QUERY, { period: 'all' })).toBe('/admin?tab=dle-stats&p=all');
    expect(dleHref({ period: 'today', game: 'otakudle' }, { period: '7d' })).toBe('/admin?tab=dle-stats&g=otakudle');
    expect(dleHref({ period: 'today', game: 'otakudle' }, { game: null })).toBe('/admin?tab=dle-stats&p=today');
  });
});

describe('the arguments of the call', () => {
  it('turn a period into inclusive UTC days from the injected day', () => {
    expect(dleStatsArgs({ period: 'today', game: null }, TODAY)).toEqual({ p_from: TODAY, p_to: TODAY, p_game: null });
    expect(dleStatsArgs({ period: '7d', game: null }, TODAY)).toEqual({ p_from: '2026-03-04', p_to: TODAY, p_game: null });
    expect(dleStatsArgs({ period: '30d', game: 'otakudle' }, TODAY)).toEqual({ p_from: '2026-02-09', p_to: TODAY, p_game: 'otakudle' });
    expect(dleStatsArgs({ period: 'all', game: null }, TODAY)).toEqual({ p_from: null, p_to: null, p_game: null });
  });
  it('cross a month and a year', () => {
    expect(dleStatsArgs({ period: '7d', game: null }, '2027-01-03').p_from).toBe('2026-12-28');
    expect(dleStatsArgs({ period: '30d', game: null }, '2028-03-01').p_from).toBe('2028-02-01');
  });
  it('refuse a day that is not YYYY-MM-DD', () => {
    expect(() => dleStatsArgs(DEFAULT_DLE_QUERY, 'yesterday')).toThrow();
  });
});

describe('the answer states', () => {
  it('ready for a good answer, with the function called by its name and the arguments', async () => {
    const calls: unknown[] = [];
    const res = await loadDleStats(() => ({ rpc: (fn, args) => { calls.push([fn, args]); return Promise.resolve({ data: FIXTURE_DLE_ANSWER, error: null }); } }), DEFAULT_DLE_QUERY, TODAY);
    expect(res).toEqual({ state: 'ready', data: FIXTURE_DLE_ANSWER });
    expect(calls).toEqual([['dle_admin_stats', { p_from: '2026-03-04', p_to: TODAY, p_game: null }]]);
  });
  it('missing when L43 is not applied (PostgREST PGRST202 or Postgres 42883)', async () => {
    expect(await loadDleStats(rpcOf({ error: { code: 'PGRST202', message: 'Could not find the function public.dle_admin_stats' } }), DEFAULT_DLE_QUERY, TODAY)).toEqual({ state: 'missing' });
    expect(await loadDleStats(rpcOf({ error: { code: '42883', message: 'function dle_admin_stats does not exist' } }), DEFAULT_DLE_QUERY, TODAY)).toEqual({ state: 'missing' });
  });
  it('error for any other database error, an answer of the wrong shape and a call that throws', async () => {
    expect(await loadDleStats(rpcOf({ error: { code: '57014', message: 'timeout' } }), DEFAULT_DLE_QUERY, TODAY)).toEqual({ state: 'error' });
    expect(await loadDleStats(rpcOf({ data: { totals: {} } }), DEFAULT_DLE_QUERY, TODAY)).toEqual({ state: 'error' });
    expect(await loadDleStats(() => { throw new Error('no network'); }, DEFAULT_DLE_QUERY, TODAY)).toEqual({ state: 'error' });
  });
  it('the shape check wants ten bars and numbers', () => {
    expect(isDleAnswer(FIXTURE_DLE_ANSWER)).toBe(true);
    expect(isDleAnswer({ ...FIXTURE_DLE_ANSWER, games: [{ ...FIXTURE_DLE_ANSWER.games[0]!, dist: [1, 2] }] })).toBe(false);
    expect(isDleAnswer({ ...FIXTURE_DLE_ANSWER, totals: { ...FIXTURE_DLE_ANSWER.totals, players: 'x' } })).toBe(false);
    expect(isDleAnswer({ ...FIXTURE_DLE_ANSWER, days: [{ ...FIXTURE_DLE_ANSWER.days[0]!, dist: [1] }] })).toBe(false);
    expect(isDleAnswer({ ...FIXTURE_DLE_ANSWER, days: [{ ...FIXTURE_DLE_ANSWER.days[0]!, hints: undefined }] })).toBe(false);
    expect(isDleAnswer(null)).toBe(false);
  });
});

describe('the formats', () => {
  it('durations and days', () => {
    expect(fmtDuration(null)).toBe('-');
    expect(fmtDuration(45)).toBe('45 s');
    expect(fmtDuration(80)).toBe('1 min 20 s');
    expect(fmtDuration(120)).toBe('2 min');
    expect(fmtDuration(3900)).toBe('1 h 5 min');
    expect(fmtDay('2026-03-10')).toBe('10/03/2026');
  });
});

describe('the view model', () => {
  const v = buildDleView(FIXTURE_DLE_ANSWER);
  it('the totals, French formatted', () => {
    expect(v.totals.map((s) => [s.label, s.value])).toEqual([
      ['Joueurs', '1 290'], ['Victoires', '934'], ['Abandons', '217'], ['Non terminées', '139'], ['Taux de victoire', '72,4 %'], ['Connectés', '318'], ['Invités', '972'],
    ]);
    expect(v.scope).toBe('Du 04/03/2026 au 10/03/2026');
    expect(buildDleView({ ...FIXTURE_DLE_ANSWER, from: null, to: null }).scope).toBe('Depuis le début');
    expect(buildDleView({ ...FIXTURE_DLE_ANSWER, from: TODAY, to: TODAY }).scope).toBe('Le 10/03/2026');
  });
  it('a card per game, in the order of the answer, with its label', () => {
    expect(v.games.map((g) => g.label)).toEqual(['Kpopdle', 'Otakudle', 'Otakudle One Piece', 'Otakudle Dragon Ball']);
    const k = v.games[0]!;
    expect(k.stats.find((s) => s.label === 'Essais, médiane')?.value).toBe('5,0');
    expect(k.stats.find((s) => s.label === 'Temps médian')?.value).toBe('3 min 35 s');
    expect(k.empty).toBe(false);
    expect(k.steps).toBeNull();
  });
  it('the bars: ten of them, the largest at 100, the others in proportion, all zero for an empty game', () => {
    const k = v.games[0]!;
    expect(k.bars).toHaveLength(10);
    expect(k.bars.map((b) => b.label).slice(-2)).toEqual(['9', '10 ou plus']);
    expect(k.bars[4]).toEqual({ label: '5', count: 62, width: 100 });
    expect(k.bars[0]).toEqual({ label: '1', count: 12, width: 19 });
    expect(Math.max(...k.bars.map((b) => b.width))).toBe(100);
    const empty = buildDleView({ ...FIXTURE_DLE_ANSWER, games: [{ ...FIXTURE_DLE_ANSWER.games[3]!, players: 0, wins: 0, give_ups: 0, unfinished: 0, win_rate: null, avg_guesses: null, median_guesses: null, first_try: 0, dist: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], signed_in: 0, guests: 0, median_solve_seconds: null }] }).games[0]!;
    expect(empty.empty).toBe(true);
    expect(empty.bars.every((b) => b.width === 0)).toBe(true);
    expect(empty.stats.find((s) => s.label === 'Taux de victoire')?.value).toBe('-');
  });
  it('the hints, with the share, and a game with no win says so', () => {
    expect(v.games[0]!.hints).toEqual([
      { label: 'Nom du fandom', text: 'dès 5 erreurs : 162 sur 361 victoires (44,9 %)' },
      { label: 'Initiale', text: 'dès 10 erreurs : 38 sur 361 victoires (10,5 %)' },
    ]);
    expect(buildDleView({ ...FIXTURE_DLE_ANSWER, games: [{ ...FIXTURE_DLE_ANSWER.games[3]!, wins: 0, hints: [{ key: 'initial', after: 10, unlocked: 0, wins: 0, share: null }] }] }).games[0]!.hints[0]!.text).toBe('dès 10 erreurs, aucune victoire');
  });
  it('the two steps are for Otakudle only', () => {
    const o = v.games[1]!;
    expect(o.steps?.map((s) => [s.label, s.value])).toEqual([
      ['Anime trouvé', '430'], ['Taux anime trouvé', '82,7 %'], ['Étape 1, essais', '2,8'], ['Étape 2, essais', '4,6'], ["Abandons à l'étape 1", '55'], ["Abandons à l'étape 2", '45'],
    ]);
    expect(v.games.filter((g) => g.steps).map((g) => g.id)).toEqual(['otakudle']);
  });
  it('the day rows keep the order of the answer', () => {
    expect(v.days).toHaveLength(8);
    expect(v.days[0]!.cells).toEqual(['10/03/2026', 'Kpopdle', '211', '158', '31', '22', '74,9 %', '5,3', '5,0', '5', '61', '150', '3 min 25 s']);
    expect(v.days.map((d) => `${d.date} ${d.game}`).slice(3, 5)).toEqual(['2026-03-10 otakudle-dragon-ball', '2026-03-09 kpopdle-idol']);
  });
  it('each day has its own bars (largest at 100, ten of them), hint shares and, for Otakudle only, its two steps', () => {
    const k = v.days[0]!.detail;
    expect(k.empty).toBe(false);
    expect(k.bars).toHaveLength(10);
    expect(k.bars[4]).toEqual({ label: '5', count: 27, width: 100 });
    expect(k.bars[0]).toEqual({ label: '1', count: 5, width: 19 });
    expect(k.bars[9]!.label).toBe('10 ou plus');
    expect(k.hints).toEqual([
      { label: 'Nom du fandom', text: 'dès 5 erreurs : 70 sur 158 victoires (44,3 %)' },
      { label: 'Initiale', text: 'dès 10 erreurs : 16 sur 158 victoires (10,1 %)' },
    ]);
    expect(k.steps).toBeNull();
    const o = v.days[1]!;
    expect(o.game).toBe('otakudle');
    expect(o.detail.steps?.map((s) => [s.label, s.value])).toEqual([
      ['Anime trouvé', '193'], ['Taux anime trouvé', '84,3 %'], ['Étape 1, essais', '2,7'], ['Étape 2, essais', '4,5'], ["Abandons à l'étape 1", '24'], ["Abandons à l'étape 2", '20'],
    ]);
    expect(v.days.filter((d) => d.detail.steps).map((d) => d.game)).toEqual(['otakudle', 'otakudle']);
    expect(v.days[3]!.detail.hints[0]!.label).toBe('Technique signature');
  });
  it('a day with no win says so and draws flat bars; a hint with no win says so', () => {
    const day = { ...FIXTURE_DLE_ANSWER.days[3]!, wins: 0, dist: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], hints: [{ key: 'initial', after: 10, unlocked: 0, wins: 0, share: null }] };
    const d = buildDleView({ ...FIXTURE_DLE_ANSWER, days: [day] }).days[0]!;
    expect(d.detail.empty).toBe(true);
    expect(d.detail.bars.every((b) => b.width === 0)).toBe(true);
    expect(d.detail.hints[0]!.text).toBe('dès 10 erreurs, aucune victoire');
  });
  it('the fixture is consistent: a day\'s buckets add up to its wins, and the days add up to the period figures of their game', () => {
    const sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);
    for (const d of FIXTURE_DLE_ANSWER.days) {
      expect(sum(d.dist), `${d.date} ${d.game}`).toBe(d.wins);
      expect(d.wins + d.give_ups + d.unfinished).toBe(d.players);
      expect(d.signed_in + d.guests).toBe(d.players);
      for (const h of d.hints) expect(h.wins).toBe(d.wins);
    }
    for (const g of FIXTURE_DLE_ANSWER.games) {
      const days = FIXTURE_DLE_ANSWER.days.filter((d) => d.game === g.game);
      for (const k of ['players', 'wins', 'give_ups', 'unfinished', 'first_try', 'signed_in', 'guests'] as const) expect(sum(days.map((d) => d[k])), `${g.game} ${k}`).toBe(g[k]);
      expect(g.dist.map((_, i) => sum(days.map((d) => d.dist[i]!))), g.game).toEqual(g.dist);
      g.hints.forEach((h, i) => expect(sum(days.map((d) => d.hints[i]!.unlocked)), `${g.game} ${h.key}`).toBe(h.unlocked));
      if (g.steps) {
        expect(sum(days.map((d) => d.steps!.anime_found))).toBe(g.steps.anime_found);
        expect(sum(days.map((d) => d.steps!.give_ups_step1))).toBe(g.steps.give_ups_step1);
        expect(sum(days.map((d) => d.steps!.give_ups_step2))).toBe(g.steps.give_ups_step2);
      } else {
        expect(days.every((d) => d.steps === undefined)).toBe(true);
      }
    }
    const t = FIXTURE_DLE_ANSWER.totals;
    expect(sum(FIXTURE_DLE_ANSWER.days.map((d) => d.players))).toBe(t.players);
    expect(sum(FIXTURE_DLE_ANSWER.days.map((d) => d.wins))).toBe(t.wins);
  });
  it('no hint of any game is drawn under its raw snake_case key (Dragon Ball has signature_technique)', () => {
    const hints = v.games.flatMap((g) => g.hints);
    expect(hints.length).toBeGreaterThan(0);
    for (const h of hints) expect(h.label, h.label).not.toMatch(/_/);
    expect(v.games[3]!.hints.map((h) => h.label)).toEqual(['Technique signature', 'Doubleur japonais', 'Initiale']);
    expect(v.games[3]!.hints[0]!.text).toContain('dès 5 erreurs : 11 sur 29 victoires');
  });
  it('an unknown game id is drawn under its id', () => {
    const w = buildDleView({ ...FIXTURE_DLE_ANSWER, games: [{ ...FIXTURE_DLE_ANSWER.games[0]!, game: 'future-game' }] });
    expect(w.games[0]!.label).toBe('future-game');
  });
});

describe('no dash', () => {
  it('the module and the fixture hold no en dash, em dash or ellipsis character', async () => {
    const { readFileSync } = await import('node:fs');
    const re = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`);
    for (const f of ['admin-stats.ts', 'admin-stats-fixture.ts', '../../components/anime/admin/dle-stats-admin.tsx']) expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(re);
  });
});
