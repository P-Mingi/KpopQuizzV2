// CARDS-V4 (lot V4-B): the one timing table of the v4 opening (docs/chantier/cards-v4, anim/opening.js and anim/NOTES.md), and the pure rules around it:
// the real copy count of a duplicate, the words under a card, the order of the summary fan. The stage (components/cards/o4-stage.ts) reads every delay
// from here, the tests read the same table: no second copy of a time anywhere. Pure, no DOM.
import { RARITIES } from '@/lib/cards/rules';

import { FULL_ART_GUARANTEED, LABEL, bestIndex, dupKept, dupShards } from './opening-plan-v7';
import { shareImagePath } from './rhythm-view';

import type { Rarity } from '@/lib/cards/types';

/** Per edition: ch charge, F flight, turns on Y, tail after the landing, swAt and sw the band after the landing, dwell the minimum stay after a jump,
 *  tone and rest the fallback light (no WebGL light). Values of the approved prototype, in ms. */
export interface CardTiming { ch: number; F: number; turns: number; tail: number; swAt: number; sw: number; dwell: number; tone: number; rest: number }
export const T: Readonly<Record<Rarity, CardTiming>> = {
  C: { ch: 20, F: 270, turns: 1.5, tail: 300, swAt: 70, sw: 230, dwell: 60, tone: 0, rest: 0 },
  U: { ch: 40, F: 280, turns: 1.5, tail: 320, swAt: 80, sw: 240, dwell: 60, tone: 0, rest: 0 },
  R: { ch: 230, F: 300, turns: 1.5, tail: 360, swAt: 100, sw: 260, dwell: 80, tone: 0.4, rest: 0.15 },
  SR: { ch: 440, F: 330, turns: 2.5, tail: 420, swAt: 120, sw: 300, dwell: 350, tone: 0.5, rest: 0.25 },
  UR: { ch: 820, F: 370, turns: 2.5, tail: 500, swAt: 150, sw: 350, dwell: 450, tone: 0.6, rest: 0.35 },
  L: { ch: 1250, F: 420, turns: 2.5, tail: 610, swAt: 170, sw: 440, dwell: 450, tone: 0.7, rest: 0.4 },
};
/** ARR the deck turning in (ARR1 for the first card), CUT the rip, FAN the throw of the five backs, FLY a card to its slot, HOLD before a fusion, FUSE the
 *  fusion, SUM the summary, RM the fades of reduced motion. */
export const ARR = 110;
export const ARR1 = 180;
export const CUT = 130;
export const FAN = 960;
export const FLY = 330;
export const HOLD = 130;
export const FUSE = 880;
export const SUM = 900;
export const RM = 200;
/** How hard a card lands (overshoot of the scale). */
export const HIT: Readonly<Record<Rarity, number>> = { C: 0.045, U: 0.045, R: 0.05, SR: 0.058, UR: 0.075, L: 0.085 };
/** The light of the fallback (no WebGL) and of the glow behind a card. */
export const TONES: Readonly<Record<Rarity, string>> = { C: '#C9CEDB', U: '#4BE3A3', R: '#5DB2FF', SR: '#BE92FF', UR: '#FFC94D', L: '#FF76B6' };
/** Where each back lands on the pile (x px, tilt). */
export const TH: readonly (readonly [number, number])[] = [[-7, -8], [6, 7], [-5, -4], [8, 9], [-2, -6]];
/** Never more than this many white flashes in any second (real time). */
export const MAX_FLASHES = 3;
/** The safety gate of the white flashes (real time): a flash may play when fewer than MAX_FLASHES played in the second before `now`. Returns the
 *  answer and the times to keep. */
export function flashGate(times: readonly number[], now: number): { ok: boolean; times: number[] } {
  const kept = times.filter((x) => now - x < 1000);
  if (kept.length >= MAX_FLASHES) return { ok: false, times: kept };
  return { ok: true, times: [...kept, now] };
}
/** The white a flash plays: all of it when the gate let it through, none at all when the gate blocked it (never a dimmer flash). */
export const flashWhite = (ok: boolean, full: number): number => (ok ? full : 0);

/** The moments of one card, in ms from the start of its timeline: A the deck is in place, X the card leaves it, L it lands, D it is still. */
export interface RevealPlan { A: number; X: number; L: number; D: number; total: number }
export function revealPlan(r: Rarity, first: boolean, fuse: boolean): RevealPlan {
  const t = T[r];
  const A = first ? ARR1 : ARR;
  const X = A + t.ch;
  const L = X + t.F;
  const D = L + t.tail;
  return { A, X, L, D, total: fuse ? D + HOLD + FUSE : D };
}
/** From the tap on the pack to the first card still: the rip, the throw, the first card. */
export const firstStillMs = (r: Rarity): number => CUT + FAN + revealPlan(r, true, false).D;
/** From the tap that sends a card down to the next card still. */
export const nextStillMs = (r: Rarity): number => revealPlan(r, false, false).D;

const ri = (r: Rarity): number => RARITIES.indexOf(r);

/* ------------------------------------------------------------------ the real copy count */

/** One card of the pack as the opening shows it (show order). `copy` is the server's count when it sent one (OpenedCardV.copy; 0 or absent: unknown). */
export interface CopyInput { n: number; isNew: boolean; copy?: number; converted?: boolean }
/** The count a duplicate shows: x{before} turns into x{after}. null: the count is not known for sure, the card says "+1 copy" without a number. */
export interface CopyCount { before: number; after: number }
/**
 * The copies of each duplicate, before and after this pack showed it. The server's count wins when it sent one. Without it, the wallet after the open
 * (`ownedAfter`, read once the result is applied) gives the count after the LAST card of the same idol in this pack; an earlier one counts the copies of
 * the same card still to come off it, so the same card twice in one pack reads x1 then x2 then x3. Anything that does not add up, a demo pack, or a copy
 * turned into shards gives null: a number is never guessed.
 */
