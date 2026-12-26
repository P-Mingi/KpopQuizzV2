// CM-7: private Discord alerts for the team (docs/community/moderation/DISCORD.md, private). Two webhooks, a CLOSED set of fields, never a message text and never a handle.
//
// Server only. The two webhook URLs are secrets: they are read from the environment names below, never logged, never returned, never put in a message.
//   DISCORD_MOD_URGENT_WEBHOOK_URL  the #mod-urgent room: a P0, a raid, a lockdown, an escalation
//   DISCORD_MOD_QUEUE_WEBHOOK_URL   the #mod-queue room: a brigade, a space request (this one room may also hold the requests)
//   DISCORD_PARTNERS_WEBHOOK_URL       the partners room (AD-7 bis: test button; the Partners lot sends there)
//   DISCORD_DAILY_REPORT_WEBHOOK_URL   the private room of the morning report (lib/admin/daily-report.ts)
//   DISCORD_MOD_OWNER_ID            optional: a numeric Discord user id, mentioned on an urgent alert only (nobody else is ever pinged)
// A missing or malformed URL is "not set": the alert is counted as skipped, nothing else happens (the e-mail alert of notify.ts is separate and stays).
//
// What leaves: the `fields` object below, written as plain sentences by `render`. A field is a number, an id made of safe characters, a time, a room word or the name of a space
// that WE hold (a space of the site, or the name of a group of our own list). The text a fan typed never reaches this file: a proposal name that is not in our list is sent as "custom name".
// When: after the answer (`afterAnswer`), so a fan never waits for Discord. A failure is swallowed and counted (`discordStats`), a 404, 401 or 403 stops that webhook for this process,
// a 429 waits for `Retry-After` once (3 seconds at most). Same alert (kind, space, room) at most once per 15 minutes, except a P0 which is never merged.

import { afterAnswer } from './after';

import type { Room } from '@/lib/admin/switches';

export type AlertKind = 'p0' | 'raid' | 'lockdown' | 'escalation' | 'brigade' | 'space_request';
export type AlertRoom = 'chat' | 'board' | 'dm' | 'comments';

/** The closed type of what an alert may carry. No free text, no handle, no member id: a new field must be added here, on purpose. */
export interface AlertFields {
  /** An id of ours (a report number, a raid ref): letters, digits and _ : . - only. */
  ref?: string | number | undefined;
  /** The name of a space or of a group of OUR lists, or "custom name". */
  space?: string | null | undefined;
  room?: AlertRoom | undefined;
  site?: 'kpop' | 'anime' | 'hub' | undefined;
  level?: number | undefined;
  counts?: { refusals?: number; authors?: number; reports?: number; minutes?: number; votes?: number } | undefined;
  /** An ISO time. */
  at?: string | undefined;
}

export interface DiscordStats { sent: number; failed: number; skipped: number; merged: number; stopped: string[] }

const URGENT: ReadonlySet<AlertKind> = new Set(['p0', 'raid', 'lockdown', 'escalation']);
const HOOK = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d{5,25}\/[A-Za-z0-9_-]{20,120}$/;
const MERGE_MS = 15 * 60_000;
const TIMEOUT_MS = 4000;
const RETRY_MAX_MS = 3000;

type Fetch = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ status: number; headers: { get(n: string): string | null } }>;
const realFetch: Fetch = (url, init) => fetch(url, init);

let doFetch: Fetch = realFetch;
let clock: () => number = Date.now;
let wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms));
let env: () => Readonly<Record<string, string | undefined>> = () => process.env;
// AD-7 bis: the switch of a room, set in the admin panel. Loaded when asked, so this module does not pull the database client.
const realSwitch = async (room: Room): Promise<boolean> => (await import('@/lib/admin/switches')).isSwitchOn(room);
let switchOn: (room: Room) => Promise<boolean> = realSwitch;
const lastSent = new Map<string, number>();
const dead = new Set<Room>();
const stats: DiscordStats = { sent: 0, failed: 0, skipped: 0, merged: 0, stopped: [] };

