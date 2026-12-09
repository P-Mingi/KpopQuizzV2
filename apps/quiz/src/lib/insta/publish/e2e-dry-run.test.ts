// INSTA-1 lane D: the dry run from end to end, on a fake Instagram and the in-memory insta database.
//   scheduler (Sunday) -> draft -> the owner approves -> publisher in dry run (nothing leaves) -> publisher for real -> "published"
// and the same run launched twice in parallel publishes once. A fake SlideRenderer stands in for lane B. Invented data, no network.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runScheduler } from '../schedule/run';
import { approvePost, getPost, listPosts, patchPost, transitionPost } from '../store';

import { builtInRightsGate } from './guard';
import { runPublisher } from './run';
import { DEFAULT_SETTINGS, FAKE_TOKEN, fakeInstagram, fakeMediaHost, fakeRenderer, makeClock, seedSlots, testDb } from './testkit';

import type { PlanSources } from '../schedule/types';
import type { PublishDeps } from './run';

const pool = (slug: string) => ({
  origin: { kind: 'trivia' as const, id: slug }, groupSlug: slug, groupName: slug.toUpperCase(),
  candidates: Array.from({ length: 6 }, (_, i) => ({ text: `Invented ${slug} question ${i}?`, options: ['one', 'two', 'three'], answer: 'one', source: 'Wikipedia, Billboard' })),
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
  it('scheduler, draft, approval, dry run (nothing leaves), publication on the fake Meta, published; twice in parallel publishes once', async () => {
    const clock = makeClock('2026-12-13T18:00:00.000Z'); // Sunday evening: the scheduler runs
    const db = testDb({}, clock);
    seedSlots(db);
    const ig = fakeInstagram(clock);
    const host = fakeMediaHost();
    const renderer = fakeRenderer(3);
    let n = 0;
    const deps = (over: Partial<PublishDeps> = {}): PublishDeps => ({
      db: db.client, meta: ig, renderer, media: host, gate: builtInRightsGate, settings: { ...DEFAULT_SETTINGS, dry_run: true }, dry: true, runId: `run-${++n}`, now: clock.now, secrets: [FAKE_TOKEN], ...over,
    });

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

    // 2. What lane C does: the slides, the caption, the tap on "Approuver".
    for (const p of [quiz, hint]) {
      const jpegs = await renderer.jpegs();
      const slides = p.format === 'carousel' ? jpegs : jpegs.slice(0, 1);
      const media = slides.map((_b, i) => ({ path: `m/${p.id}/${i + 1}.jpg`, sha256: `h${i}` }));
      for (const m of media) await host.put(m.path, Buffer.from('x'));
      host.stored.clear();
      const edited = await patchPost(db.client, p.id, ['draft'], { caption: p.format === 'story' ? '' : 'Invented quiz night for the fans', hashtags: p.format === 'story' ? [] : ['kpopquiz'], media, media_ready: true });
      expect(edited).not.toBeNull();
      expect(await transitionPost(db.client, p.id, ['draft'], 'to_approve')).not.toBeNull();
      expect(await approvePost(db.client, p.id, 'admin-1', p.scheduled_at as string, clock.now())).toMatchObject({ status: 'scheduled' });
    }

    // 3. Tuesday, 10 minutes before the quiz slot. The dry run: the Story slot (05:00) has passed, the quiz is within 45 minutes.
    clock.t = Date.parse('2026-12-15T11:50:00.000Z');
    const dryRuns = await Promise.all([runPublisher(deps()), runPublisher(deps())]);
    expect(dryRuns.map((r) => r.outcome).sort()).toEqual(['dry', 'skip']);
    expect(ig.calls.filter((c) => c.startsWith('create') || c === 'publish')).toEqual([]);
    expect((await getPost(db.client, quiz.id))!.status).toBe('scheduled');
    expect(db.tables.insta_log!.filter((l) => l.outcome === 'dry')).toHaveLength(1);

    // The 05:00 Story approved on Sunday is almost 7 hours old on Tuesday at 11:50: it is failed as missed, never published late.
    expect(await getPost(db.client, hint.id)).toMatchObject({ status: 'failed', last_error: 'missed_slot' });

    // 4. Dry run off (both switches): the same cron, twice in parallel, at the slot.
    clock.t = Date.parse('2026-12-15T12:00:30.000Z');
    const live = { settings: { ...DEFAULT_SETTINGS, dry_run: false }, dry: false };
    const runs = await Promise.all([runPublisher(deps(live)), runPublisher(deps(live))]);
    expect(ig.publishCalls()).toBe(1);
    expect(runs.map((r) => r.outcome).sort()).toEqual(['published', 'skip']);
    const published = (await getPost(db.client, quiz.id))!;
    expect(published).toMatchObject({ status: 'published', published_via: 'api', claim_token: null });
    expect(published.ig_media_id).toBe(ig.media[0]!.id);
    expect(ig.media[0]!.caption).toBe('Invented quiz night for the fans\n\n#kpopquiz');
    expect(ig.containers.get(published.ig_container_id as string)!.children).toHaveLength(3);

    // 5. Later runs, in parallel again: nothing more goes out. The debate Story (by hand) was never touched.
    clock.t += 20 * 60_000;
    await Promise.all([runPublisher(deps(live)), runPublisher(deps(live)), runPublisher(deps(live))]);
    expect(ig.publishCalls()).toBe(1);
    expect(ig.calls.filter((c) => c === 'createCarouselParent')).toHaveLength(1);
    expect((await getPost(db.client, debate.id))!.status).toBe('draft');
  });
});
