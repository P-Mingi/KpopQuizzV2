// INSTA-1 lane D: the publisher (I3 6.1) and its idempotency (I3 6.2). One post per run, so every run is short and every log line is attributable.
//
// Order of one run (each step can stop it with a logged reason):
//   pick      the scheduled API posts whose slot is within 45 minutes, oldest first
//   missed    a slot more than 6 hours old fails (never publish a stale slot)
//   caps      2 feed and 5 Story posts a day, the gap between two posts of a lane
//   gate      the rights gate and the caption checks over the stored row (and again just before every Meta write)
//   claim     insta_claim_post, atomic: two crons at once cannot both get the row; a claim older than 20 minutes can be taken over
//   check     if a container id is stored, ask Meta for its status FIRST: PUBLISHED means done, whatever the database says
//   stage     create the containers (children, parent), each id written at once; Stories, single images and carousels of 2 to 10
//   publish   status FINISHED, quota read, last look at the row, media_publish, then published at once
// Dry run (INSTA_DRY_RUN or insta_settings.dry_run): everything except the two Meta write calls; the row stays scheduled, so it is repeatable.
//
// Nothing here reads a secret: the Meta client is injected (its token comes from lib/insta/env.ts).
import { recordAlert } from '../alerts/alerts';
import { laneOf } from '../contract';
import { errorText } from '../redact';
import { claimPost, getPost, listPosts, logRun, patchPost, releaseClaim, saveContainer, transitionPost, updateSettings } from '../store';

import { checkCaps } from './caps';
import { captionProblem, finalCaption, jpegProblem, slideCountProblem } from './guard';
import { RendererNotWired } from './media';

import type { InstaSettingsRow, InstaPostRow } from '../rows';
import type { MetaClient, RecentMedia } from '../meta/client';
import type { Db } from '../store';
import type { MediaHost, RightsGate, SlideRenderer } from './media';

export const PICK_AHEAD_MS = 45 * 60_000;
export const MISSED_AFTER_MS = 6 * 3_600_000;
export const MAX_ATTEMPTS = 3;
export const QUOTA_MARGIN = 5;
const DRY_LOG_EVERY_MS = 6 * 3_600_000;

export interface PublishDeps {
  db: Db;
  meta: MetaClient;
  renderer: SlideRenderer;
  media: MediaHost;
  gate: RightsGate;
  settings: InstaSettingsRow;
  /** True: no Meta write call is made, the row stays scheduled. */
  dry: boolean;
  runId: string;
  now: () => Date;
  /** Values to remove from any error text. */
  secrets?: readonly string[];
}

export type RunOutcome = 'idle' | 'published' | 'staged' | 'waiting' | 'dry' | 'skip' | 'failed';
export interface RunResult {
  outcome: RunOutcome;
  reason: string;
  postId: number | null;
}

const res = (outcome: RunOutcome, reason: string, postId: number | null = null): RunResult => ({ outcome, reason, postId });

export async function runPublisher(d: PublishDeps): Promise<RunResult> {
  const t0 = Date.now();
  const now = d.now();
  const due = await listPosts(d.db, { status: ['scheduled'], to: new Date(now.getTime() + PICK_AHEAD_MS).toISOString(), limit: 25 });
  const candidates = due.filter((p) => p.publish_mode === 'api' && p.scheduled_at !== null && (p.next_attempt_at === null || Date.parse(p.next_attempt_at) <= now.getTime()));
  if (candidates.length === 0) return res('idle', 'idle');

  let lastSkip: RunResult = res('idle', 'idle');
  for (const p of candidates) {
    // 4. missed
    if (Date.parse(p.scheduled_at as string) < now.getTime() - MISSED_AFTER_MS) {
      const moved = await transitionPost(d.db, p.id, ['scheduled'], 'failed', { last_error: 'missed_slot', claim_token: null, claimed_at: null });
      if (moved) {
        await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: 'missed_slot', postId: p.id, detail: { reason: 'missed_slot' } });
        lastSkip = res('failed', 'missed_slot', p.id);
      }
      continue;
    }
    // 5. caps
    const lane = laneOf(p.format);
    const cap = await checkCaps(d.db, lane, d.settings.caps, now);
    if (!cap.ok) {
      lastSkip = res('skip', cap.reason as string, p.id);
      continue;
    }
    // 6. gate, over the stored row
    const stop = await gateStop(d, p);
    if (stop) return stop;
    // 7. claim
    const claimed = await claimPost(d.db, p.id, d.runId);
    if (!claimed) return await finish(d, p.id, res('skip', 'lost_claim', p.id), t0, false);
    const result = await work(d, claimed, now);
    return await finish(d, p.id, result, t0, true);
  }
  return lastSkip;
}

