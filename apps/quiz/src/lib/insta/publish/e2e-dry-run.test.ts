// INSTA-1 lane D, extended by the integration: the dry run from end to end, on a fake Instagram and the in-memory insta database.
//   scheduler (Sunday) -> draft with an empty caption -> approval refused -> the owner writes the caption -> approval renders the slides ONCE with the
//   real renderer (lane C compose + lane B templates) and stores them with their hash -> publisher in dry run (nothing leaves) -> publisher for real
//   on a fake Meta (it sends the stored files) -> "published"; the same run launched twice in parallel publishes once.
// Also: re-editing an approved post sends it back to draft and clears its media; a stored file that changed or went missing is never sent.
// Invented data, no network, no real database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runScheduler } from '../schedule/run';
import { checkReady } from '@/app/(site)/admin/insta/logic';

import { approvePost, editPost, getPost, listPosts, patchPost, transitionPost } from '../store';

import { builtInRightsGate } from './guard';
import { runPublisher } from './run';
import { storeApprovedMedia } from './store-media';
import { DEFAULT_SETTINGS, FAKE_TOKEN, fakeInstagram, makeClock, seedSlots, testDb } from './testkit';
import { slideRenderer } from './wire';

import type { PlanSources } from '../schedule/types';
import type { PublishDeps } from './run';

const pool = (slug: string) => ({
  origin: { kind: 'trivia' as const, id: slug }, groupSlug: slug, groupName: slug.toUpperCase(),
  candidates: Array.from({ length: 6 }, (_, i) => ({ text: `Invented ${slug} question ${i}?`, options: ['one', 'two', 'three', 'four'], answer: 'one', source: 'Wikipedia, Billboard' })),
});
const sources: PlanSources = {
  quizPools: async () => [pool('aaa'), pool('bbb'), pool('ccc')],
  kpopdleDay: async (date) => ({ date, gameNo: 7, adult: true, hints: { generation: '4th Gen', debutYear: 2021, agency: 'Invented Records', position: 'Dancer', groupSize: 5 } }),
  birthdays: async () => [],
  topGroupSlugs: async () => ['aaa'],
  debateQuestions: async () => [{ id: '1', question: 'Invented debate?', a: 'Side A', b: 'Side B' }, { id: '2', question: 'Another debate?', a: 'A', b: 'B' }],
  acceptedIdeas: async () => [],
};

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

