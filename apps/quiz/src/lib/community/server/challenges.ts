// COMMUNITY-V2, CM-1 (V0 challenges). Two small pieces on the challenge feature that already exists (`battles` and `battle_results`, written by
// app/api/ux-v1/p4/challenge):
//   1. notifyChallengeLauncher: when someone else plays a challenge, the launcher gets one bell notice, "Someone played your challenge: 9/10."
//      No name, ever (a guest has none, a signed-in player is not named either). It reuses the `battle_beaten` type that is already live in the
//      creator_notifications CHECK, so no SQL is needed. While a notice is unread, the next play of the same challenge updates it instead of
//      adding a row ("3 people played your challenge. Best: 9/10."). Never for self play, never to a launcher who muted or blocked the player
//      (or the other way round), never to a Team account, never to a guest launcher (a guest hash names nobody). Nothing at all with NET_COMMUNITY off.
//   2. The data of the My challenges page (only the viewer sees it): the challenges they launched, with real play counts and best score, and
//      the challenges of others they played. Every figure is read from the database; a figure we cannot read is left out.
// Server only. Notification failures never block the play (the caller defers this and it never throws).

import { isEditorialUser } from '@/lib/editorial/accounts';
import { withSite } from '@/lib/site/scope';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { challengeHref, CHALLENGE_TTL_MS, isExpired } from '@/lib/ux-v1/p4/challenge';
import { signChallenge } from '@/lib/ux-v1/p4/challenge-server';
import { maxScoreFor } from '@/lib/ux-v1/p4/engine';
import { socialOff } from '@/lib/ux-v1/p8/notify';

import { communityOn } from '../flags';

import type { QuizType } from '@/lib/db/types';

export const MY_CHALLENGES_PATH = '/community/challenges';
export const CHALLENGE_NOTICE_TYPE = 'battle_beaten' as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The signed-in launcher of a battle: `user:<uuid>` is what the challenge route stores for a signed-in challenger. A guest hash names nobody. */
export function launcherOf(challengerHash: string | null | undefined): string | null {
  if (!challengerHash?.startsWith('user:')) return null;
  const id = challengerHash.slice(5);
  return UUID.test(id) ? id.toLowerCase() : null;
}

export interface NoticeSource { ref: string; score: number; total: number; at: string }

/** "Someone played your challenge: 9/10." for one play, "Your challenge was played 3 times. Best: 9/10." for several unread ones (plays, not people: a guest may replay). */
export function challengeNoticeTitle(sources: readonly NoticeSource[]): string {
  const refs = new Set(sources.map((s) => s.ref));
  const best = sources.reduce<NoticeSource | null>((b, s) => (b === null || s.score / Math.max(1, s.total) > b.score / Math.max(1, b.total) ? s : b), null);
  if (!best) return 'Someone played your challenge.';
  if (refs.size <= 1) return `Someone played your challenge: ${best.score}/${best.total}.`;
  return `Your challenge was played ${refs.size} times. Best: ${best.score}/${best.total}.`;
}

export interface PlayedChallenge {
  battleId: string;
  /** The `battle_results` row of this play (the dedupe key: the same play never counts twice). */
  resultId: string;
  challengerHash: string;
  /** The signed-in player, or null for a guest. */
  playerId: string | null;
  score: number;
  total: number;
}

export type NoticeOutcome = 'sent' | 'off' | 'guest_launcher' | 'self' | 'blocked' | 'not_notifiable' | 'prefs_off';

/** What the notice needs from the database. The real one is `serviceStore`; a test passes a fake. */
export interface NoticeStore {
  /** Mute or block in either direction between the launcher and the player (cm_blocks). */
  blockedEitherWay(launcher: string, player: string): Promise<boolean>;
  /** A Team (editorial) account never gets a community notice. */
  isTeam(user: string): Promise<boolean>;
  /** The launcher switched Social notices off. */
  socialOff(user: string): Promise<boolean>;
  /** One unread row per launcher and challenge: updated when it exists, else inserted. */
  upsert(user: string, groupKey: string, source: NoticeSource): Promise<void>;
}

export interface NoticeCtx { store?: NoticeStore; flagOn?: boolean; now?: () => Date }

export async function notifyChallengeLauncher(p: PlayedChallenge, ctx: NoticeCtx = {}): Promise<NoticeOutcome> {
  if (!(ctx.flagOn ?? communityOn())) return 'off';
  const launcher = launcherOf(p.challengerHash);
  if (!launcher) return 'guest_launcher';
  if (p.playerId && p.playerId.toLowerCase() === launcher) return 'self';
  const store = ctx.store ?? serviceStore();
  if (p.playerId && (await store.blockedEitherWay(launcher, p.playerId))) return 'blocked';
  if (await store.isTeam(launcher)) return 'not_notifiable';
  if (await store.socialOff(launcher)) return 'prefs_off';
  await store.upsert(launcher, `challenge:${p.battleId}`, { ref: `result:${p.resultId}`, score: p.score, total: p.total, at: (ctx.now?.() ?? new Date()).toISOString() });
  return 'sent';
}