/** Rights gate and caption checks over a stored row. A rights failure rejects the post (reason kept); a caption failure fails it so the owner edits it. */
async function gateStop(d: PublishDeps, p: InstaPostRow): Promise<RunResult | null> {
  const cap = captionProblem(p);
  if (cap) {
    await transitionPost(d.db, p.id, ['scheduled'], 'failed', { last_error: `caption:${cap}`, claim_token: null, claimed_at: null });
    await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: 'caption_refused', postId: p.id, detail: { reason: cap } });
    return res('failed', `caption:${cap}`, p.id);
  }
  const v = await d.gate.check(p);
  if (!v.ok) {
    await transitionPost(d.db, p.id, ['scheduled'], 'rejected', { rejected_reason: `rights:${v.reason}`, claim_token: null, claimed_at: null });
    await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: 'rights_refused', postId: p.id, detail: { reason: v.reason } });
    return res('skip', `rights:${v.reason}`, p.id);
  }
  return null;
}

async function finish(d: PublishDeps, postId: number, r: RunResult, t0: number, logIt: boolean): Promise<RunResult> {
  console.info('[insta] publish', { runId: d.runId, postId, outcome: r.outcome, reason: r.reason, ms: Date.now() - t0 });
  if (logIt && r.outcome !== 'waiting') {
    const outcome = r.outcome === 'failed' ? 'fail' : r.outcome === 'dry' ? 'dry' : r.outcome === 'published' || r.outcome === 'staged' ? 'ok' : 'skip';
    const skipDry = r.outcome === 'dry' && (await dryAlreadyLogged(d, postId));
    if (!skipDry) await logRun(d.db, { runId: d.runId, kind: 'publish', outcome, postId, detail: { reason: r.reason, ms: Date.now() - t0 } }, d.secrets);
  }
  return r;
}

/** A dry run repeats every 15 minutes: one log line per post and 6 hours keeps the journal readable. */
async function dryAlreadyLogged(d: PublishDeps, postId: number): Promise<boolean> {
  const since = new Date(d.now().getTime() - DRY_LOG_EVERY_MS).toISOString();
  const { data } = await d.db.from('insta_log').select('id').eq('kind', 'publish').eq('outcome', 'dry').eq('post_id', postId).gte('at', since).limit(1);
  return (data ?? []).length > 0;
}

async function work(d: PublishDeps, post: InstaPostRow, now: Date): Promise<RunResult> {
  try {
    // 8. published-check before anything
    if (post.ig_container_id) {
      const st = await d.meta.containerStatus(post.ig_container_id);
      if (st.status === 'PUBLISHED') return await markPublished(d, post, await findPublishedMedia(d, post));
      if (st.status === 'ERROR' || st.status === 'EXPIRED' || st.status === 'UNKNOWN') {
        // A new container replaces a dead one only after the recent-media match found nothing.
        const found = await findPublishedMedia(d, post);
        if (found) return await markPublished(d, post, found);
        return await failAttempt(d, post, `container_${st.raw ?? st.status}`, 'container_error', true);
      }
      if (st.status === 'IN_PROGRESS') {
        await releaseClaim(d.db, post.id, d.runId);
        return res('waiting', 'container_in_progress', post.id);
      }
      // FINISHED: go on to the publish step
      return await publishStep(d, post, now);
    }
    // 9. stage
    const staged = await stage(d, post);
    if (staged.outcome !== 'staged') return staged;
    // Slot already due and the container finished at once: publish in this run, else the next run does.
    const fresh = await getPost(d.db, post.id);
    if (!fresh || fresh.claim_token !== d.runId || fresh.status !== 'scheduled' || !fresh.ig_container_id) return staged;
    if (Date.parse(fresh.scheduled_at as string) > d.now().getTime()) {
      await releaseClaim(d.db, post.id, d.runId);
      return staged;
    }
    const st = await d.meta.containerStatus(fresh.ig_container_id);
    if (st.status !== 'FINISHED') {
      await releaseClaim(d.db, post.id, d.runId);
      return staged;
    }
    return await publishStep(d, fresh, d.now());
  } catch (err) {
    return await handleError(d, post, err);
  }
}

