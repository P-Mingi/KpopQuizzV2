import { unstable_cache } from 'next/cache';

import { CACHE_TTL } from '@/lib/db/cache-policy';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { isMissingTable } from '@/lib/ux-v1/p8/features';
import { isUxV12 } from '@/lib/ux-v12';

import type { EditorialAccount } from './types';

// Who is an editorial (team) account (SYSTEM.md 5.6). One cached, server-only read
// of editorial_accounts (closed table: service role), shared by every surface that
// shows a person (feed, post, replies, activity, notifications, passport model).
//
// Fails soft, always to "nobody is editorial":
//   flag off                      no read at all (v11 code paths, byte for byte)
//   table missing (SQL pending)   [] and cached 5 min like the P8 feature probe
//   any other read error          [] for this render, NOT cached
// So until the owner applies v12-g9-editorial.sql and inserts the accounts, no
// surface changes.

async function readAccounts(): Promise<EditorialAccount[]> {
  const svc = createServiceRoleClient();
  const { data, error, status } = await svc.from('editorial_accounts').select('user_id, display_name, beat, active').order('created_at', { ascending: true }).limit(50);
  if (error) {
    if (isMissingTable(error, status)) return [];
    throw new Error(`editorial accounts: ${error.message}`);
  }
  return (data ?? []) as EditorialAccount[];
}

// Two entries for one small read. The pages read the first: nearly every ISR page asks who is in the team, and a page takes the shortest
// revalidate of the caches it reads, so 5 minutes here made every hub, quiz page and passport regenerate every 5 minutes instead of
// every hour (COUTS-1). The write gates (isEditorialUser) read the second, so a new Team account is refused as a fan within 5 minutes.
// Never call isEditorialUser from a page: isTeamQuizCreator and getTeamIds are the page reads.
const cachedAccounts = unstable_cache(readAccounts, ['v12:editorial:accounts:v1'], { revalidate: CACHE_TTL.catalog, tags: ['editorial'] });
const cachedAccountsForGates = unstable_cache(readAccounts, ['v12:editorial:accounts:gates:v1'], { revalidate: 300, tags: ['editorial'] });

/** Every editorial account row (active or retired). [] when the flag is off, the
 *  table does not exist yet or the read failed. */
export async function getEditorialAccounts(): Promise<EditorialAccount[]> {
  return accountsOf(cachedAccounts);
}

async function accountsOf(source: () => Promise<EditorialAccount[]>): Promise<EditorialAccount[]> {
  if (!isUxV12()) return [];
  try {
    // SEO-2 T-11: a cache layer that answers null, undefined or an error value (a timeout, a cold entry) is "nobody", never a non-array:
    // getTeamMap, getTeamIds and teamUsernames iterate this result, and a spread or for-of of a non-array is the 500 "(intermediate value) is not iterable".
    const rows: unknown = await source();
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    console.error('[editorial] accounts read failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

export interface TeamIdentity { displayName: string; beat: string }

/** Active editorial accounts by user id: the Team badge and every exclusion key on this. */
export async function getTeamMap(): Promise<Map<string, TeamIdentity>> {
  const out = new Map<string, TeamIdentity>();
  for (const a of await getEditorialAccounts()) if (a.active) out.set(a.user_id, { displayName: a.display_name, beat: a.beat });
  return out;
}

export async function getTeamIds(): Promise<Set<string>> {
  return new Set((await getTeamMap()).keys());
}

/** True for an active editorial account (the write gates; a page asks isTeamQuizCreator). They never act as fans: the P8 write
 *  routes (like, reply, vote, challenge, fan debate) refuse them. */
export async function isEditorialUser(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  return (await accountsOf(cachedAccountsForGates)).some((a) => a.active && a.user_id === userId);
}

/** True when an active editorial (Team) account made the quiz: the one rule of the quiz pages of every site. A failed read means "not a Team quiz". */
export async function isTeamQuizCreator(creatorId: string | null | undefined): Promise<boolean> {
  try {
    return creatorId ? (await getTeamMap()).has(creatorId) : false;
  } catch {
    return false;
  }
}

/** Drop the rows whose user is an editorial account (boards, fan counts, activity). */
export function withoutTeam<T>(rows: T[], team: ReadonlySet<string>, userOf: (r: T) => string | null | undefined): T[] {
  if (!team.size) return rows;
  return rows.filter((r) => { const u = userOf(r); return !u || !team.has(u); });
}
