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

/**
 * The export, table by table: the column that names the account, the columns given (no staff id, no other person's id, no hash) and the
 * unique key the pages follow. The private messages are not here: the player exports those.
 */
export const EXPORT_TABLES: readonly { table: string; by: string; key: string; columns: string }[] = [
  { table: 'profiles', by: 'id', key: 'id', columns: 'id, username, display_name, bio, avatar_url, avatar_kind, avatar_ref, avatar_config, avatar_bg, avatar_text, header_url, banned_at, created_at, updated_at, xp, daily_streak, daily_streak_longest, last_daily_date, quizzes_played, blindtests_played, duels_voted, total_quizzes_created, total_plays_received, total_likes_received, ult_groups, bias, profile_theme, name_accent, name_font, pinned_badge_id, stan_since, show_personality_flair, follower_count, following_count' },
  { table: 'quizzes', by: 'creator_id', key: 'id', columns: 'id, site_id, group_id, title, slug, quiz_type, description, language, questions, settings, difficulty, status, cover_image_url, play_count, like_count, total_completions, created_at, updated_at' },
  { table: 'plays', by: 'player_id', key: 'id', columns: 'id, quiz_id, score, total_questions, time_taken_seconds, per_question_times, created_at' },
  { table: 'reports', by: 'reporter_id', key: 'id', columns: 'id, site_id, quiz_id, debate_vote_id, reason, details, question_text, status, created_at' },
  { table: 'games', by: 'creator_id', key: 'id', columns: 'id, site_id, group_id, title, slug, game_type, sub_type, content, status, play_count, like_count, created_at, updated_at' },
  { table: 'tier_lists', by: 'creator_id', key: 'id', columns: 'id, slug, subject_group_id, subject_kind, title, tiers, placements, visibility, views, likes, created_at, updated_at' },
  { table: 'creator_notifications', by: 'user_id', key: 'id', columns: 'id, site_id, type, title, body, quiz_id, link_url, is_read, created_at' },
  { table: 'notification_prefs', by: 'user_id', key: 'user_id', columns: 'user_id, categories, quiz_mutes, updated_at' },
  { table: 'follows', by: 'follower_id', key: 'followed_id', columns: 'follower_id, followed_id, created_at' },
  { table: 'activity_events', by: 'user_id', key: 'id', columns: 'id, site_id, event_type, display_name, group_slug, payload, created_at' },
  { table: 'daily_blindtest_scores', by: 'user_id', key: 'id', columns: 'id, date, score, time_ms, created_at' },
  { table: 'debate_votes', by: 'user_id', key: 'id', columns: 'id, date, side, comment, comment_hidden_at, created_at' },
  { table: 'cards_owned', by: 'user_id', key: 'card_no', columns: 'card_no, copies, favorite, first_at, last_at' },
  { table: 'cards_packs', by: 'user_id', key: 'id', columns: 'id, source, cards, opened_at' },
  { table: 'cards_wallets', by: 'user_id', key: 'user_id', columns: 'user_id, stock, shards, paris_day, ads_today, bonus_today, updated_at' },
  { table: 'photocard_collection', by: 'user_id', key: 'id', columns: 'id, photocard_id, state, created_at' },
  { table: 'collectible_collection', by: 'user_id', key: 'id', columns: 'id, collectible_id, state, created_at' },
  { table: 'verse_threads', by: 'created_by', key: 'id', columns: 'id, site_id, group_id, slug, title, entity_type, entity_id, status, created_at, updated_at' },
  { table: 'account_suspensions', by: 'user_id', key: 'id', columns: 'id, reason, starts_at, ends_at, lifted_at, lift_kind' },
];

export async function exportAccount(db: SupabaseClient, id: string): Promise<Record<string, unknown> | null> {
  if (!isUuid(id)) return null;
  const { data: profile } = await db.from('profiles').select('id').eq('id', id).maybeSingle();
  if (!profile) return null;
  const tables: Record<string, unknown[]> = {};
  const unread: string[] = [];
  for (const { table, by, key, columns } of EXPORT_TABLES) {
    try {
      tables[table] = await fetchAllRows<unknown>(() => db.from(table).select(columns).eq(by, id).order(key));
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
