// INSTA-1 lane D: the insights cron (I3 6.5), every 6 hours. Read only on Meta (the client is built without write access).
//  - the account: /me (followers, media count, account type) is also the token check: a failed read sets token_ok false and raises an alert;
//    the publishing quota into insta_settings.quota; the day's account insights (profile link taps, reach, views) into insta_settings.account;
//  - the posts the API published: at +24 h and +7 d the feed metrics, at +20 h the Story metrics (they vanish after 24 h), stored in insta_posts.insights
//    as h24 and d7. An empty answer stays null, never 0. Meta's data can lag 48 hours: every block carries its read time;
//  - the token age (alert from day 45) and the retention (insights older than 2 years cleared, insta_log older than 180 days deleted, Platform Terms 3.d).
// Nothing here writes to Meta, and no token, caption or URL is logged.
import { recordAlert, tokenAge, tokenAlertCode } from '../alerts/alerts';
import { errorText } from '../redact';
import { getSettings, listPosts, logRun, patchPost, updateSettings } from '../store';

import type { InsightValue, MetaClient } from '../meta/client';
import type { InstaPostRow } from '../rows';
import type { Db } from '../store';

export const FEED_METRICS = ['views', 'reach', 'likes', 'comments', 'saved', 'shares', 'total_interactions', 'follows', 'profile_visits'] as const;
export const STORY_METRICS = ['reach', 'replies', 'navigation', 'shares', 'follows'] as const;
export const ACCOUNT_METRICS = ['reach', 'views', 'profile_links_taps'] as const;
const MAX_POSTS_PER_RUN = 10;
const HOUR = 3_600_000;
const LOG_KEEP_DAYS = 180;
const INSIGHTS_KEEP_DAYS = 730;

export interface InsightsDeps {
  db: Db;
  meta: MetaClient;
  runId: string;
  now: () => Date;
  secrets?: readonly string[];
  /** INSTA_TOKEN_SET_ON, used when the settings row has no date. */
  tokenSetOnEnv: string | null;
}

export interface InsightsResult {
  tokenOk: boolean;
  postsRead: number;
  postsFailed: number;
  alert: string | null;
}

const toRecord = (vals: readonly InsightValue[]): Record<string, number | null> => Object.fromEntries(vals.map((v) => [v.name, v.value]));

/** Which block of insights a post is due for: the Story block at +20 h (before 24 h), the feed blocks at +24 h and +7 d. null: nothing due. */
export function dueBlock(post: Pick<InstaPostRow, 'lane' | 'published_at' | 'insights'>, now: Date): 'h24' | 'd7' | null {
  if (!post.published_at) return null;
  const age = now.getTime() - Date.parse(post.published_at);
  if (age > 30 * 24 * HOUR) return null;
  const have = post.insights as { h24?: unknown; d7?: unknown };
  if (post.lane === 'story') return age >= 20 * HOUR && age < 24 * HOUR && !have.h24 ? 'h24' : null;
  if (age >= 7 * 24 * HOUR && !have.d7) return 'd7';
  if (age >= 24 * HOUR && !have.h24) return 'h24';
  return null;
}

