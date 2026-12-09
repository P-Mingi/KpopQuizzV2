import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDb } from '@/lib/insta/fake-db';

import type { FakeDb } from '@/lib/insta/fake-db';

// The panel actions against lane A's fake database: the gate is mocked (the real one needs a session), Next's helpers are stubbed.
const state = vi.hoisted(() => ({ gate: null as unknown }));
vi.mock('./gate', () => ({ actionGate: async () => state.gate, pageGate: async () => ({ adminId: 'a' }), routeGate: async () => state.gate }));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => { throw Object.assign(new Error('NEXT_REDIRECT'), { digest: `NEXT_REDIRECT;${to}` }); },
  unstable_rethrow: (e: unknown) => { if (e instanceof Error && e.message === 'NEXT_REDIRECT') throw e; },
}));

import * as actions from './actions';

const fd = (o: Record<string, string>): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const IDLE = { ok: false, message: '' };
let db: FakeDb;

beforeEach(() => {
  db = fakeDb({ insta_posts: [], insta_ideas: [], insta_log: [], insta_settings: [], insta_slots: [], insta_assets: [] });
  state.gate = { ok: true, adminId: 'admin-1', db: db.client };
});

describe('gate', () => {
  it('refuses every action with the gate message and touches nothing', async () => {
    state.gate = { ok: false, message: 'Le panneau Instagram est désactivé.' };
    const r = await actions.rejectAction(IDLE, fd({ postId: '1' }));
    expect(r.ok).toBe(false);
    expect(r.message).toContain('désactivé');
    expect(db.tables.insta_log).toHaveLength(0);
  });
});

describe('input checks', () => {
  it('refuses a missing post id', async () => {
    expect((await actions.rejectAction(IDLE, fd({}))).ok).toBe(false);
    expect((await actions.approveAction(IDLE, fd({ postId: 'abc' }))).ok).toBe(false);
  });
  it('requires the confirmation box for "Publier maintenant"', async () => {
    const r = await actions.publishNowAction(IDLE, fd({ postId: '1' }));
    expect(r.ok).toBe(false);
    expect(r.message).toContain('confirmer');
  });
  it('refuses a permalink that is not instagram.com over https', async () => {
    expect((await actions.markHandAction(IDLE, fd({ postId: '1', permalink: 'https://evil.example/p/1' }))).ok).toBe(false);
    expect((await actions.markHandAction(IDLE, fd({ postId: '1', permalink: 'http://www.instagram.com/p/1' }))).ok).toBe(false);
  });
  it('refuses caps above Meta limits and a bad slot', async () => {
    expect((await actions.saveSettingsAction(IDLE, fd({ feedPerDay: '3', storyPerDay: '1', minGapHours: '4', birthdayTemplate: 'bday-2' }))).ok).toBe(false);
    expect((await actions.saveSlotAction(IDLE, fd({ weekday: '9', timeUtc: '12:00', lane: 'feed' }))).ok).toBe(false);
    expect((await actions.saveSlotAction(IDLE, fd({ weekday: '2', timeUtc: '25:00', lane: 'feed' }))).ok).toBe(false);
  });
  it('refuses a source that is not wikidata or musicbrainz', async () => {
    expect((await actions.resolveDisputeAction(IDLE, fd({ idolId: '1', source: 'other' }))).ok).toBe(false);
  });
});

describe('ideas', () => {
  it('dismisses an idea', async () => {
    db.tables.insta_ideas.push({ id: 5, source: 'yg_life_rss', source_url: 'https://yg-life.com/a', source_title: 'Title', source_date: null, status: 'new', post_id: null, created_at: new Date().toISOString() });
    const r = await actions.dismissIdeaAction(IDLE, fd({ ideaId: '5' }));
    expect(r.ok).toBe(true);
    expect(db.tables.insta_ideas[0]!.status).toBe('dismissed');
  });
  it('accepting an idea makes an article draft and goes to its page', async () => {
    db.tables.insta_ideas.push({ id: 7, source: 'hello82_atom', source_url: 'https://hello82.com/a', source_title: 'Title', source_date: '2026-12-01T00:00:00Z', status: 'new', post_id: null, created_at: new Date().toISOString() });
    await expect(actions.acceptIdeaAction(IDLE, fd({ ideaId: '7' }))).rejects.toThrow('NEXT_REDIRECT');
    expect(db.tables.insta_posts).toHaveLength(1);
    expect(db.tables.insta_posts[0]).toMatchObject({ post_type: 'article', status: 'draft', dedupe_key: 'article:idea:7' });
    expect(db.tables.insta_ideas[0]!.status).toBe('accepted');
  });
});
