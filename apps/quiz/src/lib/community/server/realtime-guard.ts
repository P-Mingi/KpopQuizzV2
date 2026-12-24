// CM-7: the Realtime quota guard. Supabase Realtime is billed in connections and in messages (one per message sent, one more per delivery), and the
// plan has a ceiling for both. This guard keeps the community under a ceiling the owner can move without a deploy of code: past a "near" line it
// stops opening NEW subscriptions and stops the optional broadcasts, past the cap it stops every broadcast except the safety ones (a kick, a removal).
// Nothing is lost for the fan: a room that is not live polls by seq (chat-store), and a message that was not broadcast is still saved.
//
// The counters live in the memory of the server instance (there is no shared store and this lot adds no SQL), so the figures below are PER INSTANCE:
// the real ceiling is the figure times the number of warm instances. The defaults are conservative on purpose.
// Environment names (numbers only, a bad or missing value falls back to the default; none holds a secret):
//   COMMUNITY_RT_SENDS_PER_MINUTE   broadcast messages one instance may send in a minute        default 240
//   COMMUNITY_RT_SENDS_PER_DAY      broadcast messages one instance may send in a UTC day        default 30000
//   COMMUNITY_RT_OPENS_PER_MINUTE   new subscriptions one instance may allow in a minute         default 400
//   COMMUNITY_RT_OPENS_PER_USER_PER_MINUTE  tickets one signed in fan may take in a minute        default 4
//   COMMUNITY_RT_NEAR_PERCENT       share of a cap (1 to 99) where new subscriptions stop        default 70
//
// THE TICKET IS ADVISORY. A modified client can skip it and subscribe to Supabase Realtime directly, so the HARD limit on connections is the plan cap
// of Supabase itself; this guard only keeps an honest browser from opening more when the instance is busy. The SEND side is different: every
// broadcast goes through the server (`sendAll`), so the send caps are enforced, not advisory.
// A ticket is given only to an onboarded account (realtime-ticket.ts), so a throwaway account cannot fill the instance cap.
// One fan cannot move the shared level: the opens are counted per user id (a fan past the per user cap is refused and falls back to polling), a refused
// ticket is never counted in the instance totals, and the level near or full is computed from the sends only, never from the opens.

import type { BroadcastMessage } from './send';

export interface RtLimits { sendsPerMinute: number; sendsPerDay: number; opensPerMinute: number; opensPerUserPerMinute: number; nearPercent: number }

export const RT_DEFAULTS: Readonly<RtLimits> = { sendsPerMinute: 240, sendsPerDay: 30_000, opensPerMinute: 400, opensPerUserPerMinute: 4, nearPercent: 70 };

const intOf = (raw: string | undefined, def: number, min: number, max: number): number => {
  if (raw === undefined || !/^\d{1,9}$/.test(raw.trim())) return def;
  const n = Number(raw.trim());
  return n >= min && n <= max ? n : def;
};

export function rtLimits(env: Readonly<Record<string, string | undefined>> = process.env): RtLimits {
  return {
    sendsPerMinute: intOf(env.COMMUNITY_RT_SENDS_PER_MINUTE, RT_DEFAULTS.sendsPerMinute, 1, 1_000_000),
    sendsPerDay: intOf(env.COMMUNITY_RT_SENDS_PER_DAY, RT_DEFAULTS.sendsPerDay, 1, 100_000_000),
    opensPerMinute: intOf(env.COMMUNITY_RT_OPENS_PER_MINUTE, RT_DEFAULTS.opensPerMinute, 1, 1_000_000),
    opensPerUserPerMinute: intOf(env.COMMUNITY_RT_OPENS_PER_USER_PER_MINUTE, RT_DEFAULTS.opensPerUserPerMinute, 1, 1000),
    nearPercent: intOf(env.COMMUNITY_RT_NEAR_PERCENT, RT_DEFAULTS.nearPercent, 1, 99),
  };
}

/** What may never be held back: a kick and a removal are safety, a room state follows a raid lock. */
const ESSENTIAL: ReadonlySet<string> = new Set(['k', 'd', 's', 'gif_removed']);
/** What is first to go near the cap: a "seen" mark, a typing line, a reaction count. The client catches up on its next read. */
const OPTIONAL: ReadonlySet<string> = new Set(['dm_seen', 'dm_typing', 'dm_react', 'r']);