/** A test replaces the network, the clock, the sleep and the environment (null puts the real ones back and forgets what was sent). */
export function useDiscord(o: { fetch?: Fetch; now?: () => number; sleep?: (ms: number) => Promise<void>; env?: Readonly<Record<string, string | undefined>>; switchOn?: (room: Room) => Promise<boolean> } | null): void {
  switchOn = o ? (o.switchOn ?? (async () => true)) : realSwitch;
  doFetch = o?.fetch ?? realFetch;
  clock = o?.now ?? Date.now;
  wait = o?.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const e = o?.env;
  env = e ? () => e : () => process.env;
  lastSent.clear(); dead.clear();
  stats.sent = 0; stats.failed = 0; stats.skipped = 0; stats.merged = 0; stats.stopped = [];
}
export const discordStats = (): DiscordStats => ({ ...stats, stopped: [...stats.stopped] });

const SAFE_REF = /^[A-Za-z0-9_:.-]{1,40}$/;
const SAFE_NAME = /[^\p{L}\p{N} '&+.,-]/gu;
const int = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1_000_000 ? Math.floor(n) : null);

/** A name from OUR lists, cut to 40 letters, digits, spaces and a few marks. Anything else (an @, a link, a line break, a backtick) is dropped. */
export function cleanName(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.replace(SAFE_NAME, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return s.length >= 1 ? s : null;
}

const SITE_WORD: Record<string, string> = { kpop: 'kpop', anime: 'anime', hub: 'hub' };
const ROOM_WORD: Record<AlertRoom, string> = { chat: 'chat', board: 'posts', dm: 'messages', comments: 'comments' };

/** The message of an alert. Built only from the closed fields; the link is the console of the site, never a page of a member. */
export function render(kind: AlertKind, f: AlertFields, origin: string, mention: string | null): string {
  const ref = f.ref !== undefined && SAFE_REF.test(String(f.ref)) ? String(f.ref) : null;
  const space = cleanName(f.space ?? null);
  const where = [space, f.room ? ROOM_WORD[f.room] : null].filter(Boolean).join(', ');
  const c = f.counts ?? {};
  const bits: string[] = [];
  const n = (k: keyof NonNullable<AlertFields['counts']>, word: string): void => { const v = int(c[k]); if (v !== null) bits.push(`${v} ${word}`); };
  n('refusals', 'refusals'); n('authors', 'authors'); n('reports', 'reports'); n('votes', 'votes');
  const mins = int(c.minutes);
  const tail = bits.length ? ` | ${bits.join(', ')}${mins !== null ? ` in ${mins} min` : ''}` : '';
  const at = f.at && !Number.isNaN(Date.parse(f.at)) ? new Date(f.at).toISOString().slice(11, 16) + ' UTC' : null;
  const tab = kind === 'space_request' ? 'unlock' : 'escalations';
  const open = `Open: ${origin.replace(/\/+$/, '')}/admin/community?tab=${tab}${kind === 'space_request' ? '#space-requests' : ''}`;
  const lvl = int(f.level);
  const head: Record<AlertKind, string> = {
    p0: `[P0] Report${ref ? ` ${ref}` : ''}${where ? ` | ${where}` : ''}`,
    raid: `[RAID${lvl !== null ? ` ${lvl}` : ''}] ${where || 'a room'}${tail}`,
    lockdown: `[LOCK] ${where || 'a room'} locked${tail}`,
    escalation: `[ESCALATION]${ref ? ` Report ${ref}` : ''}${where ? ` | ${where}` : ''}`,
    brigade: `[BRIGADE?]${where ? ` ${where}` : ''}${tail}`,
    space_request: `[SPACE] New request: ${space ?? 'custom name'}${f.site ? ` | ${SITE_WORD[f.site]}` : ''}${tail} | the reason is in the console`,
  };
  const line1 = head[kind];
  const line2 = at ? `At ${at}` : '';
  return [mention && URGENT.has(kind) ? `${mention} ${line1}` : line1, line2, open].filter(Boolean).join('\n').slice(0, 1500);
}

async function post(which: Room, url: string, content: string, mention: string | null): Promise<boolean> {
  const body = JSON.stringify({ content, allowed_mentions: { parse: [], users: mention ? [mention.replace(/\D/g, '')] : [] } });
  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try { res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(TIMEOUT_MS) }); } catch { return false; }
    if (res.status >= 200 && res.status < 300) return true;
    if (res.status === 404 || res.status === 401 || res.status === 403) { dead.add(which); if (!stats.stopped.includes(which)) stats.stopped.push(which); return false; }
    if (res.status === 429 && attempt === 0) {
      const ra = Number(res.headers.get('retry-after'));
      const ms = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, RETRY_MAX_MS) : 1000;
      await wait(ms);
      continue;
    }
    return false;
  }
  return false;
}

