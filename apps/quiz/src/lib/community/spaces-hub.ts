// CM-4: the model of the Spaces screen (prototype V2, variant A). Pure functions, no I/O: the page and the island feed them what the database
// answered, and a number that is not given stays null (the screen draws nothing, never a zero). Online means activity in the last 5 minutes;
// that count, the unread counts and the mention flag have no read in the deployed SQL yet, so every field below that carries them is optional.

import { plainText, tokenize } from './chat-format';

import type { CmEntities, CmHistoryItem, CmPostCard, CmSpaceView } from './contract.types';
import type { CirclePerson, PulseResult } from './spaces-pulse.types';

export type HubIcon = 'lounge' | 'board' | 'news' | 'mega' | 'dance';
export type HubTone = '' | 'k' | 'y' | 'g';

/** The order of the prototype: the Lounge, Today's board, News, Announcements, then the fandom and topic spaces in the order they were created. */
const RANK: Readonly<Record<string, number>> = { lounge: 0, today: 1, news: 2, announcements: 3 };

export function orderSpaces<T extends Pick<CmSpaceView, 'id' | 'slug'>>(spaces: readonly T[]): T[] {
  return [...spaces].sort((a, b) => (RANK[a.slug] ?? 10) - (RANK[b.slug] ?? 10) || a.id - b.id);
}

export interface SpaceLook { icon: HubIcon | null; initials: string | null; tone: HubTone }

/** The tile of a space: a glyph for the five seeded rooms, initials in pink for a fandom space. */
export function lookOf(s: Pick<CmSpaceView, 'slug' | 'kind' | 'name'>): SpaceLook {
  switch (s.slug) {
    case 'lounge': return { icon: 'lounge', initials: null, tone: 'k' };
    case 'today': return { icon: 'board', initials: null, tone: 'y' };
    case 'news': return { icon: 'news', initials: null, tone: '' };
    case 'announcements': return { icon: 'mega', initials: null, tone: '' };
    case 'dance-covers': return { icon: 'dance', initials: null, tone: 'g' };
    default: return s.kind === 'lounge' ? { icon: 'lounge', initials: null, tone: 'k' } : { icon: null, initials: s.name.trim().slice(0, 3).toUpperCase(), tone: 'k' };
  }
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** The short time of a row: "Now", "2m", "3h", a weekday inside the week, then "23 Dec". UTC, like every community date. */
export function stampTime(iso: string | null, nowMs: number): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const s = Math.max(0, Math.floor((nowMs - t) / 1000));
  if (s < 60) return 'Now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < DAY_MS / 1000) return `${Math.floor(s / 3600)}h`;
  const d = new Date(t);
  if (nowMs - t < 7 * DAY_MS) return WEEKDAYS[d.getUTCDay()]!;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Wed 23 Dec", the stamp over the title. */
export function stampDate(nowMs: number): string {
  const d = new Date(nowMs);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** What a row says under the name: who, and what. `did` is a sentence about the author ("shared a result"); `said` is their text; `team` is a post of the site. */
export interface LastLine { who: string | null; text: string; mode: 'said' | 'did' | 'team' }

const clip = (s: string, n = 140): string => (s.length > n ? s.slice(0, n).trimEnd() : s);
const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The newest visible message of a room, as a row line. Held, hidden and deleted messages, system lines and join lines are skipped. */
export function lastLineOfMessages(items: readonly CmHistoryItem[]): LastLine | null {
  let best: Extract<CmHistoryItem, { kind: string; seq: number }> | null = null;
  for (const it of items) {
    if (it.kind === 'join_line' || it.kind === 'system') continue;
    const m = it as Extract<CmHistoryItem, { seq: number }>;
    if (m.status !== 'visible' || !m.author) continue;
    if (!best || m.seq > best.seq) best = m;
  }
  if (!best) return null;
  const who = best.author!.handle;
  if (best.kind === 'sticker') return { who, text: 'sent a sticker', mode: 'did' };
  if (best.kind === 'quiz_card') return { who, text: 'shared a quiz', mode: 'did' };
  if (best.kind === 'result_card') return { who, text: 'shared a result', mode: 'did' };
  if (best.gif && !best.body) return { who, text: 'sent a GIF', mode: 'did' };
  const body = best.body ? oneLine(plainText(tokenize(best.body, best.entities as CmEntities | null))) : '';
  return body ? { who, text: clip(body), mode: 'said' } : null;
}

/** The newest visible post of a board, as a row line: a post of the site reads "Team: title". */
export function lastLineOfPost(p: Pick<CmPostCard, 'title' | 'author' | 'author_kind' | 'status' | 'held_for_viewer'>): LastLine | null {
  if (p.status !== 'visible' || p.held_for_viewer) return null;
  return p.author_kind === 'system' || !p.author ? { who: null, text: clip(oneLine(p.title)), mode: 'team' } : { who: p.author.handle, text: clip(oneLine(p.title)), mode: 'did' };
}

/** A mention of the viewer among the unread messages. Needs the entities of messages the viewer has not read; today only a test feeds it. */
export function mentionsViewer(entities: CmEntities | null | undefined, userId: string): boolean {
  return (entities?.mentions ?? []).some((m) => m.user_id === userId);
}

export interface HotPost { id: number; title: string; slug: string; spaceSlug: string; spaceName: string; comments: number; hearts: number }

/** Hot right now: the visible posts of the last 7 days over every open board, by comments plus hearts, newest first on a tie. A post with no reaction is not "hot": it is left out. */
export function hotPosts(boards: ReadonlyArray<{ space: Pick<CmSpaceView, 'slug' | 'name'>; posts: readonly CmPostCard[] }>, nowMs: number, max = 3): HotPost[] {
  const rows: Array<HotPost & { at: number; score: number }> = [];
  for (const { space, posts } of boards) {
    for (const p of posts) {
      if (p.status !== 'visible' || p.held_for_viewer) continue;
      const at = Date.parse(p.created_at);
      if (!Number.isFinite(at) || nowMs - at > 7 * DAY_MS) continue;
      const score = p.comment_count + p.heart_count;
      if (score < 1) continue;
      rows.push({ id: p.id, title: p.title, slug: p.slug, spaceSlug: space.slug, spaceName: space.name, comments: p.comment_count, hearts: p.heart_count, at, score });
    }
  }
  return rows.sort((a, b) => b.score - a.score || b.at - a.at).slice(0, max).map(({ at: _a, score: _s, ...r }) => r);
}

/** Day one: the lounge was opened in the last 48 hours. It follows `opened_at` of the database, never a date written in the code. */
export function dayOneOf(spaces: readonly Pick<CmSpaceView, 'slug' | 'kind' | 'status' | 'opened_at'>[], nowMs: number): { on: boolean; openedAt: string | null } {
  const lounge = spaces.find((s) => s.slug === 'lounge' && s.status === 'open') ?? spaces.find((s) => s.kind === 'lounge' && s.status === 'open');
  if (!lounge?.opened_at) return { on: false, openedAt: null };
  const t = Date.parse(lounge.opened_at);
  return Number.isFinite(t) && nowMs - t >= 0 && nowMs - t < 2 * DAY_MS ? { on: true, openedAt: lounge.opened_at } : { on: false, openedAt: null };
}

/** The line of a room nobody has written in yet (day one), by kind of room. */
export function emptyRoomLine(s: Pick<CmSpaceView, 'slug' | 'kind' | 'chat_channel_id'>): string {
  if (s.slug === 'today') return "Share your grid to start today's board";
  if (s.slug === 'dance-covers') return 'No messages yet. Post your favourite cover';
  if (s.chat_channel_id === null) return 'Nothing posted yet';
  return 'No messages yet. Say hi first';
}

/** The text of an unread badge: the number, "99+" above 99. Zero, a negative or a non-number is no badge text at all. */
export function unreadLabel(n: number | null | undefined): string | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 1) return null;
  return n > 99 ? '99+' : String(Math.floor(n));
}