/** The defer-friendly form: never throws (a notice never blocks the play). */
export async function notifyChallengeLauncherSafe(p: PlayedChallenge, ctx: NoticeCtx = {}): Promise<NoticeOutcome | 'error'> {
  try {
    return await notifyChallengeLauncher(p, ctx);
  } catch (err) {
    console.error('[community] challenge notice failed:', err instanceof Error ? err.message : 'unknown error');
    return 'error';
  }
}

type Svc = ReturnType<typeof createServiceRoleClient>;

export function serviceStore(svc: Svc = createServiceRoleClient()): NoticeStore {
  return {
    async blockedEitherWay(launcher, player) {
      const { data, error } = await svc.from('cm_blocks').select('user_id, other_id')
        .or(`and(user_id.eq.${launcher},other_id.eq.${player}),and(user_id.eq.${player},other_id.eq.${launcher})`).limit(1);
      // A failed read counts as a block: no notice is better than one the launcher refused.
      return error ? true : (data ?? []).length > 0;
    },
    isTeam: (user) => isEditorialUser(user),
    async socialOff(user) {
      const { data, error } = await svc.from('notification_prefs').select('categories').eq('user_id', user).maybeSingle();
      if (error) return true; // unread prefs: the notice waits for a read that works
      return socialOff((data as { categories?: unknown } | null)?.categories);
    },
    async upsert(user, groupKey, source) {
      const link = MY_CHALLENGES_PATH;
      // One unread row per recipient and group (unique index): update it, else add one. A concurrent play that added it first (23505) turns the second pass into an update.
      for (let pass = 0; pass < 2; pass++) {
        const { data: open } = await svc.from('creator_notifications').select('id, sources')
          .eq('user_id', user).eq('group_key', groupKey).eq('is_read', false).maybeSingle();
        const row = open as { id: string; sources: NoticeSource[] | null } | null;
        if (row) {
          const sources = [...(row.sources ?? []).filter((s) => s.ref !== source.ref), source];
          await svc.from('creator_notifications').update({ title: challengeNoticeTitle(sources), body: null, link_url: link, sources, created_at: source.at }).eq('id', row.id);
          return;
        }
        const { error } = await svc.from('creator_notifications').insert(withSite({
          user_id: user, type: CHALLENGE_NOTICE_TYPE, title: challengeNoticeTitle([source]), body: null, link_url: link, sender_id: null, group_key: groupKey, sources: [source],
        }));
        if (!error || error.code !== '23505') return;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The My challenges page

export type Tone = 'y' | 'done' | 'todo';
export interface ChallengeStatus { label: string; tone: Tone }

export interface SentRow {
  id: string;
  title: string;
  meta: string;
  status: ChallengeStatus;
  /** The signed link to send again, while the challenge is open (48 hours). */
  link: string | null;
}

export interface ResultRow {
  id: string;
  title: string;
  meta: string;
  status: ChallengeStatus;
}

export interface MyChallenges { sent: SentRow[]; results: ResultRow[] }

export interface RawBattle { id: string; quiz_id: string | null; challenger_score: number | null; created_at: string; questions: unknown[] | null }
export interface RawPlay { battle_id: string; score: number; user_id: string | null }
export interface RawMyPlay { id: string; battle_id: string; score: number; per_question: boolean[] | null; created_at: string }
export interface RawQuiz { id: string; title: string; slug: string; quiz_type: QuizType | null }
export interface RawOpponent { id: string; challenger_score: number | null; quiz_id: string | null; challenger_hash?: string | null }

/** "Today", "Yesterday", a weekday within the last week, else "12 Dec" (UTC, so a server and a test agree). */
export function dayLabel(iso: string, now: Date): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const day = (ms: number): number => Math.floor(ms / 86_400_000);
  const diff = day(now.getTime()) - day(t);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const d = new Date(t);
  if (diff < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]!;
  return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`;
}

export function buildSent(o: { battles: readonly RawBattle[]; plays: readonly RawPlay[]; quizzes: ReadonlyMap<string, RawQuiz>; me: string; now: Date; origin: string; sign?: (id: string) => string | null }): SentRow[] {
  const sign = o.sign ?? signChallenge;
  const rows: SentRow[] = [];
  for (const b of o.battles) {
    if (b.challenger_score === null || !b.quiz_id) continue;
    const quiz = o.quizzes.get(b.quiz_id);
    if (!quiz || !Array.isArray(b.questions)) continue;
    const max = maxScoreFor(quiz.quiz_type ?? 'multiple_choice', b.questions.length);
    const others = o.plays.filter((p) => p.battle_id === b.id && p.user_id !== o.me);
    const best = others.reduce<number | null>((m, p) => (m === null || p.score > m ? p.score : m), null);
    const open = !isExpired(b.created_at, o.now.getTime());
    const status: ChallengeStatus = others.length > 0 ? { label: `${others.length} ${others.length === 1 ? 'play' : 'plays'}`, tone: 'done' } : open ? { label: 'Waiting', tone: 'y' } : { label: 'Expired', tone: 'todo' };
    const sig = open ? sign(b.id) : null;
    rows.push({
      id: b.id,
      title: `Beat my ${b.challenger_score}/${max}`,
      meta: best === null ? quiz.title : `${quiz.title} · best reply ${best}/${max}`,
      status,
      link: sig ? `${o.origin}${challengeHref(quiz.slug, b.id, sig)}` : null,
    });
  }
  return rows;
}

export function buildResults(o: { plays: readonly RawMyPlay[]; battles: ReadonlyMap<string, RawOpponent>; quizzes: ReadonlyMap<string, RawQuiz>; now: Date; me?: string }): ResultRow[] {
  const rows: ResultRow[] = [];
  for (const p of o.plays) {
    const b = o.battles.get(p.battle_id);
    if (!b || b.challenger_score === null) continue;
    if (o.me && b.challenger_hash === `user:${o.me}`) continue; // your own challenge is in "You sent", not a result
    const quiz = b.quiz_id ? o.quizzes.get(b.quiz_id) : undefined;
    const won = p.score >= b.challenger_score; // ties go to the player, as the attempt route says
    rows.push({
      id: p.id,
      title: 'Challenge from a player',
      meta: [quiz?.title, dayLabel(p.created_at, o.now)].filter(Boolean).join(' · '),
      status: { label: `${won ? 'Won' : 'Lost'} ${p.score}-${b.challenger_score}`, tone: won ? 'done' : 'todo' },
    });
  }
  return rows;
}

const LIMIT = 20;

/** The two lists of one signed-in viewer, or null when the database cannot be read (the page says so; no number is guessed). */
export async function readMyChallenges(me: string, o: { svc?: Svc; now?: Date; origin: string }): Promise<MyChallenges | null> {
  const svc = o.svc ?? createServiceRoleClient();
  const now = o.now ?? new Date();
  try {
    const since = new Date(now.getTime() - 60 * 24 * 3600_000).toISOString();
    const [launched, played] = await Promise.all([
      svc.from('battles').select('id, quiz_id, challenger_score, created_at, questions').eq('challenger_hash', `user:${me}`).gte('created_at', since).order('created_at', { ascending: false }).limit(LIMIT),
      svc.from('battle_results').select('id, battle_id, score, per_question, created_at').eq('user_id', me).gte('created_at', since).order('created_at', { ascending: false }).limit(LIMIT),
    ]);
    if (launched.error || played.error) return null;
    const battles = (launched.data ?? []) as RawBattle[];
    const myPlays = (played.data ?? []) as RawMyPlay[];
    const launchedIds = battles.map((b) => b.id);
    const playedIds = [...new Set(myPlays.map((p) => p.battle_id))];
    const [plays, opp] = await Promise.all([
      launchedIds.length ? svc.from('battle_results').select('battle_id, score, user_id').in('battle_id', launchedIds).limit(2000) : Promise.resolve({ data: [], error: null }),
      playedIds.length ? svc.from('battles').select('id, challenger_score, quiz_id, challenger_hash').in('id', playedIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (plays.error || opp.error) return null;
    const opponents = new Map(((opp.data ?? []) as RawOpponent[]).map((b) => [b.id, b]));
    const quizIds = [...new Set([...battles.map((b) => b.quiz_id), ...[...opponents.values()].map((b) => b.quiz_id)].filter((x): x is string => !!x))];
    const quizRows = quizIds.length ? await svc.from('quizzes').select('id, title, slug, quiz_type').in('id', quizIds) : { data: [], error: null };
    if (quizRows.error) return null;
    const quizzes = new Map(((quizRows.data ?? []) as RawQuiz[]).map((q) => [q.id, q]));
    return {
      sent: buildSent({ battles, plays: (plays.data ?? []) as RawPlay[], quizzes, me, now, origin: o.origin }),
      results: buildResults({ plays: myPlays, battles: opponents, quizzes, now, me }),
    };
  } catch {
    return null;
  }
}

export { CHALLENGE_TTL_MS };
