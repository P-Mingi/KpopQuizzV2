// INSTA-1 lane D: the insights cron logic over a fake Instagram and the in-memory insta database. Read only on Meta; no network.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FAKE_TOKEN, fakeInstagram, makeClock, seedPost, testDb } from '../publish/testkit';

import { dueBlock, runInsights } from './run';

import type { FakeInstagram, TestDb } from '../publish/testkit';
import type { InsightsDeps } from './run';

let db: TestDb;
let ig: FakeInstagram;
const NOW = '2026-12-20T12:00:00.000Z';
const ago = (ms: number): string => new Date(Date.parse(NOW) - ms).toISOString();
const H = 3_600_000;
const deps = (over: Partial<InsightsDeps> = {}): InsightsDeps => ({ db: db.client, meta: ig, runId: 'ins-1', now: db.clock.now, secrets: [FAKE_TOKEN], tokenSetOnEnv: null, ...over });
const settings = () => (db.tables.insta_settings as Array<Record<string, unknown>>)[0]!;
const alerts = () => (db.tables.insta_log ?? []).filter((l) => (l.detail as { alert?: string }).alert).map((l) => (l.detail as { alert: string }).alert);
const pub = (over: Record<string, unknown>) => seedPost(db, { status: 'published', published_via: 'api', ig_media_id: 'm1', ...over } as never);