export async function runInsights(d: InsightsDeps): Promise<InsightsResult> {
  const now = d.now();
  const secrets = d.secrets ?? [];
  const settings = await getSettings(d.db);
  const patch: Parameters<typeof updateSettings>[1] = {};
  let tokenOk = true;

  // Account and token check
  let account: Awaited<ReturnType<MetaClient['account']>> | null = null;
  try {
    account = await d.meta.account();
  } catch (err) {
    tokenOk = false;
    await logRun(d.db, { runId: d.runId, kind: 'token', outcome: 'fail', detail: { check: 'account_read_failed', error: errorText(err, secrets) } }, secrets);
  }
  patch.token_ok = tokenOk;
  patch.token_checked_at = now.toISOString();
  const accountBlock: Record<string, unknown> = { ...(settings.account ?? {}) };
  if (account) {
    const day = now.toISOString().slice(0, 10);
    const history = (Array.isArray(accountBlock.followers_history) ? (accountBlock.followers_history as Array<{ day: string; followers: number | null }>) : []).filter((h) => h.day !== day);
    history.push({ day, followers: account.followersCount });
    Object.assign(accountBlock, {
      username: account.username, account_type: account.accountType, followers: account.followersCount, media_count: account.mediaCount, read_at: now.toISOString(),
      followers_history: history.slice(-14),
    });
    try {
      accountBlock.insights = { ...toRecord(await d.meta.accountInsights(ACCOUNT_METRICS)), read_at: now.toISOString() };
    } catch (err) {
      await logRun(d.db, { runId: d.runId, kind: 'insights', outcome: 'fail', detail: { block: 'account', error: errorText(err, secrets) } }, secrets);
    }
    try {
      const q = await d.meta.publishingLimit();
      patch.quota = { usage: q.quotaUsage, total: q.quotaTotal, read_at: now.toISOString() };
    } catch {
      // the publisher reads the quota again before every post
    }
  }
  patch.account = accountBlock;
  await updateSettings(d.db, patch);

  // Token age and alerts (at most one line per code and day)
  const age = tokenAge(settings.token_set_on ?? d.tokenSetOnEnv, now);
  const code = tokenAlertCode(age, tokenOk);
  if (code) await alertOncePerDay(d, code, { daysSinceSet: age.days });

  // Posts
  let read = 0;
  let failed = 0;
  if (account) {
    const published = await listPosts(d.db, { status: ['published'], limit: 200 });
    const due = published.filter((p) => p.published_via === 'api' && p.ig_media_id && dueBlock(p, now)).slice(0, MAX_POSTS_PER_RUN);
    for (const p of due) {
      const block = dueBlock(p, now) as 'h24' | 'd7';
      try {
        const vals = await d.meta.mediaInsights(p.ig_media_id as string, p.lane === 'story' ? STORY_METRICS : FEED_METRICS);
        const insights = { ...(p.insights as Record<string, unknown>), [block]: { ...toRecord(vals), read_at: now.toISOString() } };
        await patchPost(d.db, p.id, ['published'], { insights, insights_at: now.toISOString() });
        read += 1;
      } catch (err) {
        failed += 1;
        await logRun(d.db, { runId: d.runId, kind: 'insights', outcome: 'fail', postId: p.id, detail: { block, error: errorText(err, secrets) } }, secrets);
      }
    }
  }

  await retention(d.db, now);
  await logRun(d.db, { runId: d.runId, kind: 'insights', outcome: tokenOk && failed === 0 ? 'ok' : 'fail', detail: { tokenOk, postsRead: read, postsFailed: failed, tokenLevel: age.level } }, secrets);
  console.info('[insta] insights', { runId: d.runId, tokenOk, postsRead: read, postsFailed: failed });
  return { tokenOk, postsRead: read, postsFailed: failed, alert: code };
}

async function alertOncePerDay(d: InsightsDeps, code: NonNullable<ReturnType<typeof tokenAlertCode>>, detail: Record<string, unknown>): Promise<void> {
  const since = new Date(d.now().getTime() - 20 * HOUR).toISOString();
  const { data } = await d.db.from('insta_log').select('detail').eq('kind', 'token').eq('outcome', 'fail').gte('at', since).limit(50);
  const seen = (data ?? []).some((r: { detail: { alert?: string } | null }) => r.detail?.alert === code);
  if (!seen) await recordAlert(d.db, { runId: d.runId, kind: 'token', code, detail }, d.secrets ?? []);
}

/** Platform Terms 3.d: delete what is no longer needed. Insights of posts older than 2 years are cleared, journal lines older than 180 days deleted. */
async function retention(db: Db, now: Date): Promise<void> {
  const logCut = new Date(now.getTime() - LOG_KEEP_DAYS * 24 * HOUR).toISOString();
  const insCut = new Date(now.getTime() - INSIGHTS_KEEP_DAYS * 24 * HOUR).toISOString();
  const a = await db.from('insta_log').delete().lt('at', logCut);
  const b = await db.from('insta_posts').update({ insights: {}, insights_at: null }).lt('insights_at', insCut);
  if (a.error || b.error) console.error('[insta] retention failed:', (a.error ?? b.error)?.message);
}
