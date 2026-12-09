// KpopCards CARDS-UPGRADE-1, lane C: the pure views of the rhythm screens (the end of the stack, "Your next packs", the welcome week, My group, "Play while
// you wait", the invite card, the Full Art counter, Open all from 2 packs, the share image address). No React, no clock of its own: every function takes the
// instant and the zone it needs, so the tests pin both. The texts fixed by the spec are UPGRADE_COPY of lib/kpopcards/upgrade-contract.ts, used as written.
// No pressure signal: a time is a plain clock time, never a countdown that pushes, never "last chance", never a streak that can be lost.
import { INVITE, OPEN_PACKS, SHARE_IMAGE, UPGRADE_COPY, WAIT_GAME } from '@/lib/kpopcards/upgrade-contract';

import { dayIn } from './kc-time';
import { clockIn, weekdayIn } from './local-time';

import type { Edition } from './types';
import type { FullArtState, InviteState, MyGroupMini, NextPack, StarterGoal, WaitMini, WelcomeGift, WelcomeMini } from '@/lib/kpopcards/upgrade-contract';

const fill = (t: string, v: Record<string, string | number>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

/* ------------------------------------------------------------------ the Full Art counter (decision 4) */

/** "Full Art guaranteed in 12 packs", and for the next pack "Full Art guaranteed in 1 pack". null while no Full Art card is in packs. */
export function fullArtLine(f: FullArtState | undefined | null): string | null {
  if (!f || f.left === null) return null;
  const line = fill(UPGRADE_COPY.fullArtIn, { n: f.left });
  return f.left === 1 ? line.replace(/ packs$/, ' pack') : line;
}

/** The big number and the small label of the chip in the row of counters. */
export function fullArtChip(f: FullArtState | undefined | null): { big: string; small: string } | null {
  if (!f || f.left === null) return null;
  return { big: f.left <= 1 ? 'Next pack' : `${f.left} packs`, small: f.left <= 1 ? 'brings a sure Full Art' : 'to a sure Full Art' };
}

/* ------------------------------------------------------------------ Open all from 2 packs (WEEK1 gap 1) */

/** How many packs "Open all" opens: 2 to 5 (the server takes 1 to 5 draws), null below 2. Above 5 the button says "Open 5". */
export function openAllCount(stock: number): 2 | 3 | 4 | 5 | null {
  if (!Number.isFinite(stock) || stock < OPEN_PACKS.openAllFrom) return null;
  return Math.min(stock, OPEN_PACKS.max) as 2 | 3 | 4 | 5;
}

export function openAllLabel(stock: number): string | null {
  const n = openAllCount(stock);
  if (n === null) return null;
  return stock > OPEN_PACKS.max ? `Open ${OPEN_PACKS.max}` : `Open all (${n})`;
}

/* ------------------------------------------------------------------ times, in the player's own clock */

/** "17:00", "Tomorrow 00:00" or "Thursday 07:30": a plain clock time of an instant in a zone, no countdown. */
export function localWhen(at: number, now: number, zone: string): string {
  const day = dayIn(at, zone);
  const clock = clockIn(at, zone);
  if (day === dayIn(now, zone)) return `Today ${clock}`;
  if (day === dayIn(now + 86_400_000, zone)) return `Tomorrow ${clock}`;
  return `${weekdayIn(at, zone)} ${clock}`;
}

/* ------------------------------------------------------------------ the phone lobby: one timer line (C1 #7, O1 #8) */

export interface TimerLineIn { full: boolean; rested: boolean; nextMs: number | null; resetTime: string | null; stock: number; cap: number }

/** The one line under "Open": short, no paragraph. */
export function timerLine(i: TimerLineIn): string {
  if (i.full) return `Stack full, ${i.cap} of ${i.cap}`;
  if (i.rested) return i.resetTime ? `Back at ${i.resetTime}, your time` : 'Back later today';
  if (i.nextMs === null) return `${i.stock} of ${i.cap} packs ready`;
  const s = Math.ceil(Math.max(0, i.nextMs) / 1000);
  return `Next pack in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ "Your next packs" (decision 5, O1 #1, C1 #9) */

export interface NextRow { key: NextPack['kind']; title: string; when: string; ready: boolean; packs: number; href: 'daily' | 'group' | 'bonus' | null }

const NEXT_TITLE: Record<NextPack['kind'], string> = {
  daily: 'Pack of the day',
  group: 'Your group pack',
  timer: 'Next free pack',
  full: 'Stack full again',
  bonus: 'Bonus pack',
};

/** One row per line the server gave, in its order (daily, group, timer, full, bonus). `groupName` names the group pack when My group is set. */
export function nextRows(next: readonly NextPack[], now: number, zone: string, groupName: string | null): NextRow[] {
  return next.map((x) => {
    const ready = x.at === null || Date.parse(x.at) <= now;
    const title = x.kind === 'group' && groupName ? `${groupName} pack` : NEXT_TITLE[x.kind];
    const when = ready ? 'Ready now' : localWhen(Date.parse(x.at as string), now, zone);
    const href = x.kind === 'daily' ? 'daily' : x.kind === 'group' ? 'group' : x.kind === 'bonus' ? 'bonus' : null;
    return { key: x.kind, title, when, ready, packs: x.packs, href: ready ? href : null };
  });
}

/* ------------------------------------------------------------------ the welcome week (decision D-12, O1 #1c) */

/** "2 packs", "50 shards", "3 packs and 100 shards". */
export function giftText(g: WelcomeGift): string {
  const p = g.packs > 0 ? `${g.packs} pack${g.packs === 1 ? '' : 's'}` : '';
  const s = g.shards > 0 ? `${g.shards} shards` : '';
  return p && s ? `${p} and ${s}` : p || s || 'a gift';
}

/** The line of the card: the spec's "Day 3 of 7. Come back any day for gift 4." between two gifts, a plain line when a gift is ready. null once the 7 are claimed. */
export function welcomeLine(w: WelcomeMini): string | null {
  if (w.done) return null;
  if (w.readyNow) return `Gift ${w.claimed + 1} of 7 is ready: ${w.next ? giftText(w.next) : 'a gift'}.`;
  if (w.claimed <= 0) return 'Your welcome gifts start with your first day here.';
  return fill(UPGRADE_COPY.welcomeDay, { d: w.claimed, next: w.claimed + 1 });
}

/** Seven dots, left to right: claimed, the one ready or next, then the rest. */
export function welcomeDots(w: WelcomeMini): ('done' | 'now' | 'next')[] {
  return Array.from({ length: 7 }, (_, i) => (i < w.claimed ? 'done' : i === w.claimed ? (w.readyNow ? 'now' : 'next') : 'next'));
}

/* ------------------------------------------------------------------ My group (decision 5) */

/** "Starter set: 3 of 6. Finish it for 2 packs." */
export function starterLine(s: StarterGoal): string {
  return fill(UPGRADE_COPY.starter, { k: s.owned, n: s.total }).replace('for 2 packs', `for ${s.rewardPacks} packs`);
}

/** The state of the starter goal, for the button: done and not claimed gives the claim. */
export function starterState(s: StarterGoal): 'going' | 'claim' | 'claimed' {
  if (s.claimed) return 'claimed';
  return s.done ? 'claim' : 'going';
}

/** "You can change your group on Wednesday 00:00" or null when it can be changed now. */
export function groupChangeText(g: Pick<MyGroupMini, 'changeFrom'>, now: number, zone: string): string | null {
  if (!g.changeFrom) return null;
  const t = Date.parse(g.changeFrom);
  if (!Number.isFinite(t) || t <= now) return null;
  return `You can change your group on ${new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(t))}.`;
}

/** The group picker: the groups whose name holds the typed words (case and accents folded), the typed text empty gives every group. */
export function filterGroups<T extends { name: string }>(options: readonly T[], typed: string): T[] {
  const f = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const q = f(typed);
  return q ? options.filter((o) => f(o.name).includes(q)) : [...options];
}

/* ------------------------------------------------------------------ "Play while you wait" (C1 #9) */

export type WaitView = { show: false } | { show: true; left: number; label: string; sub: string };

/** The button under the timer: shown while rounds are left and the player owns a card with a photo; with none left it says when it comes back. */
export function waitView(w: WaitMini | null | undefined): WaitView {
  if (!w || !w.canPlay) return { show: false };
  if (w.left <= 0) return { show: true, left: 0, label: 'Play while you wait', sub: `You played ${w.perDay} rounds today. More tomorrow.` };
  return { show: true, left: w.left, label: 'Play while you wait', sub: `Guess the idol on one of your cards. ${w.left} of ${w.perDay} left today, +${w.reward} shards a win.` };
}

/** Whole seconds left of a round (0 when it is over), from the ISO end time. */
export function waitSecondsLeft(endsAt: string, now: number): number {
  return Math.max(0, Math.min(WAIT_GAME.seconds, Math.ceil((Date.parse(endsAt) - now) / 1000)));
}

/** The result line after an answer. */
export function waitResult(a: { won: boolean; late: boolean; shards: number; answer: { name: string } }): string {
  if (a.won) return `Right! It is ${a.answer.name}. +${a.shards} shards.`;
  if (a.late) return `Time is up. It was ${a.answer.name}.`;
  return `Not this time. It was ${a.answer.name}.`;
}

/* ------------------------------------------------------------------ invites (C1 #5) */

/** The counters under the link: friends made, packs earned. */
export function inviteCounters(s: Pick<InviteState, 'friends' | 'friendCap' | 'rewarded' | 'rewardCap'>): string {
  return `${s.friends} of ${s.friendCap} friends. ${s.rewarded} of ${s.rewardCap} bonus packs earned.`;
}

const INVITE_RE = new RegExp(INVITE.codePattern);
/** True for the shape of a code (8 characters of Crockford base 32, upper case). */
export function inviteCodeOk(code: string): boolean {
  return INVITE_RE.test(code);
}

export const INVITE_WORDS: Record<string, string> = {
  no_nickname: 'Choose a nickname first, then you can invite friends.',
  invite_new_limit: 'You made 3 new links today. Try again tomorrow.',
  invite_invalid: 'This invite link does not work.',
  invite_revoked: 'The owner turned this link off.',
  invite_full: 'This link has reached its limit of friends.',
  self_friend: 'This is your own link.',
  friend_limit: 'The friends list is full.',
  rate_limited: 'Too many tries. Wait a little and try again.',
};

/* ------------------------------------------------------------------ the share image (C1 #3, O1 #10) */

export type ShareFormat = 'story' | 'og';

/** The share image is for Gold and Full Art pulls only (decision D-20). */
export function shareable(edition: Edition): boolean {
  return SHARE_IMAGE.editions.includes(edition);
}

export function shareImagePath(n: number, f: ShareFormat = 'story'): string {
  return `/api/cards/share/${n}?f=${f}`;
}