export function copyCounts(rows: readonly CopyInput[], ownedAfter: (n: number) => number | undefined, o: { demo?: boolean } = {}): (CopyCount | null)[] {
  return rows.map((x, i) => {
    if (x.isNew || o.demo || x.converted) return null;
    if (typeof x.copy === 'number' && Number.isInteger(x.copy) && x.copy >= 2) return { before: x.copy - 1, after: x.copy };
    const total = ownedAfter(x.n);
    if (typeof total !== 'number' || !Number.isInteger(total)) return null;
    const later = rows.slice(i + 1).filter((y) => y.n === x.n && !y.converted).length;
    const after = total - later;
    // A duplicate was owned before the pack: at least one copy before, two after. Less than that and the wallet does not match the pack (a replay, a
    // stale state): no number.
    if (after < 2) return null;
    return { before: after - 1, after };
  });
}

/* ------------------------------------------------------------------ the words under a card */

export interface O4Row { r: Rarity; isNew: boolean; converted?: boolean; shards?: number; pair?: boolean; pity?: boolean; fullArtGuarantee?: boolean }
export interface O4Tag { kind: 'ed' | 'new' | 'dup' | 'cnt' | 'note'; text: string }
/** The tags of the prototype under a card (edition, New or +1 copy, the count), then today's words of the guarantees and of a completed pair. */
export function cardTags4(x: O4Row, count: CopyCount | null, o: { demo?: boolean } = {}): O4Tag[] {
  const t: O4Tag[] = [{ kind: 'ed', text: LABEL[x.r] }];
  if (o.demo) return t;
  if (x.isNew) t.push({ kind: 'new', text: 'New' });
  else if (x.converted) t.push({ kind: 'dup', text: dupShards(x.shards ?? 0) });
  else {
    t.push({ kind: 'dup', text: '+1 copy' });
    if (count) t.push({ kind: 'cnt', text: `x${count.before}` });
  }
  if (x.pair) t.push({ kind: 'note', text: 'Completes the pair' });
  if (x.pity) t.push({ kind: 'note', text: 'Gold guarantee' });
  if (x.fullArtGuarantee) t.push({ kind: 'note', text: FULL_ART_GUARANTEED });
  return t;
}
/** Mingi 2026-12-26: the shards line of today's opening, put back under a duplicate kept in the binder, beside the real count of the merge (the number,
 *  or +1 copy when unknown). Today's exact words, plural and value (dupKept of opening-plan-v7, COPY_VALUE of the edition), without the count: the chip
 *  beside it says it, once ("Duplicate kept · worth 1 shard", "Duplicate kept · worth 5 shards"). Today's v7 line keeps its count.
 *  None for a new card, a demo, or a copy the server turned into shards (its tag already says the shards it gave). */
export function worthLine4(x: O4Row & { copy?: number }, o: { demo?: boolean } = {}): string {
  if (o.demo || x.isNew || x.converted) return '';
  return dupKept({ r: x.r, copy: 0 });
}
/** Mingi 2026-12-26: the Share button of today's summary, put back in the v4 summary with today's rule and words (v7-opening.tsx): the best card of
 *  the pack (bestIndex, the first card when all share one edition), shown from Gold up, with the invites on and never in a demo. Its story image
 *  (shareImagePath, 'story') and the label "Share Gold" or "Share Full Art". The caller adds the base path. */
export function shareOf(rows: readonly { r: Rarity; n: number }[], o: { invites: boolean; demo?: boolean }): { path: string; label: string } | null {
  if (!o.invites || o.demo || !rows.length) return null;
  const b = bestIndex(rows.map((x) => x.r));
  const best = rows[b >= 0 ? b : 0]!;
  return ri(best.r) >= 4 ? { path: shareImagePath(best.n, 'story'), label: `Share ${LABEL[best.r]}` } : null;
}
/** Whether a card plays the fusion of two copies: a duplicate kept in the binder (never one the server turned into shards, never in a demo). */
export const fuses = (x: O4Row, o: { demo?: boolean } = {}): boolean => !o.demo && !x.isNew && !x.converted;
/** The tag on a card of the summary fan. */
export function fanTag(x: O4Row, count: CopyCount | null, o: { demo?: boolean } = {}): string {
  if (o.demo) return LABEL[x.r];
  if (x.isNew) return 'New';
  if (x.converted) return `+${x.shards ?? 0}`;
  return count ? `x${count.after}` : '+1 copy';
}

/* ------------------------------------------------------------------ the summary fan */

/** The fan of the summary: the best card in the middle (the highest edition, the first of them on a tie), the others keep their order around it.
 *  pos is -2..2 for five cards. */
export function fanOrder(rars: readonly Rarity[]): { best: number; pos: number[] } {
  let b = 0;
  rars.forEach((r, i) => { if (ri(r) > ri(rars[b]!)) b = i; });
  const pos: number[] = [];
  let k = 0;
  const mid = Math.floor(rars.length / 2);
  rars.forEach((_r, i) => { if (i !== b) { if (k === mid) k++; pos[i] = k++ - mid; } });
  pos[b] = 0;
  return { best: b, pos };
}
