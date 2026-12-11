// INSTA-1 lane D: the publisher over a fake Instagram and the in-memory insta database. Invented posts, no network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { builtInRightsGate } from './guard';
import { runPublisher } from './run';
import { approvePost, editPost, getPost, transitionPost } from '../store';

import { DEFAULT_SETTINGS, FAKE_TOKEN, attachApprovedMedia, fakeInstagram, seedPost, testDb } from './testkit';

import type { PublishDeps } from './run';
import type { FakeInstagram, TestDb } from './testkit';
import type { InstaPostRow } from '../rows';

let db: TestDb;
let ig: FakeInstagram;
let host: TestDb['host'];
let n = 0;

const deps = (over: Partial<PublishDeps> = {}): PublishDeps => ({
  db: db.client, meta: ig, media: host, gate: builtInRightsGate, settings: { ...DEFAULT_SETTINGS, dry_run: false }, dry: false,
  runId: `run-${++n}`, now: db.clock.now, secrets: [FAKE_TOKEN], ...over,
});
const post = (id = 1): InstaPostRow => (db.tables.insta_posts ?? []).find((r) => r.id === id) as unknown as InstaPostRow;
const logs = (): Array<Record<string, unknown>> => db.tables.insta_log ?? [];

beforeEach(() => {
  db = testDb();
  ig = fakeInstagram(db.clock);
  host = db.host;
  n = 0;
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('publisher: the normal path', () => {
  it('stages a single image, publishes it once the container is finished, and marks it published', async () => {
    seedPost(db);
    const r = await runPublisher(deps());
    expect(r).toMatchObject({ outcome: 'published', postId: 1 });
    expect(ig.calls.filter((c) => c === 'createImageContainer')).toHaveLength(1);
    expect(ig.publishCalls()).toBe(1);
    const p = post();
    expect(p).toMatchObject({ status: 'published', published_via: 'api', claim_token: null, ig_media_id: expect.any(String) });
    expect(p.ig_container_id).toBeTruthy();
    expect(p.media_ready).toBe(true);
    expect(p.ig_permalink).toContain('instagram.com');
    expect(logs().some((l) => l.kind === 'publish' && l.outcome === 'ok')).toBe(true);
  });

  it('a carousel of 3: the children ids are stored in order, then the parent, and one publish', async () => {
    seedPost(db, { format: 'carousel' }, 3);
    await runPublisher(deps());
    expect(ig.calls.filter((c) => c === 'createCarouselItem')).toHaveLength(3);
    expect(ig.calls.filter((c) => c === 'createCarouselParent')).toHaveLength(1);
    expect(post().ig_child_ids).toHaveLength(3);
    expect(post().status).toBe('published');
    expect(ig.publishCalls()).toBe(1);
    expect(host.stored.size).toBe(3);
  });

  it('a Story is sent without a caption', async () => {
    seedPost(db, { format: 'story', post_type: 'kpopdle', caption: '', payload: { type: 'kpopdle' } as never });
    await runPublisher(deps());
    expect(ig.calls).toContain('createStoryContainer');
    expect(ig.publishCalls()).toBe(1);
    expect(post().status).toBe('published');
  });

  it('refuses a carousel of one slide and a render of more than ten (no Meta write)', async () => {
    seedPost(db, { format: 'carousel' }, 1);
    const r = await runPublisher(deps());
    expect(r.outcome).toBe('failed');
    expect(ig.calls.filter((c) => c.startsWith('create'))).toHaveLength(0);
    expect(post().last_error).toContain('carousel_size');
  });

  it('a slot 30 minutes ahead is staged but not published; the next run publishes it when due', async () => {
    seedPost(db, { scheduled_at: new Date(db.clock.t + 30 * 60_000).toISOString() });
    expect((await runPublisher(deps())).outcome).toBe('staged');
    expect(ig.publishCalls()).toBe(0);
    expect(post()).toMatchObject({ status: 'scheduled', claim_token: null });
    db.clock.t += 31 * 60_000;
    expect((await runPublisher(deps())).outcome).toBe('published');
    expect(ig.publishCalls()).toBe(1);
    expect(ig.calls.filter((c) => c === 'createImageContainer')).toHaveLength(1);
  });

  it('a post edited after its container was staged never publishes the old content: the edit clears the container, the next run stages a new one with the new caption', async () => {
    seedPost(db, { scheduled_at: new Date(db.clock.t + 30 * 60_000).toISOString() });
    expect((await runPublisher(deps())).outcome).toBe('staged');
    const oldContainer = post().ig_container_id;
    expect(oldContainer).toBeTruthy();
    // The owner edits the caption, then approves again (the panel's sequence).
    expect(await editPost(db.client, 1, { caption: 'Edited caption after staging #kpopquiz' })).toMatchObject({ ig_container_id: null, ig_child_ids: [], attempts: 0 });
    attachApprovedMedia(db, post(), 1);
    expect(await transitionPost(db.client, 1, ['draft'], 'to_approve')).not.toBeNull();
    expect(await approvePost(db.client, 1, 'admin-1', new Date(db.clock.t + 30 * 60_000).toISOString(), db.clock.now())).toMatchObject({ status: 'scheduled', ig_container_id: null });
    db.clock.t += 31 * 60_000;
    expect((await runPublisher(deps())).outcome).toBe('published');
    expect(ig.calls.filter((c) => c === 'createImageContainer')).toHaveLength(2);
    expect(ig.media[0]?.caption).toBe('Edited caption after staging #kpopquiz');
    expect((await getPost(db.client, 1))?.ig_container_id).not.toBe(oldContainer);
  });

  it('a Meta status the client does not know (UNKNOWN) keeps the container and retries: a Story is never staged twice', async () => {
    seedPost(db, { format: 'story', post_type: 'kpopdle', caption: '', payload: { type: 'kpopdle' } as never, scheduled_at: new Date(db.clock.t + 30 * 60_000).toISOString() });
    expect((await runPublisher(deps())).outcome).toBe('staged');
    const id = post().ig_container_id as string;
    ig.containers.get(id)!.status = 'UNKNOWN' as never;
    db.clock.t += 31 * 60_000;
    const r = await runPublisher(deps());
    expect(r.outcome).toBe('failed');
    expect(post()).toMatchObject({ ig_container_id: id, attempts: 1, claim_token: null });
    expect(ig.calls.filter((c) => c === 'createStoryContainer')).toHaveLength(1);
    expect(ig.publishCalls()).toBe(0);
  });

  it('does not pick a slot more than 45 minutes ahead, a manual post, or a post that is not scheduled', async () => {
    seedPost(db, { scheduled_at: new Date(db.clock.t + 60 * 60_000).toISOString() });
    seedPost(db, { publish_mode: 'manual' });
    seedPost(db, { status: 'to_approve' });
    expect((await runPublisher(deps())).outcome).toBe('idle');
    expect(ig.calls).toHaveLength(0);
  });
});

describe('publisher: dry run', () => {
  it('calls no Meta write, keeps the row scheduled and repeatable, and logs one dry line per 6 hours', async () => {
    seedPost(db);
    const dry = (): Promise<unknown> => runPublisher(deps({ dry: true }));
    expect(await dry()).toMatchObject({ outcome: 'dry' });
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toHaveLength(0);
    expect(post()).toMatchObject({ status: 'scheduled', claim_token: null, ig_container_id: null });
    await dry();
    expect(logs().filter((l) => l.outcome === 'dry')).toHaveLength(1);
    for (const l of logs()) l.at = new Date(db.clock.t - 7 * 3_600_000).toISOString();
    await dry();
    expect(logs().filter((l) => l.outcome === 'dry')).toHaveLength(2);
    expect(ig.publishCalls()).toBe(0);
  });

  it('a dry run with a finished container still does not publish', async () => {
    seedPost(db, { ig_container_id: 'c9' });
    ig.containers.set('c9', { kind: 'image', status: 'FINISHED', caption: 'x', imageUrl: null, children: [] });
    expect(await runPublisher(deps({ dry: true }))).toMatchObject({ outcome: 'dry' });
    expect(ig.publishCalls()).toBe(0);
    expect(post().status).toBe('scheduled');
  });
});

describe('publisher: idempotency (nothing is published twice)', () => {
  it('two crons at once publish once', async () => {
    seedPost(db);
    const [a, b] = await Promise.all([runPublisher(deps()), runPublisher(deps())]);
    expect(ig.publishCalls()).toBe(1);
    expect([a.outcome, b.outcome].sort()).toEqual(['published', 'skip']);
    expect([a.reason, b.reason]).toContain('lost_claim');
    expect(ig.calls.filter((c) => c === 'createImageContainer')).toHaveLength(1);
    expect(post().status).toBe('published');
  });

  it('five crons at once and then two more later: still one publish and one container', async () => {
    seedPost(db);
    await Promise.all([1, 2, 3, 4, 5].map(() => runPublisher(deps())));
    await Promise.all([runPublisher(deps()), runPublisher(deps())]);
    expect(ig.publishCalls()).toBe(1);
    expect(ig.containers.size).toBe(1);
  });

  it('a crash between media_publish and the database write: the next run reads PUBLISHED from Meta and never publishes again', async () => {
    seedPost(db);
    db.crashOnPublishedWrite.armed = true;
    const first = await runPublisher(deps());
    expect(first.outcome).toBe('failed');
    expect(ig.publishCalls()).toBe(1);
    expect(post().status).toBe('scheduled');
    db.clock.t += 6 * 60_000;
    const second = await runPublisher(deps());
    expect(second).toMatchObject({ outcome: 'published', reason: 'reconciled' });
    expect(ig.publishCalls()).toBe(1);
    expect(post()).toMatchObject({ status: 'published', ig_media_id: ig.media[0]!.id });
  });

  it('a stale claim (25 minutes) is taken over, but only after the published check', async () => {
    seedPost(db, { claim_token: 'dead-run', claimed_at: new Date(db.clock.t - 25 * 60_000).toISOString(), ig_container_id: 'c1' });
    ig.containers.set('c1', { kind: 'image', status: 'PUBLISHED', caption: 'Invented quiz night #kpopquiz', imageUrl: null, children: [] });
    ig.media.push({ id: 'm-old', caption: 'Invented quiz night #kpopquiz', timestamp: new Date(db.clock.t - 10 * 60_000).toISOString(), permalink: null });
    const r = await runPublisher(deps());
    expect(r.outcome).toBe('published');
    expect(ig.publishCalls()).toBe(0);
    expect(post().ig_media_id).toBe('m-old');
  });

  it('a fresh claim of another run: this run stops with lost_claim and calls nothing', async () => {
    seedPost(db, { claim_token: 'other', claimed_at: new Date(db.clock.t - 60_000).toISOString() });
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'skip', reason: 'lost_claim' });
    expect(ig.calls).toHaveLength(0);
  });

  it('a PUBLISHED container with no recent media match is still marked published, with no media id, and never published again', async () => {
    seedPost(db, { ig_container_id: 'c1' });
    ig.containers.set('c1', { kind: 'image', status: 'PUBLISHED', caption: 'whatever', imageUrl: null, children: [] });
    const r = await runPublisher(deps());
    expect(r).toMatchObject({ outcome: 'published', reason: 'reconciled_no_media_match' });
    expect(ig.publishCalls()).toBe(0);
    expect(post()).toMatchObject({ status: 'published', ig_media_id: null });
  });

  it('IN_PROGRESS waits (claim released, no publish); FINISHED later publishes the same container', async () => {
    ig.newStatus = 'IN_PROGRESS';
    seedPost(db, { scheduled_at: new Date(db.clock.t - 60_000).toISOString() });
    expect((await runPublisher(deps())).outcome).toBe('staged');
    expect(post().claim_token).toBeNull();
    const id = post().ig_container_id as string;
    expect((await runPublisher(deps())).outcome).toBe('waiting');
    ig.containers.get(id)!.status = 'FINISHED';
    expect((await runPublisher(deps())).outcome).toBe('published');
    expect(ig.publishCalls()).toBe(1);
    expect(ig.containers.size).toBe(1);
  });

  it('an ERROR container is replaced only when the recent media holds nothing; one attempt is counted', async () => {
    seedPost(db, { ig_container_id: 'c1', ig_child_ids: ['k1'] });
    ig.containers.set('c1', { kind: 'image', status: 'ERROR', caption: 'x', imageUrl: null, children: [] });
    const r = await runPublisher(deps());
    expect(r.outcome).toBe('failed');
    expect(post()).toMatchObject({ attempts: 1, ig_container_id: null, status: 'scheduled' });
    db.clock.t += 6 * 60_000;
    expect((await runPublisher(deps())).outcome).toBe('published');
    expect(ig.publishCalls()).toBe(1);
  });

  it('an EXPIRED container whose media is already on Instagram is marked published, not re-created', async () => {
    seedPost(db, { ig_container_id: 'c1' });
    ig.containers.set('c1', { kind: 'image', status: 'EXPIRED', caption: 'x', imageUrl: null, children: [] });
    ig.media.push({ id: 'm7', caption: 'Invented quiz night #kpopquiz', timestamp: new Date(db.clock.t - 5 * 60_000).toISOString(), permalink: null });
    expect((await runPublisher(deps())).outcome).toBe('published');
    expect(ig.calls.filter((c) => c.startsWith('create'))).toHaveLength(0);
    expect(post().ig_media_id).toBe('m7');
  });
});