async function handleError(d: PublishDeps, post: InstaPostRow, err: unknown): Promise<RunResult> {
  const text = errorText(err, d.secrets ?? []);
  if (err instanceof RendererNotWired) return await failAttempt(d, post, text, 'renderer_not_wired');
  return await failAttempt(d, post, text, 'publish_failed');
}

/** attempts + 1 with the redacted error; at 3 attempts the post is failed (the owner reschedules); the claim is always released. */
async function failAttempt(d: PublishDeps, post: InstaPostRow, message: string, alert: Parameters<typeof recordAlert>[1]['code'], clearContainer = false): Promise<RunResult> {
  const attempts = post.attempts + 1;
  const base = { attempts, last_error: message.slice(0, 500), claim_token: null, claimed_at: null, ...(clearContainer ? { ig_container_id: null, ig_child_ids: [] } : {}) };
  if (attempts >= MAX_ATTEMPTS) {
    await transitionPost(d.db, post.id, ['scheduled'], 'failed', base);
    await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: alert, postId: post.id, detail: { reason: message.slice(0, 200), attempts } }, d.secrets);
    return res('failed', message.slice(0, 120), post.id);
  }
  // A renderer that is not wired is a standing condition, not a hiccup: it alerts on every attempt.
  if (alert === 'renderer_not_wired') await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: alert, postId: post.id, detail: { attempts } }, d.secrets);
  const retryAt = new Date(d.now().getTime() + attempts * 5 * 60_000).toISOString();
  await patchPost(d.db, post.id, ['scheduled'], { ...base, next_attempt_at: retryAt });
  return res('failed', `attempt_${attempts}: ${message.slice(0, 100)}`, post.id);
}

/** The media Meta holds for this post: the first 100 characters of the caption and a time after the slot minus an hour. Stories have no caption: no match. */
async function findPublishedMedia(d: PublishDeps, post: InstaPostRow): Promise<RecentMedia | null> {
  const text = finalCaption(post);
  if (text === '') return null;
  const recent = await d.meta.recentMedia(10);
  const floor = Date.parse(post.scheduled_at as string) - 3_600_000;
  const key = text.slice(0, 100);
  return recent.find((m) => m.caption !== null && m.caption.slice(0, 100) === key && (m.timestamp === null || Date.parse(m.timestamp) >= floor)) ?? null;
}

/** The container is PUBLISHED: mark the post published and never a second media_publish. Without a match the media id stays empty (logged). */
async function markPublished(d: PublishDeps, post: InstaPostRow, match: RecentMedia | null): Promise<RunResult> {
  await transitionPost(d.db, post.id, ['scheduled'], 'published', {
    ig_media_id: match?.id ?? null, ig_permalink: match?.permalink ?? null, published_via: 'api',
    published_at: match?.timestamp ?? d.now().toISOString(), claim_token: null, claimed_at: null,
  });
  return res('published', match ? 'reconciled' : 'reconciled_no_media_match', post.id);
}

interface Slides {
  paths: string[];
  hashes: Array<string | null>;
}

async function stage(d: PublishDeps, post: InstaPostRow): Promise<RunResult> {
  const slides = await slidesOf(d, post);
  const urls = await Promise.all(slides.paths.map((p) => d.media.signedUrl(p)));
  // The gate again, just before any Meta write.
  const stop = await gateStop(d, post);
  if (stop) return stop;
  if (d.dry) {
    await releaseClaim(d.db, post.id, d.runId);
    return res('dry', `dry: ${post.format}, ${slides.paths.length} slide(s), caption ${finalCaption(post).length} chars`, post.id);
  }
  const caption = finalCaption(post);
  if (post.format === 'story') {
    const id = await d.meta.createStoryContainer(urls[0] as string);
    await saveContainer(d.db, post.id, d.runId, { ig_container_id: id });
  } else if (post.format === 'single') {
    const id = await d.meta.createImageContainer(urls[0] as string, caption);
    await saveContainer(d.db, post.id, d.runId, { ig_container_id: id });
  } else {
    const kids: string[] = [];
    for (const u of urls) {
      kids.push(await d.meta.createCarouselItem(u));
      await saveContainer(d.db, post.id, d.runId, { ig_child_ids: [...kids] });
    }
    const parent = await d.meta.createCarouselParent(kids, caption);
    await saveContainer(d.db, post.id, d.runId, { ig_container_id: parent });
  }
  return res('staged', 'staged', post.id);
}

