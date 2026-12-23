// COMMUNITY-V2 CM-1: the notice to the launcher of a played challenge, and the data of the My challenges page.
import { describe, expect, it } from 'vitest';

import { buildResults, buildSent, challengeNoticeTitle, dayLabel, launcherOf, notifyChallengeLauncher, serviceStore } from './challenges';

import type { NoticeSource, NoticeStore, PlayedChallenge } from './challenges';

const LAUNCHER = '11111111-1111-4111-8111-111111111111';
const PLAYER = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2026-12-23T12:00:00Z');

function fakeStore(o: { blocked?: boolean; team?: boolean; socialOff?: boolean } = {}): NoticeStore & { calls: { user: string; groupKey: string; source: NoticeSource }[] } {
  const calls: { user: string; groupKey: string; source: NoticeSource }[] = [];
  return {
    calls,
    blockedEitherWay: async () => o.blocked === true,
    isTeam: async () => o.team === true,
    socialOff: async () => o.socialOff === true,
    upsert: async (user, groupKey, source) => { calls.push({ user, groupKey, source }); },
  };
}
const play = (o: Partial<PlayedChallenge> = {}): PlayedChallenge => ({ battleId: 'b1', resultId: 'r1', challengerHash: `user:${LAUNCHER}`, playerId: PLAYER, score: 9, total: 10, ...o });

describe('notifyChallengeLauncher', () => {
  it('tells the launcher once, with the score and no name', async () => {
    const store = fakeStore();
    expect(await notifyChallengeLauncher(play(), { store, flagOn: true, now: () => NOW })).toBe('sent');
    expect(store.calls).toHaveLength(1);
    expect(store.calls[0]).toEqual({ user: LAUNCHER, groupKey: 'challenge:b1', source: { ref: 'result:r1', score: 9, total: 10, at: NOW.toISOString() } });
    expect(challengeNoticeTitle([store.calls[0]!.source])).toBe('Someone played your challenge: 9/10.');
  });
  it('a guest player is enough to notify (no name is needed)', async () => {
    const store = fakeStore();
    expect(await notifyChallengeLauncher(play({ playerId: null }), { store, flagOn: true })).toBe('sent');
  });
  it('never for self play', async () => {
    const store = fakeStore();
    expect(await notifyChallengeLauncher(play({ playerId: LAUNCHER }), { store, flagOn: true })).toBe('self');
    expect(store.calls).toHaveLength(0);
  });
  it('never when the launcher muted or blocked the player (or the reverse)', async () => {
    const store = fakeStore({ blocked: true });
    expect(await notifyChallengeLauncher(play(), { store, flagOn: true })).toBe('blocked');
    expect(store.calls).toHaveLength(0);
  });
  it('nothing for a guest launcher, a Team account, or Social switched off', async () => {
    for (const [o, hash, want] of [[{}, 'a1b2c3d4e5f60718', 'guest_launcher'], [{ team: true }, `user:${LAUNCHER}`, 'not_notifiable'], [{ socialOff: true }, `user:${LAUNCHER}`, 'prefs_off']] as const) {
      const store = fakeStore(o);
      expect(await notifyChallengeLauncher(play({ challengerHash: hash }), { store, flagOn: true })).toBe(want);
      expect(store.calls).toHaveLength(0);
    }
  });
  it('nothing when the community flag is off, and the store is never touched', async () => {
    const store = fakeStore();
    expect(await notifyChallengeLauncher(play(), { store, flagOn: false })).toBe('off');
    expect(store.calls).toHaveLength(0);
  });
  it('the flag defaults to NET_COMMUNITY (off here)', async () => {
    const store = fakeStore();
    expect(await notifyChallengeLauncher(play(), { store })).toBe('off');
  });
});

describe('challengeNoticeTitle', () => {
  const s = (ref: string, score: number): NoticeSource => ({ ref, score, total: 10, at: NOW.toISOString() });
  it('groups unread plays and names the best score', () => {
    expect(challengeNoticeTitle([s('a', 6), s('b', 9), s('c', 7)])).toBe('Your challenge was played 3 times. Best: 9/10.');
  });
  it('the same play twice counts once', () => {
    expect(challengeNoticeTitle([s('a', 6), s('a', 6)])).toBe('Someone played your challenge: 6/10.');
  });
});

describe('launcherOf', () => {
  it('reads a signed-in challenger only', () => {
    expect(launcherOf(`user:${LAUNCHER}`)).toBe(LAUNCHER);
    expect(launcherOf('user:not-a-uuid')).toBeNull();
    expect(launcherOf('0123456789abcdef')).toBeNull();
    expect(launcherOf(null)).toBeNull();
  });
});

