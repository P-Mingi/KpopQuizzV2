import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { duelKey, voterHash } from '@/lib/duel/token';

import { computePulse } from './compute';
import { fakeDb } from './fake-db.test-support';

const NOW = '2027-01-01T06:00:00.000Z';
const pad = (n: number): string => String(n).padStart(5, '0');
const day = (i: number): string => `2026-12-${String((i % 24) + 1).padStart(2, '0')}T10:00:00.000Z`;

function tables() {
  const quiz = (site: string, slug: string) => ({ slug, title: slug, status: 'published', group_id: 1, site_id: site, groups: { name: site === 'kpop' ? 'BTS' : 'Naruto', slug: site === 'kpop' ? 'bts' : 'naruto' } });
  const play = (i: number, site: string) => ({ id: pad(i), created_at: day(i), quiz_id: `${site}-q`, quizzes: quiz(site, `${site}-quiz`) });
  const run = (i: number, songId: string, over: Record<string, unknown> = {}) => ({ id: pad(i), created_at: day(i), is_test: false, user_agent_class: 'mobile', songs: [{ song_id: songId, kind: 'title', correct: true, ms: 2000 }], ...over });
  return {
    // 1200 kpop plays and 1500 anime ones: past one page, and the anime ones must not count anywhere.
    plays: [...Array.from({ length: 30 }, (_, i) => ({ ...play(9000 + i, 'kpop'), created_at: '2026-11-30T23:00:00.000Z' })), ...Array.from({ length: 1200 }, (_, i) => play(i, 'kpop')), ...Array.from({ length: 1500 }, (_, i) => play(5000 + i, 'anime'))],
    quizzes: [{ id: 'a', site_id: 'kpop', created_at: day(1) }, { id: 'b', site_id: 'anime', created_at: day(1) }],
    profiles: [],
    songs: [
      { id: 'dyn', title: 'Dynamite', artist_name: 'BTS', site_id: 'kpop', groups: { slug: 'bts' } },
      { id: 'op', title: 'Opening', artist_name: 'Anime', site_id: 'anime', groups: null },
      { id: 'tw', title: 'That Way', artist_name: 'KATSEYE', site_id: 'kpop', groups: { slug: 'katseye' } },
    ],
    bt_runs: [
      ...Array.from({ length: 1100 }, (_, i) => run(i, 'dyn')),
      ...Array.from({ length: 300 }, (_, i) => run(2000 + i, 'op')),
      ...Array.from({ length: 300 }, (_, i) => run(3000 + i, 'tw')),
      run(9000, 'dyn', { is_test: true }),
      run(9001, 'dyn', { user_agent_class: 'bot' }),
    ],
    duel_questions: [{ id: 'q1', group_slug: 'bts', question_type: 'songs', entity_kind: 'song', is_active: true, min_votes: 500, prompt: 'Best BTS song?' }],
    groups: [{ slug: 'bts', name: 'BTS' }],
    duel_ratings: [{ question_id: 'q1', entity_id: 'dyn', entity_name: 'Dynamite' }, { question_id: 'q1', entity_id: 'but', entity_name: 'Butter' }],
    duel_votes: [
      ...Array.from({ length: 700 }, (_, i) => ({ id: pad(i), created_at: day(i), question_id: 'q1', option_a_id: 'dyn', option_b_id: 'but', winner_id: i < 490 ? 'dyn' : 'but', voter_hash: 'fan' })),
      ...Array.from({ length: 900 }, (_, i) => ({ id: pad(1000 + i), created_at: day(i), question_id: 'q1', option_a_id: 'dyn', option_b_id: 'but', winner_id: 'but', voter_hash: voterHash(duelKey()!, 'u:team') })),
    ],
    editorial_accounts: [{ user_id: 'team' }],
    daily_debates: [],
    pulse_citations: [],
  };
}

describe('computePulse, version 2', () => {
  beforeEach(() => vi.stubEnv('DUEL_SIGNING_SECRET', 'test-only-signing-value'));
  afterEach(() => vi.unstubAllEnvs());

  it('counts kpopquiz.org only, with the team accounts and excluded songs out', async () => {
    const f = fakeDb(tables());
    const p = await computePulse(f.db, '2026-12', NOW);
    expect(p.community).toMatchObject({ plays: 1200, quizzesCreated: 1 });
    expect(p.fandom?.name).toBe('BTS');
    expect(p.mostPlayed).toEqual([{ title: 'kpop-quiz', slug: 'kpop-quiz', group: 'BTS', plays: 1200 }]);
    expect(p.speed).toEqual([{ title: 'Dynamite', artist: 'BTS', groupSlug: 'bts', ms: 2000, rate: 1, listens: 1100 }]);
    expect(p.method).toMatchObject({ answers: 1400, from: '2026-12-01', to: '2026-12-24' });
    expect(p.picks).toEqual([{ group: 'BTS', groupSlug: 'bts', title: 'Dynamite', share: 0.7, duels: 700, wins: 490, votes: 700 }]);
    expect(p.headline?.approvedId).toBeNull();
    expect(p.review?.excluded.map((s) => s.title)).toEqual(['That Way']);
    expect(JSON.stringify([p.speed, p.hard, p.picks, p.headline])).not.toMatch(/That Way|Opening|Naruto/);
  });

  it('stores the Fandoms and Quizzes figures, the previous rank from the whole previous month', async () => {
    const f = fakeDb(tables());
    const p = await computePulse(f.db, '2026-12', NOW);
    expect(p.fandoms).toEqual([{ rank: 1, name: 'BTS', slug: 'bts', plays: 1200, previousRank: 1 }]);
    expect(p.quizzes).toEqual([{ rank: 1, title: 'kpop-quiz', slug: 'kpop-quiz', group: 'BTS', groupSlug: 'bts', plays: 1200 }]);
    expect(p.totals).toEqual({ quizPlays: 1200, groupPlays: 1200 });
    const playReads = f.reads.filter((r) => r.table === 'plays' && r.range);
    expect(playReads.every((r) => r.orders.join() === 'created_at,id')).toBe(true);
    expect(playReads.length).toBeGreaterThan(2);
  });

  it('reads every long table page by page in a fixed order', async () => {
    const f = fakeDb(tables());
    await computePulse(f.db, '2026-12', NOW);
    const paged = f.reads.filter((r) => r.range);
    expect(paged.map((r) => r.table)).toEqual(expect.arrayContaining(['plays', 'duel_votes', 'songs']));
    for (const r of paged) expect(r.orders.length, r.table).toBeGreaterThan(0);
    const runs = f.reads.filter((r) => r.table === 'bt_runs');
    expect(runs.length).toBeGreaterThan(1);
    expect(runs.every((r) => r.orders[0] === 'id')).toBe(true);
    expect(runs.slice(1).every((r) => r.after !== null)).toBe(true);
  });

  it('publishes no duel pick when the team accounts cannot be recognised', async () => {
    const t = tables(); // built while a key exists, then the key goes away
    vi.stubEnv('DUEL_SIGNING_SECRET', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    t.duel_votes = t.duel_votes.filter((v) => v.voter_hash === 'fan');
    const p = await computePulse(fakeDb(t).db, '2026-12', NOW);
    expect(p.picks).toEqual([]);
    expect(p.review?.picksSkipped).toBe(true);
  });
});
