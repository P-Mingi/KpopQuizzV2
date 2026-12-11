import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDb } from '@/lib/insta/fake-db';

import type { FakeDb } from '@/lib/insta/fake-db';

// The panel actions against lane A's fake database: the gate is mocked (the real one needs a session), Next's helpers are stubbed.
const state = vi.hoisted(() => ({ gate: null as unknown }));
vi.mock('./gate', () => ({ actionGate: async () => state.gate }));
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
    expect(db.tables.insta_log!).toHaveLength(0);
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
  it('only the drawn birthday template can be chosen', async () => {
    db.tables.insta_settings!.push({ id: 1, paused: false, dry_run: true, caps: { feed_per_day: 2, story_per_day: 5, min_gap_hours: 3 }, auto_types: {}, birthday_template: 'bday-2', account: {}, quota: {} });
    const base = { feedPerDay: '2', storyPerDay: '5', minGapHours: '3', dryRun: 'on' };
    const r = await actions.saveSettingsAction(IDLE, fd({ ...base, birthdayTemplate: 'bday-4' }));
    expect(r.ok).toBe(false);
    expect(r.message).toContain('bday-2');
  });
  it('refuses a source that is not wikidata or musicbrainz', async () => {
    expect((await actions.resolveDisputeAction(IDLE, fd({ idolId: '1', source: 'other' }))).ok).toBe(false);
  });
});

describe('ideas', () => {
  it('dismisses an idea', async () => {
    db.tables.insta_ideas!.push({ id: 5, source: 'yg_life_rss', source_url: 'https://yg-life.com/a', source_title: 'Title', source_date: null, status: 'new', post_id: null, created_at: new Date().toISOString() });
    const r = await actions.dismissIdeaAction(IDLE, fd({ ideaId: '5' }));
    expect(r.ok).toBe(true);
    expect(db.tables.insta_ideas![0]!.status).toBe('dismissed');
  });
  it('accepting an idea makes an article draft and goes to its page', async () => {
    db.tables.insta_ideas!.push({ id: 7, source: 'hello82_atom', source_url: 'https://hello82.com/a', source_title: 'Title', source_date: '2026-12-01T00:00:00Z', status: 'new', post_id: null, created_at: new Date().toISOString() });
    await expect(actions.acceptIdeaAction(IDLE, fd({ ideaId: '7' }))).rejects.toThrow('NEXT_REDIRECT');
    expect(db.tables.insta_posts!).toHaveLength(1);
    expect(db.tables.insta_posts![0]).toMatchObject({ post_type: 'article', status: 'draft', dedupe_key: 'article:idea:7' });
    expect(db.tables.insta_ideas![0]!.status).toBe('accepted');
  });
});

const row = (over: Record<string, unknown>): Record<string, unknown> => ({
  id: 1, site_id: 'kpop', dedupe_key: 'k', post_type: 'quiz', format: 'carousel', lane: 'feed', status: 'draft', template: null, color: null, payload: {}, numbers: {}, caption: '', hashtags: [], media: [], media_ready: false,
  publish_mode: 'api', asset_id: null, idea_id: null, slot_id: null, scheduled_at: null, rights: {}, options: {}, approved_by: null, approved_at: null, claim_token: null, attempts: 0, ...over,
});