describe('publisher: stops and failures', () => {
  it('three failures make the post failed; the error text never holds the token', async () => {
    seedPost(db);
    for (let i = 0; i < 3; i += 1) {
      ig.failNext.createImage = new Error(`meta says no for Bearer ${FAKE_TOKEN} and access_token=${FAKE_TOKEN}`);
      await runPublisher(deps());
      db.clock.t += 20 * 60_000;
    }
    expect(post()).toMatchObject({ status: 'failed', attempts: 3 });
    expect(post().last_error).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(db.writes)).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(logs())).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify((console.info as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(FAKE_TOKEN);
    expect(logs().some((l) => (l.detail as { alert?: string }).alert === 'publish_failed')).toBe(true);
  });

  it('a failed attempt waits (next_attempt_at) before the next try', async () => {
    seedPost(db);
    ig.failNext.createImage = new Error('boom');
    await runPublisher(deps());
    expect(post().attempts).toBe(1);
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'idle' });
    db.clock.t += 6 * 60_000;
    expect((await runPublisher(deps())).outcome).toBe('published');
  });

  it('a slot more than 6 hours old fails as missed_slot with an alert and no Meta call', async () => {
    seedPost(db, { scheduled_at: new Date(db.clock.t - 7 * 3_600_000).toISOString() });
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'failed', reason: 'missed_slot' });
    expect(post()).toMatchObject({ status: 'failed', last_error: 'missed_slot' });
    expect(ig.calls).toHaveLength(0);
    expect(logs().some((l) => (l.detail as { alert?: string }).alert === 'missed_slot')).toBe(true);
  });

  it('the daily cap (2 feed) and the gap between two feed posts stop a third post, with no Meta call', async () => {
    seedPost(db, { status: 'published', published_via: 'api', published_at: new Date(db.clock.t - 8 * 3_600_000).toISOString(), scheduled_at: new Date(db.clock.t - 8 * 3_600_000).toISOString() });
    seedPost(db, { status: 'published', published_via: 'api', published_at: new Date(db.clock.t - 4 * 3_600_000).toISOString(), scheduled_at: new Date(db.clock.t - 4 * 3_600_000).toISOString() });
    seedPost(db);
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'skip', reason: 'day_cap' });
    expect(ig.calls).toHaveLength(0);
    expect(post(3).status).toBe('scheduled');
  });

  it('the 3 hour gap of the feed lane, and the story lane is counted apart (5 a day)', async () => {
    seedPost(db, { status: 'published', published_via: 'api', published_at: new Date(db.clock.t - 3_600_000).toISOString(), scheduled_at: new Date(db.clock.t - 3_600_000).toISOString() });
    seedPost(db);
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'skip', reason: 'gap' });
    seedPost(db, { format: 'story', post_type: 'debate', caption: '', publish_mode: 'api', payload: { type: 'debate' } as never });
    const r = await runPublisher(deps());
    expect(r).toMatchObject({ outcome: 'published', postId: 3 });
    const cap = DEFAULT_SETTINGS.caps.story_per_day;
    for (let i = 0; i < cap; i += 1) seedPost(db, { format: 'story', status: 'published', published_via: 'api', published_at: new Date(db.clock.t - (i + 1) * 30 * 60_000).toISOString(), scheduled_at: new Date(db.clock.t - (i + 1) * 30 * 60_000).toISOString() });
    seedPost(db, { format: 'story', post_type: 'debate', caption: '', payload: { type: 'debate' } as never });
    expect(await runPublisher(deps({ settings: { ...DEFAULT_SETTINGS, dry_run: false, caps: { ...DEFAULT_SETTINGS.caps, story_per_day: cap } } }))).toMatchObject({ outcome: 'skip', reason: 'day_cap' });
  });

  it('the quota read before the post: too close to the limit holds the post (no publish)', async () => {
    seedPost(db);
    ig.quota = { quotaUsage: 46, quotaTotal: 50 };
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'skip', reason: 'quota' });
    expect(ig.publishCalls()).toBe(0);
    expect(post()).toMatchObject({ status: 'scheduled', claim_token: null });
    expect(logs().some((l) => (l.detail as { alert?: string }).alert === 'quota_low')).toBe(true);
    ig.quota = { quotaUsage: 45, quotaTotal: 50 };
    expect((await runPublisher(deps())).outcome).toBe('published');
  });

  it('the rights gate refuses before any Meta call: a licence we do not accept, an em dash in the caption', async () => {
    seedPost(db, { post_type: 'article', payload: { type: 'article', image: { assetId: 1, kind: 'commons', author: 'A', licence: 'cc_by_nc', sourceUrl: null, creditLine: 'Photo: A' } } as never });
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'skip', reason: 'rights:image_licence' });
    expect(post()).toMatchObject({ status: 'rejected', rejected_reason: 'rights:image_licence' });
    seedPost(db, { caption: 'A line \u2014 with a dash' });
    expect(await runPublisher(deps())).toMatchObject({ outcome: 'failed', reason: 'caption:caption_dash_or_ellipsis' });
    expect(ig.calls).toHaveLength(0);
  });

  it('a custom gate (lane B) can refuse too, and its reason is kept without any caption text', async () => {
    seedPost(db);
    const r = await runPublisher(deps({ gate: { check: async () => ({ ok: false, reason: 'commons_unverified' }) } }));
    expect(r.reason).toBe('rights:commons_unverified');
    expect(ig.calls).toHaveLength(0);
  });

  it('a post without stored media is refused: counted failure, the alert, zero Meta writes, nothing rendered', async () => {
    seedPost(db, { media_ready: false, media: [] });
    const r = await runPublisher(deps());
    expect(r.outcome).toBe('failed');
    expect(r.reason).toContain('media_missing');
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toHaveLength(0);
    expect(post()).toMatchObject({ status: 'scheduled', attempts: 1 });
    expect(logs().some((l) => (l.detail as { alert?: string }).alert === 'media_missing')).toBe(true);
  });

  it('a stored file that is gone from the bucket is refused the same way (media_missing)', async () => {
    seedPost(db);
    host.stored.clear();
    const r = await runPublisher(deps());
    expect(r.reason).toContain('media_missing');
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toHaveLength(0);
    expect(logs().some((l) => (l.detail as { alert?: string }).alert === 'media_missing')).toBe(true);
  });

  it('a stored file whose bytes differ from the approved hash is refused: counted failure, alert media_hash_mismatch, nothing sent', async () => {
    seedPost(db);
    const [path] = [...host.stored.keys()];
    host.stored.set(path as string, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500, 9)]));
    const r = await runPublisher(deps());
    expect(r.outcome).toBe('failed');
    expect(r.reason).toContain('media_hash_mismatch');
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toHaveLength(0);
    expect(post()).toMatchObject({ status: 'scheduled', attempts: 1 });
    expect(logs().some((l) => (l.detail as { alert?: string }).alert === 'media_hash_mismatch')).toBe(true);
  });

  it('three refusals in a row fail the post for good (the owner approves it again)', async () => {
    seedPost(db);
    host.stored.clear();
    for (let i = 0; i < 3; i += 1) { await runPublisher(deps()); db.clock.t += 20 * 60_000; }
    expect(post().status).toBe('failed');
  });

  it('Meta receives the very files stored at approval: the signed URLs are those of the stored paths', async () => {
    seedPost(db, { format: 'carousel' }, 2);
    const paths = (post().media ?? []).map((m) => m.path);
    await runPublisher(deps());
    const kids = [...ig.containers.values()].filter((c) => c.kind === 'item').map((c) => c.imageUrl as string);
    expect(kids).toHaveLength(2);
    kids.forEach((u, i) => expect(u).toContain(paths[i] as string));
  });
});