describe('dry run, end to end', () => {
  it('scheduler, draft, caption, approval (stored assets), dry run, publication on the fake Meta, published; twice in parallel publishes once', async () => {
    const clock = makeClock('2026-12-13T18:00:00.000Z'); // Sunday evening: the scheduler runs
    const db = testDb({}, clock);
    seedSlots(db);
    const ig = fakeInstagram(clock);
    const host = db.host;
    const renderer = slideRenderer(db.client);
    let n = 0;
    const deps = (over: Partial<PublishDeps> = {}): PublishDeps => ({
      db: db.client, meta: ig, media: host, gate: builtInRightsGate, settings: { ...DEFAULT_SETTINGS, dry_run: true }, dry: true, runId: `run-${++n}`, now: clock.now, secrets: [FAKE_TOKEN], ...over,
    });
    /** What the panel does at "Approuver": render once, store with the hash, move to approved. */
    const approve = async (id: number): Promise<void> => {
      const p = (await getPost(db.client, id))!;
      const media = await storeApprovedMedia(host, p, await renderer.jpegs(p));
      expect(await patchPost(db.client, id, ['draft'], { media, media_ready: true })).not.toBeNull();
      expect(await transitionPost(db.client, id, ['draft'], 'to_approve')).not.toBeNull();
      expect(await approvePost(db.client, id, 'admin-1', p.scheduled_at as string, clock.now())).toMatchObject({ status: 'scheduled' });
    };

    // 1. The scheduler fills the next week with drafts.
    const plan = await runScheduler({ db: db.client, sources, now: clock.now, runId: 'sched' });
    expect(plan.created).toBeGreaterThan(10);
    const drafts = await listPosts(db.client, { status: ['draft'], limit: 500 });
    expect(drafts.length).toBe(plan.created);
    const quiz = drafts.find((p) => p.post_type === 'quiz')!;
    const hint = drafts.find((p) => p.post_type === 'kpopdle' && p.format === 'story')!;
    const debate = drafts.find((p) => p.post_type === 'debate')!;
    expect(quiz.scheduled_at).toBe('2026-12-15T12:00:00.000Z');
    expect(debate.publish_mode).toBe('manual');
    expect(quiz.caption).toBe('');
    expect((quiz.payload as unknown as { questions: Array<{ options: unknown[] }> }).questions.every((q) => q.options.length === 4)).toBe(true);
    expect((hint.payload as unknown as { idolIsMinor: unknown }).idolIsMinor).toBe(false);

    // 2. The draft has an empty caption: the approval is refused with a sentence. A Story needs no caption.
    const refused = await checkReady(db.client, quiz, false);
    expect(refused.problems.some((m) => m.startsWith('La légende est vide'))).toBe(true);
    expect((await checkReady(db.client, hint, false)).problems).toEqual([]);

    // 3. The owner writes the caption (the panel's "Enregistrer"): the post stays a draft, the approval is possible.
    expect(await editPost(db.client, quiz.id, { caption: 'Invented quiz night for the fans', hashtags: ['#kpopquiz'] })).toMatchObject({ status: 'draft', media_ready: false });
    const ready = await checkReady(db.client, (await getPost(db.client, quiz.id))!, false);
    expect(ready.problems).toEqual([]);
    expect(ready.slides).toHaveLength(7);

    // 4. "Approuver": the slides are rendered ONCE (real fonts, real templates) and stored with their SHA-256.
    for (const id of [quiz.id, hint.id]) await approve(id);
    const stored = (await getPost(db.client, quiz.id))!;
    expect(stored.media).toHaveLength(7);
    expect(stored.media.every((m) => /^[0-9a-f]{64}$/.test(m.sha256 ?? '') && host.stored.has(m.path))).toBe(true);
    expect(stored.media_ready).toBe(true);
    expect((await getPost(db.client, hint.id))!.media[0]).toMatchObject({ height: 1920 });
    const fileBytes = stored.media.map((m) => host.stored.get(m.path)!.toString('hex'));

    // 5. Tuesday, 10 minutes before the quiz slot. The dry run: the Story slot (05:00) has passed, the quiz is within 45 minutes.
    clock.t = Date.parse('2026-12-15T11:50:00.000Z');
    const dryRuns = await Promise.all([runPublisher(deps()), runPublisher(deps())]);
    expect(dryRuns.map((r) => r.outcome).sort()).toEqual(['dry', 'skip']);
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toEqual([]);
    expect((await getPost(db.client, quiz.id))!.status).toBe('scheduled');
    expect(db.tables.insta_log!.filter((l) => l.outcome === 'dry')).toHaveLength(1);
    // The 05:00 Story approved on Sunday is almost 7 hours old on Tuesday at 11:50: it is failed as missed, never published late.
    expect(await getPost(db.client, hint.id)).toMatchObject({ status: 'failed', last_error: 'missed_slot' });

    // 6. Dry run off (both switches): the same cron, twice in parallel, at the slot.
    clock.t = Date.parse('2026-12-15T12:00:30.000Z');
    const live = { settings: { ...DEFAULT_SETTINGS, dry_run: false }, dry: false };
    const runs = await Promise.all([runPublisher(deps(live)), runPublisher(deps(live))]);
    expect(ig.publishCalls()).toBe(1);
    expect(runs.map((r) => r.outcome).sort()).toEqual(['published', 'skip']);
    const published = (await getPost(db.client, quiz.id))!;
    expect(published).toMatchObject({ status: 'published', published_via: 'api', claim_token: null });
    expect(published.ig_media_id).toBe(ig.media[0]!.id);
    expect(ig.media[0]!.caption).toBe('Invented quiz night for the fans\n\n#kpopquiz');
    const parent = ig.containers.get(published.ig_container_id as string)!;
    expect(parent.children).toHaveLength(7);
    // Meta received the very files stored at approval, in order, and nothing was rendered again.
    const sent = parent.children.map((c) => ig.containers.get(c)!.imageUrl as string);
    stored.media.forEach((m, i) => expect(sent[i]).toContain(m.path));
    expect(stored.media.map((m) => host.stored.get(m.path)!.toString('hex'))).toEqual(fileBytes);
    expect((await getPost(db.client, quiz.id))!.media).toEqual(stored.media);

    // 7. Later runs, in parallel again: nothing more goes out. The debate Story (by hand) was never touched.
    clock.t += 20 * 60_000;
    await Promise.all([runPublisher(deps(live)), runPublisher(deps(live)), runPublisher(deps(live))]);
    expect(ig.publishCalls()).toBe(1);
    expect(ig.calls.filter((c) => c === 'createCarouselParent')).toHaveLength(1);
    expect((await getPost(db.client, debate.id))!.status).toBe('draft');
  }, 120000);

  it('re-editing an approved post clears its approval and its stored media; what changed after approval is never sent', async () => {
    const clock = makeClock('2026-12-13T18:00:00.000Z');
    const db = testDb({}, clock);
    seedSlots(db);
    const ig = fakeInstagram(clock);
    await runScheduler({ db: db.client, sources, now: clock.now, runId: 'sched' });
    const quiz = (await listPosts(db.client, { status: ['draft'], limit: 500 })).find((p) => p.post_type === 'quiz')!;
    await editPost(db.client, quiz.id, { caption: 'Invented quiz night for the fans', hashtags: ['#kpopquiz'] });
    const p = (await getPost(db.client, quiz.id))!;
    const media = await storeApprovedMedia(db.host, p, await slideRenderer(db.client).jpegs(p));
    await patchPost(db.client, quiz.id, ['draft'], { media, media_ready: true });
    await transitionPost(db.client, quiz.id, ['draft'], 'to_approve');
    await approvePost(db.client, quiz.id, 'admin-1', p.scheduled_at as string, clock.now());
    const mk = (n: number): PublishDeps => ({ db: db.client, meta: ig, media: db.host, gate: builtInRightsGate, settings: { ...DEFAULT_SETTINGS, dry_run: false }, dry: false, runId: `r-${n}`, now: clock.now, secrets: [FAKE_TOKEN] });

    // A file of the bucket is replaced after approval: refused, counted, alerted, nothing sent.
    clock.t = Date.parse('2026-12-15T11:50:00.000Z');
    const first = media[0]!.path;
    const original = db.host.stored.get(first)!;
    db.host.stored.set(first, Buffer.concat([original.subarray(0, original.length - 4), Buffer.from([1, 2, 3, 4])]));
    const bad = await runPublisher(mk(1));
    expect(bad).toMatchObject({ outcome: 'failed' });
    expect(bad.reason).toContain('media_hash_mismatch');
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toEqual([]);
    expect(db.tables.insta_log!.some((l) => (l.detail as { alert?: string }).alert === 'media_hash_mismatch')).toBe(true);

    // A file is gone: same.
    db.host.stored.delete(first);
    clock.t += 6 * 60_000;
    expect((await runPublisher(mk(2))).reason).toContain('media_missing');
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toEqual([]);

    // The owner edits the caption: back to draft, approval and stored media cleared, the cron has nothing to pick.
    const edited = await editPost(db.client, quiz.id, { caption: 'A better caption for the fans' });
    expect(edited).toMatchObject({ status: 'draft', approved_by: null, approved_at: null, media_ready: false });
    clock.t += 20 * 60_000;
    expect(await runPublisher(mk(3))).toMatchObject({ outcome: 'idle' });
    expect(ig.publishCalls()).toBe(0);
  }, 120000);
});