/** Fewer than 3 people active is a number nobody should read as a crowd (and a small count points at single fans): it is not shown. */
export const ACTIVE_MIN = 3;
export function shownActive(active: number | null | undefined): number | null {
  return typeof active === 'number' && Number.isFinite(active) && active >= ACTIVE_MIN ? Math.floor(active) : null;
}

export interface RowActivity { unreadCount: number | null; mention: boolean; online: number | null }

/** What the pulse says about one space. No pulse, or no row for that space: nothing (the row falls back to the dot of the viewer state). */
export function activityOf(pulse: PulseResult | null, spaceId: number): RowActivity | null {
  const s = pulse?.spaces.find((x) => x.space_id === spaceId);
  return s ? { unreadCount: s.unread > 0 ? s.unread : null, mention: s.mention === true, online: shownActive(s.active) } : null;
}

/** "N fans online": the busiest space, never a sum (one fan in 3 spaces is one fan). Null under the minimum or without a pulse. */
export function fansOnline(pulse: PulseResult | null): number | null {
  if (!pulse) return null;
  let best: number | null = null;
  for (const s of pulse.spaces) { const n = shownActive(s.active); if (n !== null && (best === null || n > best)) best = n; }
  return best;
}

/** The circle of the viewer: accepted friends and the Team, and nobody else. The pulse is the only source; a malformed entry is dropped. */
export function circleOf(pulse: PulseResult | null): CirclePerson[] {
  return (pulse?.circle ?? []).filter((p) => typeof p.user_id === 'string' && p.user_id !== '' && typeof p.name === 'string' && p.name.trim() !== '');
}
