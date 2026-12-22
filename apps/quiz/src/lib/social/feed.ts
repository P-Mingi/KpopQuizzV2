// SOCIAL-1 S1d: the Pinterest RSS feeds, /feeds/pinterest/<board>.xml on kpopquiz.org, read by Pinterest's RSS auto-publish (RSS 2.0; Pinterest
// takes the picture from <enclosure> or <media:content>, the Pin's title and description from <title> and <description>, and wants every
// item's link on the claimed domain: https://help.pinterest.com/en-gb/node/1616).
// The feed WRITES NOTHING (owner, 2026-12-22): a post is in its board's feed while it is approved and its scheduled_at has passed; the panel
// shows it as "Dans le flux Pinterest"; the status published comes later (SOCIAL-3 or a click). A GET from any robot changes nothing.
// Items: the 50 latest, each link a fan quiz page /q/<slug> that is indexable today: published on kpopquiz.org and not under the UGC quality
// floor (the two rules of the page's own robots, app/(site)/q/[slug]/page.tsx). Any other link leaves the feed (lib/social/link-target.ts).
import { unstable_cache } from 'next/cache';

import { getTeamIds } from '@/lib/editorial/accounts';
import { getQuizExplainedAt } from '@/lib/db/queries/quiz-explanations';
import { isQuizHeadFrozen } from '@/lib/seo/quiz-title-overrides';
import { belowUgcFloor, floorQuestionCount, ugcFloorOn } from '@/lib/seo/ugc-quality-floor';
import { forSite } from '@/lib/site/scope';
import { createPublicReadClient } from '@/lib/supabase/server';

import { PINTEREST_BOARDS } from './boards';
import { hasLongDash, SOCIAL_TAG } from './contract';
import { quizSlugOfPath } from './link-target';
import { socialDb } from './store';

export { inFeed } from './feed-state';

import type { Board } from './boards';
import type { SocialMedia } from './rows';
import type { Db } from './store';

export const FEED_LIMIT = 50;
/** Seconds a feed stays cached (and at the edge): a due post shows within five minutes, a panel change expires it at once (tag social). */
export const FEED_TTL = 300;

export interface FeedRow {
  readonly id: string;
  readonly title: string | null;
  readonly caption: string;
  readonly link_url: string | null;
  readonly media: readonly SocialMedia[];
  readonly scheduled_at: string | null;
}

export interface FeedItem {
  readonly guid: string;
  readonly title: string;
  readonly description: string;
  readonly link: string;
  readonly pubDate: string;
  readonly image: { readonly url: string; readonly bytes: number; readonly mime: string };
}

/** The slug of a https://kpopquiz.org/q/<slug> link, else null. */
export function quizSlugOf(link: string): string | null {
  try {
    const u = new URL(link);
    return u.protocol === 'https:' && u.hostname === 'kpopquiz.org' ? quizSlugOfPath(u.pathname) : null;
  } catch { return null; }
}