beforeEach(() => {
  db = testDb({}, makeClock(NOW));
  ig = fakeInstagram(db.clock);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

describe('account, token and quota', () => {
  it('reads the account (also the token check), the quota and the day insights; keeps a 14 day follower history', async () => {
    const r = await runInsights(deps({ tokenSetOnEnv: '2026-12-10' }));
    expect(r).toMatchObject({ tokenOk: true, alert: null });
    expect(settings()).toMatchObject({ token_ok: true, token_checked_at: NOW });
    const acc = settings().account as { followers: number; followers_history: Array<{ day: string }>; insights: Record<string, number> };
    expect(acc.followers).toBe(120);
    expect(acc.followers_history).toEqual([{ day: '2026-12-20', followers: 120 }]);
    expect(acc.insights).toMatchObject({ reach: 1, views: 2, profile_links_taps: 3 });
    expect(settings().quota).toMatchObject({ usage: 0, total: 50 });
    await runInsights(deps({ tokenSetOnEnv: '2026-12-10' }));
    expect((settings().account as { followers_history: unknown[] }).followers_history).toHaveLength(1);
  });

  it('never writes to Meta', async () => {
    pub({ published_at: ago(30 * H) });
    await runInsights(deps());
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toEqual([]);
  });

  it('a failed account read means token_ok false, an alert, and no post is read', async () => {
    ig.account_.ok = false;
    pub({ published_at: ago(30 * H) });
    const r = await runInsights(deps({ tokenSetOnEnv: '2026-12-10' }));
    expect(r).toMatchObject({ tokenOk: false, postsRead: 0, alert: 'token_check_failed' });
    expect(settings().token_ok).toBe(false);
    expect(alerts()).toContain('token_check_failed');
    expect(ig.calls).not.toContain('mediaInsights');
  });

  it('the token age alert from day 45, once a day, with the date from the settings first and the environment second', async () => {
    expect((await runInsights(deps({ tokenSetOnEnv: '2026-11-01' }))).alert).toBe('token_age_45');
    await runInsights(deps({ tokenSetOnEnv: '2026-11-01', runId: 'ins-2' }));
    expect(alerts().filter((a) => a === 'token_age_45')).toHaveLength(1);
    settings().token_set_on = '2026-12-15';
    expect((await runInsights(deps({ tokenSetOnEnv: '2026-11-01' }))).alert).toBeNull();
    settings().token_set_on = '2026-10-01';
    expect((await runInsights(deps())).alert).toBe('token_expired');
  });

  it('no date at all raises token_date_missing', async () => {
    expect((await runInsights(deps())).alert).toBe('token_date_missing');
  });

  it('no token or secret reaches the journal when Meta echoes it', async () => {
    ig.account = async () => { throw new Error(`rejected Bearer ${FAKE_TOKEN} access_token=${FAKE_TOKEN}`); };
    await runInsights(deps());
    expect(JSON.stringify(db.tables.insta_log)).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(db.writes)).not.toContain(FAKE_TOKEN);
  });
});

describe('post insights', () => {
  it('feed: h24 after a day, d7 after a week, each kept; an empty answer stays null, never 0', async () => {
    pub({ published_at: ago(26 * H) });
    await runInsights(deps());
    const p = () => db.tables.insta_posts![0]!.insights as { h24?: Record<string, number | null>; d7?: unknown };
    expect(p().h24).toMatchObject({ views: null, reach: 10, read_at: NOW });
    expect(p().d7).toBeUndefined();
    await runInsights(deps());
    expect(ig.calls.filter((c) => c === 'mediaInsights')).toHaveLength(1);
    db.tables.insta_posts![0]!.published_at = ago(8 * 24 * H);
    await runInsights(deps());
    expect(p().d7).toBeDefined();
    expect(p().h24).toBeDefined();
  });

  it('Stories are read at +20 h (before they vanish at 24 h), never after, with the Story metrics', async () => {
    pub({ format: 'story', lane: 'story', published_at: ago(21 * H) });
    pub({ format: 'story', lane: 'story', ig_media_id: 'm2', published_at: ago(30 * H) });
    await runInsights(deps());
    expect(ig.calls.filter((c) => c === 'mediaInsights')).toHaveLength(1);
    expect(Object.keys((db.tables.insta_posts![0]!.insights as { h24: object }).h24)).toEqual(expect.arrayContaining(['reach', 'replies', 'navigation']));
    expect(db.tables.insta_posts![1]!.insights).toEqual({});
  });

  it('only posts the API published, with a media id, and not too fresh', async () => {
    pub({ published_at: ago(2 * H) });
    pub({ published_via: 'hand' as never, published_at: ago(30 * H), ig_media_id: 'm3' });
    pub({ published_at: ago(30 * H), ig_media_id: null });
    await runInsights(deps());
    expect(ig.calls).not.toContain('mediaInsights');
  });

  it('a post whose read fails is logged and the others go on; at most 10 per run', async () => {
    for (let i = 0; i < 12; i += 1) pub({ published_at: ago(30 * H), ig_media_id: `m${i}` });
    let n = 0;
    ig.mediaInsights = async (_id, metrics) => { n += 1; if (n === 2) throw new Error('boom'); return metrics.map((m) => ({ name: m, value: 1 })); };
    const r = await runInsights(deps());
    expect(n).toBe(10);
    expect(r).toMatchObject({ postsRead: 9, postsFailed: 1 });
  });

  it('dueBlock picks the right block', () => {
    const now = new Date(NOW);
    const at = (h: number, lane: 'feed' | 'story', insights: Record<string, unknown> = {}) => dueBlock({ lane, published_at: ago(h * H), insights }, now);
    expect(at(10, 'feed')).toBeNull();
    expect(at(25, 'feed')).toBe('h24');
    expect(at(25, 'feed', { h24: {} })).toBeNull();
    expect(at(24 * 8, 'feed', { h24: {} })).toBe('d7');
    expect(at(24 * 8, 'feed')).toBe('d7');
    expect(at(21, 'story')).toBe('h24');
    expect(at(24 * 40, 'feed')).toBeNull();
    expect(at(25, 'story')).toBeNull();
    expect(dueBlock({ lane: 'feed', published_at: null, insights: {} }, now)).toBeNull();
  });
});

describe('retention', () => {
  it('deletes journal lines older than 180 days and clears insights of posts older than 2 years', async () => {
    db.tables.insta_log = [{ id: 901, at: ago(181 * 24 * H), kind: 'publish', outcome: 'ok', detail: {} }, { id: 902, at: ago(10 * 24 * H), kind: 'publish', outcome: 'ok', detail: {} }];
    pub({ published_at: ago(800 * 24 * H), insights_at: ago(731 * 24 * H), insights: { d7: { reach: 1 } }, ig_media_id: 'old' });
    pub({ published_at: ago(40 * 24 * H), insights_at: ago(10 * 24 * H), insights: { d7: { reach: 2 } }, ig_media_id: 'new' });
    await runInsights(deps());
    expect(db.tables.insta_log!.some((l) => l.id === 901)).toBe(false);
    expect(db.tables.insta_log!.some((l) => l.id === 902)).toBe(true);
    expect(db.tables.insta_posts![0]!.insights).toEqual({});
    expect(db.tables.insta_posts![1]!.insights).toEqual({ d7: { reach: 2 } });
  });
});
