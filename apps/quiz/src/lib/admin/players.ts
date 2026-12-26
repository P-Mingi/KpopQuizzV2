// AD-4: the player page and the data export, read with the service key after the guard.
import { fetchAllRows } from '@/lib/db/fetch-all';

import { netOrigin, type NetOriginEnv } from '@/lib/site/registry';

import { searchText } from './search';

import type { Suspension } from './suspensions';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface PlayerRow { id: string; username: string; display_name: string | null; created_at: string; banned_at: string | null }

export async function findPlayers(db: SupabaseClient, raw: string | undefined): Promise<{ players: PlayerRow[]; failed: boolean }> {
  const text = searchText(raw);
  if (text.length < 2) return { players: [], failed: false };
  const like = `%${text.replace(/_/g, '\\_')}%`;
  const { data, error } = await db.from('profiles').select('id, username, display_name, created_at, banned_at')
    .or(`username.ilike.${like},display_name.ilike.${like}`).order('username').limit(20);
  return { players: (data ?? []) as PlayerRow[], failed: Boolean(error) };
}

export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export interface Player {
  readonly profile: PlayerRow;
  /** The public profile on kpopquiz.org. */
  readonly publicUrl: string;
  /** null: not measured. */
  readonly quizzes: number | null;
  readonly online: number | null;
  readonly plays: number | null;
  readonly reports: number | null;
  /** Newest first; null when the table cannot be read. */
  readonly suspensions: readonly Suspension[] | null;
}

export async function loadPlayer(db: SupabaseClient, id: string): Promise<Player | null> {
  if (!isUuid(id)) return null;
  const { data } = await db.from('profiles').select('id, username, display_name, created_at, banned_at').eq('id', id).maybeSingle();
  if (!data) return null;
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number | null> => {
    const r = await q;
    return r.error ? null : r.count;
  };
  const head = { count: 'exact', head: true } as const;
  const [quizzes, online, plays, reports, suspensions] = await Promise.all([
    count(db.from('quizzes').select('id', head).eq('creator_id', id)),
    count(db.from('quizzes').select('id', head).eq('creator_id', id).eq('status', 'published')),
    count(db.from('plays').select('id', head).eq('player_id', id)),
    count(db.from('reports').select('id', head).eq('reporter_id', id)),
    db.from('account_suspensions').select('id, user_id, reason, starts_at, ends_at, removed_quiz_ids, lifted_at, lift_kind').eq('user_id', id).order('starts_at', { ascending: false }).limit(20),
  ]);
  const publicUrl = `${netOrigin('kpop', process.env as NetOriginEnv)}/u/${encodeURIComponent((data as PlayerRow).username)}`;
  return { publicUrl, profile: data as PlayerRow, quizzes, online, plays, reports, suspensions: suspensions.error ? null : (suspensions.data ?? []) as Suspension[] };
}

/** The tables of the export and the column that names the account. The private messages are not here: the player exports those. */
export const EXPORT_TABLES: readonly (readonly [string, string])[] = [
  ['profiles', 'id'], ['quizzes', 'creator_id'], ['plays', 'player_id'], ['reports', 'reporter_id'], ['games', 'creator_id'], ['tier_lists', 'creator_id'],
  ['creator_notifications', 'user_id'], ['notification_prefs', 'user_id'], ['follows', 'follower_id'], ['activity_events', 'user_id'],
  ['daily_blindtest_scores', 'user_id'], ['debate_votes', 'user_id'], ['cards_owned', 'user_id'], ['cards_packs', 'user_id'], ['cards_wallets', 'user_id'],
  ['photocard_collection', 'user_id'], ['collectible_collection', 'user_id'], ['verse_threads', 'created_by'], ['account_suspensions', 'user_id'],
];

export async function exportAccount(db: SupabaseClient, id: string): Promise<Record<string, unknown> | null> {
  if (!isUuid(id)) return null;
  const { data: profile } = await db.from('profiles').select('id').eq('id', id).maybeSingle();
  if (!profile) return null;
  const tables: Record<string, unknown[]> = {};
  const unread: string[] = [];
  for (const [table, column] of EXPORT_TABLES) {
    try {
      tables[table] = await fetchAllRows<unknown>(() => db.from(table).select('*').eq(column, id).order(column));
    } catch {
      unread.push(table);
    }
  }
  let email: string | null = null;
  try {
    email = (await db.auth.admin.getUserById(id)).data.user?.email ?? null;
  } catch {
    unread.push('adresse email');
  }
  return { exported_at: new Date().toISOString(), account: id, email, tables, not_exported: [...unread, 'messages privés'] };
}