/** Sends now (awaited). Never throws. Returns whether Discord took it. `modAlert` is the one to call from a route: it waits for the answer to go first. */
export async function deliverAlert(kind: AlertKind, fields: AlertFields, origin: string): Promise<boolean> {
  try {
    const e = env();
    const which = URGENT.has(kind) ? 'urgent' : 'queue';
    const url = which === 'urgent' ? e.DISCORD_MOD_URGENT_WEBHOOK_URL : e.DISCORD_MOD_QUEUE_WEBHOOK_URL;
    if (!url || !HOOK.test(url) || dead.has(which)) { stats.skipped += 1; return false; }
    if (!(await switchOn(which))) { stats.skipped += 1; return false; }
    if (kind !== 'p0') {
      const key = `${kind}|${cleanName(fields.space ?? null) ?? ''}|${fields.room ?? ''}`;
      const t = clock();
      const last = lastSent.get(key);
      if (last !== undefined && t - last < MERGE_MS) { stats.merged += 1; return false; }
      lastSent.set(key, t);
    }
    const owner = which === 'urgent' && e.DISCORD_MOD_OWNER_ID && /^\d{5,25}$/.test(e.DISCORD_MOD_OWNER_ID) ? `<@${e.DISCORD_MOD_OWNER_ID}>` : null;
    const ok = await post(which, url, render(kind, fields, origin, owner), owner);
    if (ok) stats.sent += 1; else stats.failed += 1;
    return ok;
  } catch {
    stats.failed += 1;
    return false;
  }
}

const ROOM_ENV: Readonly<Record<Room, string>> = {
  urgent: 'DISCORD_MOD_URGENT_WEBHOOK_URL', queue: 'DISCORD_MOD_QUEUE_WEBHOOK_URL',
  partners: 'DISCORD_PARTNERS_WEBHOOK_URL', daily: 'DISCORD_DAILY_REPORT_WEBHOOK_URL',
};

/** True when this deployment holds a well formed webhook for the room. */
export function roomConfigured(room: Room): boolean {
  return HOOK.test(env()[ROOM_ENV[room]] ?? '');
}

/**
 * AD-7 bis: a message the admin panel wrote itself (the morning report, a test): numbers and fixed words, never a text of a fan.
 * Nobody is mentioned. Never throws. The switch of the room is the caller's to read.
 */
export async function sendToRoom(room: Room, content: string): Promise<'sent' | 'not_configured' | 'failed'> {
  try {
    if (!roomConfigured(room)) { stats.skipped += 1; return 'not_configured'; }
    const ok = await post(room, env()[ROOM_ENV[room]]!, content.slice(0, 1900), null);
    if (ok) stats.sent += 1; else stats.failed += 1;
    return ok ? 'sent' : 'failed';
  } catch {
    stats.failed += 1;
    return 'failed';
  }
}

/** The call of a route: schedules the send after the answer (`afterAnswer`) and returns at once. A fan never waits for Discord and never sees a failure. */
export function modAlert(kind: AlertKind, fields: AlertFields, origin: string): void {
  void afterAnswer(async () => { await deliverAlert(kind, fields, origin); });
}