describe('approval and the caption', () => {
  it('refuses to approve a scheduler draft whose caption is empty, with a sentence, and stores nothing', async () => {
    const quiz = { type: 'quiz', origin: { kind: 'trivia', id: 'x' }, groupSlug: 'invented', groupName: 'INVENTED', hubPath: 'kpopquiz.org/invented-quiz', color: 'pink', coverTitle: 'ONLY TRUE INVENTED FANS',
      questions: [1, 2].map((i) => ({ index: i, text: `Invented question ${i}?`, options: ['a', 'b', 'c', 'd'], source: 'Source: Wikipedia' })), answers: [1, 2].map((i) => ({ index: i, answer: 'a', source: 'Wikipedia', playerPercent: null })) };
    db.tables.insta_posts!.push(row({ payload: quiz, caption: '' }));
    const r = await actions.approveAction(IDLE, fd({ postId: '1' }));
    expect(r.ok).toBe(false);
    expect(r.message).toContain('La légende est vide');
    expect(db.tables.insta_posts![0]).toMatchObject({ status: 'draft', media_ready: false, media: [] });
  });

  it('a Story draft needs no caption: the empty caption is not a reason to refuse', async () => {
    const dle = { type: 'kpopdle', gameNo: 3, hints: { generation: '4th gen', debutYear: 2022, agency: 'Invented', position: 'Dancer', groupSize: 5 }, story: { hintIndex: 1, hintCount: 3, clueLabel: 'AGENCY', clueValue: 'Invented', nextHintAtUtc: null }, playUrl: 'bunnyverse.org/kpopdle', idolIsMinor: false };
    db.tables.insta_posts!.push(row({ post_type: 'kpopdle', format: 'story', lane: 'story', payload: dle }));
    const { checkReady } = await import('./logic');
    const ready = await checkReady(db.client as never, db.tables.insta_posts![0] as never, false);
    expect(ready.problems).toEqual([]);
  });

  it('a Kpopdle draft whose idol of the day is a minor or of unknown age can never be approved', async () => {
    const dle = { type: 'kpopdle', gameNo: 3, hints: { generation: '4th gen', debutYear: 2022, agency: 'Invented', position: 'Dancer', groupSize: 5 }, story: null, playUrl: 'bunnyverse.org/kpopdle', caption: 'x' };
    const { checkReady } = await import('./logic');
    for (const idolIsMinor of [true, null, undefined]) {
      const r = row({ post_type: 'kpopdle', format: 'single', payload: { ...dle, idolIsMinor }, caption: 'Invented day #kpopdle' });
      const ready = await checkReady(db.client as never, r as never, false);
      expect(ready.problems.length).toBeGreaterThan(0);
    }
  });

  it('a one-slide carousel goes out as a single image, a longer one stays a carousel', async () => {
    const { formatFor } = await import('./logic');
    expect(formatFor('carousel', 1)).toBe('single');
    expect(formatFor('carousel', 7)).toBe('carousel');
    expect(formatFor('story', 1)).toBe('story');
  });
});

describe('unscheduling', () => {
  it('clears a staged Meta container, so a re-approval stages the new content', async () => {
    db.tables.insta_posts!.push(row({ status: 'scheduled', scheduled_at: '2099-01-01T12:00:00.000Z', ig_container_id: 'c9', ig_child_ids: ['c7', 'c8'], attempts: 2, last_error: 'x' }));
    const r = await actions.unscheduleAction(IDLE, fd({ postId: '1' }));
    expect(r.ok).toBe(true);
    expect(db.tables.insta_posts![0]).toMatchObject({ status: 'to_approve', ig_container_id: null, ig_child_ids: [], attempts: 0, last_error: null });
  });
});

describe('explainer slides written in the panel', () => {
  it('saves the slides the owner wrote (up to 4), sends the post back to draft, and refuses a slide with no text', async () => {
    const ex = { type: 'explainer', topic: '', slides: [], source: { name: 'Invented', url: 'https://example.org/a' }, hubPath: 'kpopquiz.org', image: null, draftedBy: 'owner' };
    db.tables.insta_posts!.push(row({ post_type: 'explainer', format: 'carousel', publish_mode: 'manual', payload: ex, status: 'draft' }));
    const base = { postId: '1', topic: 'What is a comeback', caption: 'Explained in two slides #kpopexplained', template: 'news-5-explainer' };
    const bad = await actions.saveContentAction(IDLE, fd({ ...base, s1_heading: 'It starts with a schedule', s1_body: '' }));
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('Slide 1');
    const ok = await actions.saveContentAction(IDLE, fd({ ...base, s1_heading: 'It starts with a schedule', s1_body: 'The agency posts a schedule.', s1_tip: 'Watch the date.', s2_heading: 'Then the teasers', s2_body: 'Photos, then a video.', s3_heading: '', s3_body: 'ignored' }));
    expect(ok.ok).toBe(true);
    const saved = db.tables.insta_posts![0] as { status: string; payload: { slides: Array<{ heading: string; tip?: string }> } };
    expect(saved.status).toBe('draft');
    expect(saved.payload.slides.map((s) => s.heading)).toEqual(['It starts with a schedule', 'Then the teasers']);
    expect(saved.payload.slides[0]!.tip).toBe('Watch the date.');
  });
});