const MAX_USERS = 50_000;

export type RtLevel = 'ok' | 'near' | 'full';
export interface RtState { level: RtLevel; minute: number; day: number; opens: number; dropped: number; refused: number }

export class RealtimeGuard {
  private minuteKey = -1; private minuteSends = 0; private opens = 0; private perUser = new Map<string, number>(); private attempts = new Map<string, number>();
  private dayKey = -1; private daySends = 0;
  private droppedTotal = 0; private refusedTotal = 0;
  constructor(private readonly limits: () => RtLimits = rtLimits, private readonly now: () => number = Date.now) {}

  private roll(): void {
    const t = this.now();
    const m = Math.floor(t / 60_000);
    if (m !== this.minuteKey) { this.minuteKey = m; this.minuteSends = 0; this.opens = 0; this.perUser.clear(); this.attempts.clear(); }
    const d = Math.floor(t / 86_400_000);
    if (d !== this.dayKey) { this.dayKey = d; this.daySends = 0; }
  }

  private levelOf(l: RtLimits): RtLevel {
    const near = l.nearPercent / 100;
    if (this.minuteSends >= l.sendsPerMinute || this.daySends >= l.sendsPerDay) return 'full';
    if (this.minuteSends >= l.sendsPerMinute * near || this.daySends >= l.sendsPerDay * near) return 'near';
    return 'ok';
  }

  state(): RtState {
    this.roll();
    return { level: this.levelOf(this.limits()), minute: this.minuteSends, day: this.daySends, opens: this.opens, dropped: this.droppedTotal, refused: this.refusedTotal };
  }

  /** The messages that may go out now. A refused message is counted, never queued, and never an error. */
  admitSends<M extends Pick<BroadcastMessage, 'event'>>(messages: readonly M[]): M[] {
    this.roll();
    const l = this.limits();
    const out: M[] = [];
    for (const m of messages) {
      const level = this.levelOf(l);
      const essential = ESSENTIAL.has(m.event as string);
      if (!essential && (level === 'full' || (level === 'near' && OPTIONAL.has(m.event as string)))) { this.droppedTotal += 1; continue; }
      this.minuteSends += 1; this.daySends += 1;
      out.push(m);
    }
    return out;
  }

  /** Every ticket request of a fan, refused ones included, counted before any database read: 3 times the per fan open cap a minute. Past it (or a full table) the request is refused with no read at all. */
  admitAttempt(userId: string): boolean {
    this.roll();
    const cap = this.limits().opensPerUserPerMinute * 3;
    const mine = this.attempts.get(userId);
    if ((mine ?? 0) >= cap || (mine === undefined && this.attempts.size >= MAX_USERS)) return false;
    this.attempts.set(userId, (mine ?? 0) + 1);
    return true;
  }

  /** May a browser open a new subscription now? Refused near the line, with the seconds to wait for the next minute. */
  admitOpen(userId: string): { open: boolean; retry_after_s: number } {
    this.roll();
    const l = this.limits();
    const refuse = (): { open: false; retry_after_s: number } => { this.refusedTotal += 1; return { open: false, retry_after_s: Math.max(1, 60 - Math.floor((this.now() % 60_000) / 1000)) }; };
    if (this.levelOf(l) !== 'ok') return refuse();
    const mine = this.perUser.get(userId);
    // One fan is bounded on their own; a full table (never expected) fails closed to polling instead of growing.
    if ((mine ?? 0) >= l.opensPerUserPerMinute || (mine === undefined && this.perUser.size >= MAX_USERS)) return refuse();
    if (this.opens >= l.opensPerMinute) return refuse();
    this.perUser.set(userId, (mine ?? 0) + 1);
    this.opens += 1;
    return { open: true, retry_after_s: 0 };
  }
}

let shared = new RealtimeGuard();
export const realtimeGuard = (): RealtimeGuard => shared;
/** A test installs its own guard (null puts the default one back). */
export function useRealtimeGuard(g: RealtimeGuard | null): void { shared = g ?? new RealtimeGuard(); }