/** The items of a feed, from its due rows (newest first) and the slugs of the quizzes indexable today. Pure. */
export function feedItems(rows: readonly FeedRow[], indexableQuizzes: ReadonlySet<string>): FeedItem[] {
  const out: FeedItem[] = [];
  for (const r of rows) {
    const img = r.media[0];
    if (!img || !r.link_url || !r.title || !r.scheduled_at) continue;
    const slug = quizSlugOf(r.link_url);
    if (!slug || !indexableQuizzes.has(slug)) continue;
    const u = new URL(r.link_url);
    if (hasLongDash(r.title) || hasLongDash(r.caption)) continue;
    out.push({ guid: r.id, title: r.title, description: r.caption, link: u.toString(), pubDate: new Date(r.scheduled_at).toUTCString(), image: { url: img.url, bytes: img.bytes, mime: img.mime } });
    if (out.length === FEED_LIMIT) break;
  }
  return out;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
  // Characters XML 1.0 refuses (controls other than tab, newline, return).
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

/** The RSS 2.0 document of a board. An empty board is a valid channel with no item. */
export function rssXml(board: Board, items: readonly FeedItem[], siteUrl = 'https://kpopquiz.org'): string {
  const name = PINTEREST_BOARDS[board];
  const body = items.map((i) => [
    '    <item>',
    `      <title>${esc(i.title)}</title>`,
    `      <link>${esc(i.link)}</link>`,
    `      <description>${esc(i.description)}</description>`,
    `      <guid isPermaLink="false">${esc(i.guid)}</guid>`,
    `      <pubDate>${esc(i.pubDate)}</pubDate>`,
    `      <enclosure url="${esc(i.image.url)}" length="${i.image.bytes}" type="${esc(i.image.mime)}"/>`,
    `      <media:content url="${esc(i.image.url)}" medium="image" type="${esc(i.image.mime)}" fileSize="${i.image.bytes}"/>`,
    '    </item>',
  ].join('\n'));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">',
    '  <channel>',
    `    <title>${esc(`${name} | kpopquiz.org`)}</title>`,
    `    <link>${esc(`${siteUrl}/`)}</link>`,
    `    <description>${esc(`${name} from kpopquiz.org, the fan-made K-pop quiz site.`)}</description>`,
    '    <language>en</language>',
    ...body,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

/** The due approved Pins of a board, newest first (service role: social_posts is closed to browsers). */
export async function duePins(db: Db, board: Board, now: Date): Promise<FeedRow[]> {
  const { data, error } = await db.from('social_posts').select('id, title, caption, link_url, media, scheduled_at')
    .eq('platform', 'pinterest').eq('account', board).eq('status', 'approved').lte('scheduled_at', now.toISOString())
    .order('scheduled_at', { ascending: false }).limit(FEED_LIMIT * 2);
  if (error) throw new Error(`social duePins: ${error.message}`);
  return (data ?? []) as FeedRow[];
}

interface QuizFloorRow { id: string; slug: string; questions: unknown; created_at: string; total_completions: number | null; creator_id: string | null }

/**
 * Which of these quiz slugs are indexable today: published on kpopquiz.org (public read, same filter as /q/[slug]) and, with NET_UGC_FLOOR
 * on, not under the quality floor, read exactly as the page reads it (a quiz of the freeze list is never floored; a failed read of the Team
 * accounts or of an explanation date is unknown, never 'none').
 */
async function indexableSlugs(slugs: readonly string[]): Promise<Set<string>> {
  if (slugs.length === 0) return new Set();
  const { data, error } = await forSite(createPublicReadClient().from('quizzes').select('id, slug, questions, created_at, total_completions, creator_id'))
    .in('slug', [...slugs]).eq('status', 'published');
  if (error) throw new Error(`social indexableSlugs: ${error.message}`);
  const rows = (data ?? []) as unknown as QuizFloorRow[];
  if (!ugcFloorOn()) return new Set(rows.map((r) => r.slug));
  const team = await getTeamIds().catch(() => null);
  const out = new Set<string>();
  for (const q of rows) {
    if (!isQuizHeadFrozen(q.slug)) {
      const explained = await getQuizExplainedAt(q.id, q.slug).then((v) => v !== undefined, () => null);
      const floored = belowUgcFloor({
        slug: q.slug, questionCount: floorQuestionCount(q.questions, null), createdAt: q.created_at, completedPlays: q.total_completions ?? 0,
        team: team === null || team.size === 0 ? null : q.creator_id !== null && team.has(q.creator_id),
        verifiedExplanation: explained,
      });
      if (floored) continue;
    }
    out.add(q.slug);
  }
  return out;
}

async function readFeed(board: Board): Promise<string> {
  const rows = await duePins(socialDb(), board, new Date());
  const slugs = [...new Set(rows.map((r) => (r.link_url ? quizSlugOf(r.link_url) : null)).filter((s): s is string => s !== null))];
  return rssXml(board, feedItems(rows, await indexableSlugs(slugs)));
}

/** The cached feed of a board (tag social: every panel or import write expires it). */
export const feedXml = (board: Board): Promise<string> =>
  unstable_cache(() => readFeed(board), ['social:pinterest-feed:v1', board], { revalidate: FEED_TTL, tags: [SOCIAL_TAG] })();
