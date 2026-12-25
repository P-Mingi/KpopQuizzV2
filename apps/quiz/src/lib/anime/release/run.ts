// ADSENSE-2 A2: the release lane of the cron /api/cron/editorial-publish. It runs on the hub build only (the crons of the anime
// project do not fire, see app/api/cron/ensure-anime-daily-quiz). One call releases at most one quiz: the database function
// anime_release_next checks the pause switch, the 90 minutes, the 5 a day and the series under one lock, so a rerun or two
// runs at once release nothing twice. A released quiz is announced to IndexNow only ANNOUNCE_AFTER_MS or more after its
// release, once the cron has fetched its page and read no noindex in it (the anime pages are hourly ISR in another project:
// the first fetch asks for the rebuild, a later run sees it). Never throws.

import { revalidateTag } from 'next/cache';

import { pingIndexNow } from '@/lib/indexnow';
import { REGISTRY } from '@/lib/site/registry';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { holdTeamQuizzes } from './hold';
import { dueSlot } from './slots';

export const ANNOUNCE_AFTER_MS = 90 * 60_000;
/** The budget of one run: two pages a quiz at most, so ANNOUNCE_BATCH * 2 * FETCH_TIMEOUT_MS = 50 s of fetches in the worst case. */
export const ANNOUNCE_BATCH = 5;
export const FETCH_TIMEOUT_MS = 5_000;

export interface ReleaseAnswer { released: string | null; announced: number; reason: string }

export interface ReleaseDeps {
  readonly db: { from(table: string): any; rpc(name: string, args: Record<string, unknown>): any }; // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped client
  readonly ping: (urls: string[]) => Promise<unknown>;
  readonly expire: () => void;
  /** Fetches a page; true when it answers 200 and carries no noindex. */
  readonly warm: (url: string) => Promise<boolean>;
}

/** True when the robots meta tag of the HTML says noindex. */
export const saysNoindex = (html: string): boolean => /<meta[^>]+name="robots"[^>]*content="[^"]*noindex/i.test(html);

export async function fetchIndexable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    return res.ok && !saysNoindex(await res.text());
  } catch {
    return false;
  }
}

const live = (): ReleaseDeps => ({
  db: createServiceRoleClient(),
  ping: pingIndexNow,
  warm: fetchIndexable,
  expire: () => revalidateTag('quizzes', { expire: 0 }),
});

async function release(now: number, d: ReleaseDeps): Promise<{ slug: string | null; reason: string }> {
  const slot = dueSlot(now);
  if (slot === null) return { slug: null, reason: 'no_slot' };
  const { data, error } = await d.db.rpc('anime_release_next', { p_slot: new Date(slot).toISOString(), p_now: new Date(now).toISOString() });
  // Missing function (SQL not applied) or any failure: nothing is released.
  if (error) return { slug: null, reason: 'unavailable' };
  const slug = (data as { quiz_slug: string }[] | null)?.[0]?.quiz_slug ?? null;
  if (slug) d.expire();
  return { slug, reason: slug ? 'released' : 'nothing' };
}

async function announce(now: number, d: ReleaseDeps): Promise<number> {
  const { data, error } = await d.db.from('anime_quiz_release')
    .select('quiz_id, quizzes!inner(slug, status, groups(slug))')
    .eq('origin', 'cron').is('announced_at', null).eq('quizzes.status', 'published')
    .lte('released_at', new Date(now - ANNOUNCE_AFTER_MS).toISOString())
    // Newest first: a page that stays noindex for good never keeps the later ones waiting.
    .order('released_at', { ascending: false }).limit(ANNOUNCE_BATCH);
  if (error) return 0;
  const rows = (data ?? []) as { quiz_id: string; quizzes: { slug: string; groups: { slug: string } | null } }[];
  if (rows.length === 0) return 0;
  const base = REGISTRY.anime.url;
  // A quiz whose page still says noindex stays unannounced and is tried again by the next run.
  const ready: typeof rows = [];
  const urls = new Set<string>();
  for (const r of rows) {
    const quiz = `${base}/q/${r.quizzes.slug}`;
    if (!(await d.warm(quiz))) continue;
    ready.push(r);
    urls.add(quiz);
    const hub = r.quizzes.groups ? `${base}/${r.quizzes.groups.slug}-quiz` : null;
    if (hub && !urls.has(hub) && (await d.warm(hub))) urls.add(hub);
  }
  if (ready.length === 0) return 0;
  await d.ping([...urls]);
  const marked = await d.db.from('anime_quiz_release').update({ announced_at: new Date(now).toISOString() }).in('quiz_id', ready.map((r) => r.quiz_id));
  return marked.error ? 0 : ready.length;
}

export async function runReleaseLane(now: number, deps?: ReleaseDeps): Promise<ReleaseAnswer> {
  let d: ReleaseDeps;
  let out: { slug: string | null; reason: string };
  try {
    d = deps ?? live();
    // The catch-up: a Team quiz with no row yet is held pending before anything else.
    if ((await holdTeamQuizzes(d.db)) > 0) d.expire();
    out = await release(now, d);
  } catch (err) {
    console.error('[anime release] lane failed:', err instanceof Error ? err.message : err);
    return { released: null, announced: 0, reason: 'failed' };
  }
  // A release that happened is reported even when its announcement fails; the next run announces it.
  let announced = 0;
  try {
    announced = await announce(now, d);
  } catch (err) {
    console.error('[anime release] announce failed:', err instanceof Error ? err.message : err);
  }
  return { released: out.slug, announced, reason: out.reason };
}