/** Stored slides when lane C already rendered them, else render now and store them in the private bucket. */
async function slidesOf(d: PublishDeps, post: InstaPostRow): Promise<Slides> {
  const stored = (post.media ?? []).filter((m) => typeof m.path === 'string' && m.path !== '');
  if (post.media_ready && stored.length > 0) {
    const bad = slideCountProblem(post.format, stored.length);
    if (bad) throw new Error(bad);
    return { paths: stored.map((m) => m.path), hashes: stored.map((m) => m.sha256 ?? null) };
  }
  const bufs = await d.renderer.jpegs(post);
  const count = slideCountProblem(post.format, bufs.length);
  if (count) throw new Error(count);
  for (const b of bufs) {
    const bad = jpegProblem(b);
    if (bad) throw new Error(bad);
  }
  const { createHash } = await import('node:crypto');
  const paths = bufs.map((_, i) => `m/${post.id}/${i + 1}.jpg`);
  const hashes = bufs.map((b) => createHash('sha256').update(b).digest('hex'));
  for (let i = 0; i < bufs.length; i += 1) await d.media.put(paths[i] as string, bufs[i] as Buffer);
  await patchPost(d.db, post.id, ['scheduled'], { media: paths.map((path, i) => ({ path, sha256: hashes[i] as string, kind: 'image/jpeg' })), media_ready: true });
  return { paths, hashes };
}

async function publishStep(d: PublishDeps, post: InstaPostRow, now: Date): Promise<RunResult> {
  if (!post.ig_container_id) return await failAttempt(d, post, 'no_container', 'publish_failed');
  if (Date.parse(post.scheduled_at as string) > now.getTime()) {
    await releaseClaim(d.db, post.id, d.runId);
    return res('waiting', 'before_slot', post.id);
  }
  const st = await d.meta.containerStatus(post.ig_container_id);
  if (st.status !== 'FINISHED') {
    if (st.status === 'IN_PROGRESS') {
      await releaseClaim(d.db, post.id, d.runId);
      return res('waiting', 'container_in_progress', post.id);
    }
    if (st.status === 'PUBLISHED') return await markPublished(d, post, await findPublishedMedia(d, post));
    return await failAttempt(d, post, `container_${st.raw ?? st.status}`, 'container_error', true);
  }
  // The quota of Meta, read before each post.
  const q = await d.meta.publishingLimit();
  await updateSettings(d.db, { quota: { usage: q.quotaUsage, total: q.quotaTotal, read_at: d.now().toISOString() } }).catch(() => undefined);
  if (q.quotaUsage > q.quotaTotal - QUOTA_MARGIN) {
    await releaseClaim(d.db, post.id, d.runId);
    await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: 'quota_low', postId: post.id, detail: { usage: q.quotaUsage, total: q.quotaTotal } });
    return res('skip', 'quota', post.id);
  }
  if (d.dry) {
    await releaseClaim(d.db, post.id, d.runId);
    return res('dry', 'dry: container finished, media_publish not called', post.id);
  }
  // Last look: still ours, still scheduled, gate still green.
  const fresh = await getPost(d.db, post.id);
  if (!fresh || fresh.status !== 'scheduled' || fresh.claim_token !== d.runId) return res('skip', 'row_changed', post.id);
  const stop = await gateStop(d, fresh);
  if (stop) return stop;
  const mediaId = await d.meta.publish(post.ig_container_id);
  // The container id and the media id are known: write published at once. If this write fails, the next run reads PUBLISHED from Meta.
  const row = await transitionPost(d.db, post.id, ['scheduled'], 'published', {
    ig_media_id: mediaId, published_at: d.now().toISOString(), published_via: 'api', claim_token: null, claimed_at: null,
  });
  if (!row) {
    await recordAlert(d.db, { runId: d.runId, kind: 'publish', code: 'publish_failed', postId: post.id, detail: { reason: 'published_on_meta_but_row_moved' } });
    return res('published', 'published_row_moved', post.id);
  }
  try {
    const link = await d.meta.permalink(mediaId);
    if (link) await patchPost(d.db, post.id, ['published'], { ig_permalink: link });
  } catch {
    // best effort
  }
  return res('published', 'published', post.id);
}