describe('My challenges data', () => {
  const quiz = { id: 'q1', title: 'Stray Kids title tracks', slug: 'stray-kids-title-tracks', quiz_type: 'multiple_choice' as const };
  const quizzes = new Map([['q1', quiz]]);
  const qs = Array.from({ length: 10 }, (_, i) => ({ i }));
  const battle = (id: string, score: number, ageH: number) => ({ id, quiz_id: 'q1', challenger_score: score, created_at: new Date(NOW.getTime() - ageH * 3600_000).toISOString(), questions: qs });
  const sign = (id: string): string => `sig-${id}`;

  it('counts only plays that exist, never your own, and gives the best reply', () => {
    const rows = buildSent({
      battles: [battle('b1', 8, 2), battle('b2', 7, 3)], me: LAUNCHER, now: NOW, origin: 'https://example.test', sign,
      plays: [{ battle_id: 'b1', score: 6, user_id: PLAYER }, { battle_id: 'b1', score: 9, user_id: null }, { battle_id: 'b1', score: 10, user_id: LAUNCHER }],
      quizzes,
    });
    expect(rows[0]).toMatchObject({ title: 'Beat my 8/10', meta: 'Stray Kids title tracks · best reply 9/10', status: { label: '2 plays', tone: 'done' }, link: 'https://example.test/q/stray-kids-title-tracks?c=b1.sig-b1' });
    expect(rows[1]).toMatchObject({ title: 'Beat my 7/10', meta: 'Stray Kids title tracks', status: { label: 'Waiting', tone: 'y' } });
  });
  it('an expired challenge with no play says so and has no link to send', () => {
    const [r] = buildSent({ battles: [battle('b3', 5, 60)], plays: [], quizzes, me: LAUNCHER, now: NOW, origin: 'https://example.test', sign });
    expect(r).toMatchObject({ status: { label: 'Expired', tone: 'todo' }, link: null });
  });
  it('skips a battle with no score or no quiz instead of inventing one', () => {
    const rows = buildSent({ battles: [{ ...battle('b4', 1, 1), challenger_score: null }, { ...battle('b5', 1, 1), quiz_id: null }], plays: [], quizzes, me: LAUNCHER, now: NOW, origin: 'x', sign });
    expect(rows).toEqual([]);
  });
  it('results: won on a tie, lost below, dated', () => {
    const rows = buildResults({
      now: NOW, quizzes,
      battles: new Map([['b1', { id: 'b1', challenger_score: 7, quiz_id: 'q1' }], ['b2', { id: 'b2', challenger_score: 7, quiz_id: 'q1' }]]),
      plays: [
        { id: 'p1', battle_id: 'b1', score: 7, per_question: null, created_at: '2026-12-22T10:00:00Z' },
        { id: 'p2', battle_id: 'b2', score: 5, per_question: null, created_at: '2026-12-18T10:00:00Z' },
        { id: 'p3', battle_id: 'gone', score: 5, per_question: null, created_at: '2026-12-18T10:00:00Z' },
      ],
    });
    expect(rows.map((r) => r.status)).toEqual([{ label: 'Won 7-7', tone: 'done' }, { label: 'Lost 5-7', tone: 'todo' }]);
    expect(rows[0]!.meta).toBe('Stray Kids title tracks · Yesterday');
    expect(rows[1]!.meta).toBe('Stray Kids title tracks · Fri');
  });
  it('results: your own challenge played signed in is not a result', () => {
    const rows = buildResults({
      now: NOW, quizzes, me: LAUNCHER,
      battles: new Map([['b1', { id: 'b1', challenger_score: 7, quiz_id: 'q1', challenger_hash: `user:${LAUNCHER}` }], ['b2', { id: 'b2', challenger_score: 7, quiz_id: 'q1', challenger_hash: 'anon:x' }]]),
      plays: [
        { id: 'p1', battle_id: 'b1', score: 9, per_question: null, created_at: '2026-12-22T10:00:00Z' },
        { id: 'p2', battle_id: 'b2', score: 9, per_question: null, created_at: '2026-12-22T10:00:00Z' },
      ],
    });
    expect(rows.map((r) => r.id)).toEqual(['p2']);
  });
  it('a failed read of blocks or of the notice settings sends no notice (fails closed)', async () => {
    const failing = { from: () => { const q: Record<string, unknown> = {}; for (const k of ['select', 'or', 'eq', 'limit']) q[k] = () => q; q.maybeSingle = async () => ({ data: null, error: { message: 'down' } }); q.then = (r: (v: unknown) => unknown) => r({ data: null, error: { message: 'down' } }); return q; } };
    const store = serviceStore(failing as never);
    expect(await store.blockedEitherWay(LAUNCHER, '22222222-2222-4222-8222-222222222222')).toBe(true);
    expect(await store.socialOff(LAUNCHER)).toBe(true);
  });
  it('dayLabel', () => {
    expect(dayLabel('2026-12-23T01:00:00Z', NOW)).toBe('Today');
    expect(dayLabel('2026-12-01T01:00:00Z', NOW)).toBe('1 Dec');
    expect(dayLabel('garbage', NOW)).toBe('');
  });
});
