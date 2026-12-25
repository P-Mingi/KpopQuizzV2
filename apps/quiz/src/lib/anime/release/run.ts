// ADSENSE-2 A2: the release lane of the cron /api/cron/editorial-publish. It runs on the hub build only (the crons of the anime
// project do not fire, see app/api/cron/ensure-anime-daily-quiz). One call releases at most one quiz: the database function
// anime_release_next checks the pause switch, the 90 minutes, the 5 a day and the series under one lock, so a rerun or two
// runs at once release nothing twice. A released quiz is announced to IndexNow only after ANNOUNCE_AFTER_MS, once the anime
// pages (hourly ISR in another project) have been rebuilt without their noindex. Never throws.

import { revalidateTag } from 'next/cache';

import { pingIndexNow } from '@/lib/indexnow';
import { REGISTRY } from '@/lib/site/registry';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { dueSlot } from './slots';

export const ANNOUNCE_AFTER_MS = 75 * 60_000;

export interface ReleaseAnswer { released: string | null; announced: number; reason: string }

export interface ReleaseDeps {
  readonly db: { from(table: string): any; rpc(name: string, args: Record<string, unknown>): any }; // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped client
  readonly ping: (urls: string[]) => Promise<unknown>;
  readonly expire: () => void;
}

const live = (): ReleaseDeps => ({
  db: createServiceRoleClient(),
  ping: pingIndexNow,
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
    .lt('released_at', new Date(now - ANNOUNCE_AFTER_MS).toISOString()).limit(50);
  if (error) return 0;
  const rows = (data ?? []) as { quiz_id: string; quizzes: { slug: string; groups: { slug: string } | null } }[];
  if (rows.length === 0) return 0;
  const base = REGISTRY.anime.url;
  const urls = rows.flatMap((r) => [`${base}/q/${r.quizzes.slug}`, ...(r.quizzes.groups ? [`${base}/${r.quizzes.groups.slug}-quiz`] : [])]);
  await d.ping([...new Set(urls)]);
  const marked = await d.db.from('anime_quiz_release').update({ announced_at: new Date(now).toISOString() }).in('quiz_id', rows.map((r) => r.quiz_id));
  return marked.error ? 0 : rows.length;
}

export async function runReleaseLane(now: number, deps?: ReleaseDeps): Promise<ReleaseAnswer> {
  try {
    const d = deps ?? live();
    const out = await release(now, d);
    return { released: out.slug, announced: await announce(now, d), reason: out.reason };
  } catch (err) {
    console.error('[anime release] lane failed:', err instanceof Error ? err.message : err);
    return { released: null, announced: 0, reason: 'failed' };
  }
}
