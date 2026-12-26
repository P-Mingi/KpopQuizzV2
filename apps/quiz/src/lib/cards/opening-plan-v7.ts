// KpopCards CARDS-UPGRADE-1, lane B: the pure plan of the v7 opening. One place for every number of docs/design/cards/upgrade-1 prototype
// pack-opening-v7.html (TL, TEAR geometry, the swipe, the shards, the layout, the summary, Open 5) and of MOTION-SPEC.md. No DOM, no timer, no
// sound: the engine (components/cards/v7-*.tsx) only runs what this file decides, so the tests drive all of it. The old opening keeps
// lib/cards/opening-plan.ts, which is frozen (the lever back behind NET_CARDS_V7_OPENING off).
// The server decides everything: nothing here draws a card or decides a result.
import { RARITIES } from '@/lib/cards/rules';
import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';

import { AFTER_HIT, FAN, SPEC, hitMs, shownMs, tapAdvances } from './opening-plan-d2';

import type { Rarity } from '@/lib/cards/types';

export const RAR = RARITIES;
export const ri = (r: Rarity): number => RARITIES.indexOf(r);
export const LABEL: Record<Rarity, string> = { C: 'Standard', U: 'Stage', R: 'Holo', SR: 'Era', UR: 'Gold', L: 'Full Art' };
export const EDITION: Record<Rarity, string> = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
/** The shards one copy is worth (today's SHARDS: C 1, U 2, R 5, SR 12, UR 30, L 80). */
export const COPY_VALUE: Record<Rarity, number> = { C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 };

/* ------------------------------------------------------------------ colours (prototype RCOL, GLOW, TONE, TEARCOL, LC) */

export const RCOL: Record<Rarity, readonly string[]> = {
  C: ['#E6E9F2', '#C9CEDB', '#8B93A7'], U: ['#12A877', '#4BE3A3', '#C9FFE9'], R: ['#2F80ED', '#5DB2FF', '#BFE3FF', '#FFFFFF'],
  SR: ['#9B59D9', '#BE92FF', '#E8457A', '#F3E6FF'], UR: ['#D99A00', '#FFC94D', '#FF9E5E', '#FFF1B8'], L: ['#FF5C9E', '#FFC24B', '#7CF29A', '#4FC3FF', '#A77BFF', '#FFFFFF'],
};
export const GLOW: Record<Rarity, string> = { C: 'rgba(201,206,219,.7)', U: 'rgba(75,227,163,.7)', R: 'rgba(93,178,255,.75)', SR: 'rgba(190,146,255,.8)', UR: 'rgba(255,201,77,.9)', L: 'rgba(255,118,182,.9)' };
export const TONE: Record<Rarity, string> = { C: '201,206,219', U: '75,227,163', R: '93,178,255', SR: '190,146,255', UR: '255,201,77', L: '255,118,182' };
export type Warn = 'UR' | 'L' | null;
export const TEARCOL: Record<'none' | 'UR' | 'L', readonly string[]> = { none: ['#FFFFFF', '#FFD6EC', '#FF8DB8', '#C9B8FF', '#9EE7FF'], UR: ['#FFF1B8', '#FFC94D', '#FF9E5E', '#FFFFFF'], L: RCOL.L };
/** The light that escapes the pack (MOTION-SPEC section 2 and 3), the warnLevel rule of today. */
export const LC: Record<'none' | 'UR' | 'L', string> = { none: '255,242,228', UR: '255,206,118', L: '255,206,118' };
export const GOLD_PACK: readonly [string, string, string] = ['#FFF1B8', '#F2B53A', '#B77A0E'];

/* ------------------------------------------------------------------ timings per edition (prototype TL) */

export interface Timeline { charge: number; flip: number; hit: number; stamp: number; dwell: number }
/** CARDS-DESIGN-2: the timings are the SPEC table of opening-plan-d2.ts (charge, flip, hit, shown, dwell); `stamp` is when the NEW mark comes after the hit. */
export const TL: Record<Rarity, Timeline> = Object.fromEntries(RARITIES.map((r) => [r, { charge: SPEC[r].charge, flip: SPEC[r].flip, hit: SPEC[r].hit, stamp: AFTER_HIT[r].mark, dwell: SPEC[r].dwell }])) as Record<Rarity, Timeline>;
/** A tap only finishes the moment from Era up; below Era it also moves on. */
export const tapAlsoAdvances = tapAdvances;
/** ms from the card becoming the top card to the hit (the face is seen). */
export const hitAt = hitMs;
/** ms from the card becoming the top card to "shown" (it can be swiped): the same for a new card and a copy. */
export const shownAt = (r: Rarity, _isNew = true): number => shownMs(r);
/** Under reduced motion the wait of a charge is a still pause of at most 600 ms, then a 200 ms cross-fade; the card is shown 200 ms later. */
export const RM_FADE = 200;
export const rmShownAt = (r: Rarity): number => (TL[r].charge ? Math.min(TL[r].charge, 600) : 0) + RM_FADE;
/** The particle slow motion of a Gold charge: factor .3 from 70 % of the charge until the hit. */
export const SLOWMO = { from: 0.7, factor: 0.3 } as const;

/** The flip of Gold (slow motion: a quick start, a long slow pass through the edge, then a snap with overshoot). */
export const GOLD_FLIP = [
  { transform: 'rotateY(0deg)', easing: 'cubic-bezier(.3,.6,.4,1)' },
  { transform: 'rotateY(70deg)', offset: 0.22, easing: 'linear' },
  { transform: 'rotateY(108deg)', offset: 0.62, easing: 'cubic-bezier(.25,1.1,.3,1.35)' },
  { transform: 'rotateY(180deg)' },
] as const;
/** The spring (damping ratio) of the flip of each edition; Gold uses GOLD_FLIP. */
export const FLIP_SPRING: Record<Rarity, number> = { C: 0.68, U: 0.68, R: 0.6, SR: 0.5, UR: 0.5, L: 0.5 };

/* ------------------------------------------------------------------ the tear (prototype TEAR geometry and gestures) */

export const TEAR_V7 = {
  strips: 16, lineY: 13.5, teeth: 1.6, serration: 1.1, swipeStart: 8, axisRatio: 0.9, cancelY: 14, span: 0.82, complete: 0.985, flingP: 0.5, flingV: 0.25, flingMs: 160,
  holdAfter: 240, holdRate: [0.75, 0.9] as const, autoMs: 520, autoMin: 160, sparksPerFrame: 4, ripeAt: 2.6, farSpan: 8,
} as const;
export const TEAR_LIGHT = LC;

/** The pose of one strip of the flap for the tear progress `p` (0 to 1), measured from the side the tear started at. `k` is the strip's rank from that side. */
export function stripPose(p: number, k: number, dir: 1 | -1, packH: number): string {
  const f = p * TEAR_V7.strips;
  const l = Math.min(1, Math.max(0, (f - k) / TEAR_V7.ripeAt));
  if (l <= 0) return '';
  const e = l * l * (3 - 2 * l);
  const far = Math.min(1, Math.max(0, (f - k - TEAR_V7.ripeAt) / TEAR_V7.farSpan));
  return `translate3d(${dir * -e * far * 3}px,${-e * packH * (0.018 + far * 0.02)}px,0) rotateX(${e * 34}deg) rotate(${dir * -(e * 3 + far * 7)}deg)`;
}
/** A swipe on the pack: starts after 8 px along x (at least .9 of y), cancelled by a vertical move of 14 px. */
export function swipeMode(dx: number, dy: number): 'swipe' | 'cancel' | null {
  if (Math.abs(dx) > TEAR_V7.swipeStart && Math.abs(dx) > Math.abs(dy) * TEAR_V7.axisRatio) return 'swipe';
  if (Math.abs(dy) > TEAR_V7.cancelY && Math.abs(dy) > Math.abs(dx)) return 'cancel';
  return null;
}
/** The progress of a swipe: it only grows (paper does not un-tear). */
export const swipeProgress = (p0: number, dir: 1 | -1, dx: number, packW: number): number => Math.min(1, Math.max(0, p0 + (dir * dx) / (packW * TEAR_V7.span)));
/** A release finishes the tear by itself when p >= .5 and the speed along the tear is >= .25 px/ms. */
export const releaseFinishes = (p: number, vx: number, dir: 1 | -1): boolean => p >= TEAR_V7.flingP && vx * dir > TEAR_V7.flingV;
/** The tear plays by itself from `p` over max(160, (1 - p) * 520) ms, cubic in-out. */
export const autoTearMs = (p: number): number => Math.max(TEAR_V7.autoMin, (1 - p) * TEAR_V7.autoMs);
export const inOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
/** Press and hold: dp/dt per second. */
export const holdRate = (p: number): number => TEAR_V7.holdRate[0] + p * TEAR_V7.holdRate[1];
/** The sparks of one frame of the tear: at most 4, about 70 for a full tear. */
export const tearSparks = (dp: number): number => Math.min(TEAR_V7.sparksPerFrame, Math.ceil(dp * 70));

export const SWIPE = { start: 8, flingDist: 0.28, flingV: 0.45, minDist: 24, follow: { y: 0.55, rot: 0.06, rotMax: 22 }, flingMin: 1600, flingTravel: 0.42, flingMs: 420, backMs: 460 } as const;
/** A drag is a fling when it went further than .28 of the card width, or fast (.45 px/ms) with more than 24 px. */
export const isFling = (dist: number, speed: number, cardW: number): boolean => dist > cardW * SWIPE.flingDist || (speed > SWIPE.flingV && dist > SWIPE.minDist);
export const NEXT_AFTER = { fling: 300, shatter: 420, reduced: 220 } as const;

export const VIBE_V7 = {
  tearTick: 6, tear: [18], C: null, U: [8], R: [12], SR: [16, 40, 16], SRcharge: [10, 40, 10], URcharge: [8, 70, 8, 70, 8, 70, 8], UR: [30, 40, 60],
  Lcharge: [10, 60, 10, 60, 10, 60, 10, 60, 10], cannon: [20], L: [30, 40, 30, 40, 140], stamp: [12], crack: [6, 30, 6, 30, 6], fling: [5], warn: [12, 80, 12], land: [10], warnTear: [18, 40, 24],
} as const;

/** The warn level of a pack: Gold or Full Art in it (today's rule). */
export function warnOf(rars: readonly Rarity[]): Warn {
  const m = Math.max(...rars.map(ri));
  return m === 5 ? 'L' : m === 4 ? 'UR' : null;
}
/** The best card to hold up: its index, or -1 when every card is of one rarity (spotlightIndex). The first of them on a tie. */
export function bestIndex(rars: readonly Rarity[]): number {
  let b = 0;
  let lo = 9;
  rars.forEach((r, i) => { lo = Math.min(lo, ri(r)); if (ri(r) > ri(rars[b]!)) b = i; });
  return ri(rars[b]!) > lo ? b : -1;
}

/** The pile: the cards lower in the pile are offset by depth. */
export function stackPose(depth: number): string {
  return depth <= 0 ? 'none' : `translate3d(${depth * 2.5}px,${depth * 5}px,0) rotate(${(depth % 2 ? 1 : -1) * depth * 1.3}deg) scale(${1 - depth * 0.018})`;
}

/* ------------------------------------------------------------------ the layout (prototype layout(), MOTION-SPEC section 4) */

export interface Layout {
  vw: number; vh: number; desk: boolean; hudH: number; botH: number; packW: number; packH: number; cardW: number; cardH: number; cy: number; labelY: number; hintY: number; slotW: number; floorY: number;
}
export function layoutV7(vw: number, vh: number): Layout {
  const desk = vw >= 900;
  const hudH = 60;
  const botH = desk ? 158 : 150;
  const packW = Math.round(Math.max(0, Math.min(desk ? 290 : 250, vw * 0.6, (vh - 380) * 0.625)));
  const packH = Math.round(packW / 0.625);
  const cardW = Math.round(Math.max(0, Math.min(desk ? 330 : 320, vw * 0.74, (vh - 400) * 0.647)));
  const cardH = Math.round(cardW / 0.647);
  const cy = Math.round(hudH + (vh - hudH - botH) / 2 - 4);
  const labelY = Math.round(cy + cardH / 2 + 14);
  const hintY = Math.round(Math.max(labelY + 44, cy + packH / 2 + 40));
  return { vw, vh, desk, hudH, botH, packW, packH, cardW, cardH, cy, labelY, hintY, slotW: desk ? 54 : 46, floorY: Math.round(cy + packH / 2 + packH * 0.07) };
}

/** The Full Art takeover: the card sits under the typed name and above its four lines (rarity, ladder, first, tags), as big as the screen allows (scale between .8 and 1.3). */
export function takeoverScale(L: Layout): { s: number; dy: number } {
  const nameBottom = L.hudH + L.vh * 0.02 + 57;
  const avail = L.vh - 152 - nameBottom - 14;
  const s = Math.min(1.3, Math.max(0.8, Math.min(avail / L.cardH, (L.vw * 0.88) / L.cardW)));
  const centre = nameBottom + 14 + (L.cardH * s) / 2;
  return { s: +s.toFixed(3), dy: Math.round(centre - L.cy) };
}

export interface SummaryGeom { w: number; h: number; pos: { x: number; y: number; rot: number; s: number; z: number }[]; titleY: number; totY: number; actY: number; rowY: number; lift: number; ladder: boolean; progress: boolean }
/** What U1 W1 adds to the summary: the idol ladder under the headline, the progress chips under the totals, and rows of totals beyond the first one. */
export interface SummaryMore { ladder?: boolean; progress?: boolean; rows?: number }
/** The summary row: a fan on phones, a straight row on desktop; the best card in the centre, held up. A short screen (an iPhone in
 *  Safari gives 664 px) first gets smaller cards, then loses the progress chips, then the ladder: the buttons are never pushed off the screen. */
export function summaryGeom(L: Layout, n: number, bestPos: number, extra = 0, more?: SummaryMore): SummaryGeom {
  if (!more) return summaryAt(L, n, bestPos, extra, 64, L.vw < 420 ? 80 : 42).geom;
  const totals = 42 + 42 * (more.rows ?? 0);
  const tries: [boolean, boolean, readonly number[]][] = [[!!more.ladder, !!more.progress, FIT], [!!more.ladder, false, FIT], [false, false, [...FIT, 0.75, 0.7]]];
  let geom: SummaryGeom | null = null;
  for (const [ladder, progress, scales] of tries) for (const k of scales) {
    const at = summaryAt(L, n, bestPos, extra, 64 + (ladder ? 34 : 0), totals + (progress ? 52 : 0), k);
    geom = { ...at.geom, ladder, progress };
    if (at.fits) return geom;
  }
  return geom!;
}
/** The sizes the cards of the summary may take to make room, from the plain one down. */
const FIT = [1, 0.95, 0.9, 0.85, 0.8] as const;
function summaryAt(L: Layout, n: number, bestPos: number, extra: number, titleH: number, chipsH: number, k0 = 1): { geom: SummaryGeom; fits: boolean } {
  const desk = L.desk;
  const w = Math.round((desk ? Math.min(178, (L.vw - 260) / 5.6) : Math.min(FAN.card, L.vw * 0.27)) * k0);
  const h = Math.round(w / 0.647);
  const gap = desk ? w * 1.14 : Math.min(w * 0.58, (L.vw / 2 - 14 - w * 0.56) / 2);
  const lift = desk ? 44 : FAN.lift;
  const bs = desk ? 1.16 : FAN.best / FAN.card;
  const actH = 56;
  const block = titleH + 26 + (h * bs - h) / 2 + lift + h + 26 + (desk ? 30 : 60) + chipsH + 18 + actH + extra;
  const top = Math.max(L.hudH + 10, L.hudH + (L.vh - L.hudH - 20 - block) / 2);
  const rowY = top + titleH + 26 + (h * bs - h) / 2 + lift + h / 2;
  const pos: SummaryGeom['pos'] = [];
  for (let k = 0; k < n; k++) {
    const o = k - (n - 1) / 2;
    const best = k === bestPos;
    pos.push({ x: L.vw / 2 + o * gap, y: rowY + (desk ? 0 : Math.abs(o) * Math.abs(o) * 6) - (best ? lift : 0), rot: best ? 0 : desk ? 0 : o * FAN.tilt, s: best ? bs : 1, z: best ? 20 : 10 - Math.abs(o) });
  }
  return { geom: { w, h, pos, titleY: top, totY: rowY + h / 2 + 30 + (desk ? 0 : 30), actY: rowY + h / 2 + 30 + chipsH + 18 + (desk ? 0 : 30), rowY, lift, ladder: false, progress: false }, fits: L.hudH + 10 + block <= L.vh - 8 };
}
/** The order of the summary row: the best card in the centre, the others in draw order around it. */
export function summaryOrder(rars: readonly Rarity[]): { order: number[]; bestPos: number } {
  const bi = bestIndex(rars);
  let order = rars.map((_, i) => i);
  if (bi >= 0) { order = order.filter((i) => i !== bi); order.splice(Math.floor(rars.length / 2), 0, bi); }
  return { order, bestPos: bi >= 0 ? order.indexOf(bi) : -1 };
}

export interface GridGeom { w: number; h: number; pos: { x: number; y: number }[]; top: number; bottom: number; titleY: number; cols: number; ladder: boolean }
/** Open 5: 25 cards in a grid of 5 columns on phones and 10 on desktop; it shrinks to fit the height. */
/** `extra`: px kept under the buttons for the lines the summary adds (a second row of buttons, the idol link). 0 is the prototype's own layout. */
export function gridGeom(L: Layout, n: number, extra = 0, ladder = false): GridGeom {
  const desk = L.desk;
  const cols = desk ? 10 : 5;
  const rows = Math.ceil(n / cols);
  const gapX = desk ? 14 : 8;
  const gapY = desk ? 22 : 13;
  const titleH = 50 + (ladder ? 34 : 0);
  const below = (L.vw < 420 ? 80 + 18 + 56 : 42 + 18 + 56) + extra;
  const availH = L.vh - L.hudH - titleH - below - 40;
  let w = Math.min(desk ? 100 : 68, (L.vw - 32 - (cols - 1) * gapX) / cols);
  const hFor = (ww: number): number => rows * (ww / 0.647) + (rows - 1) * gapY;
  while (hFor(w) > availH && w > 44) w -= 1;
  w = Math.floor(w);
  // The idol ladder under the headline is left out before the grid is made to overflow.
  if (ladder && hFor(w) > availH) return gridGeom(L, n, extra);
  const h = Math.round(w / 0.647);
  const gh = hFor(w);
  const top = L.hudH + titleH + Math.max(6, (availH - gh) / 2);
  const pos: GridGeom['pos'] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const inRow = Math.min(cols, n - row * cols);
    const rowW = inRow * w + (inRow - 1) * gapX;
    pos.push({ x: (L.vw - rowW) / 2 + col * (w + gapX), y: top + row * (h + gapY) });
  }
  return { w, h, pos, top, bottom: top + gh, titleY: top - titleH, cols, ladder };
}
/** The mini packs of Open 5: width and spread. */
export function miniPacks(L: Layout, n = 5): { mpW: number; spread: number } {
  const mpW = Math.round(Math.min(L.desk ? 132 : 96, (L.vw - 24) / 4.6));
  return { mpW, spread: L.desk ? mpW * 1.2 : Math.min(mpW * 0.9, (L.vw - 24 - mpW * 1.12) / Math.max(1, n - 1)) };
}
/** The order of the 25 cards: the best first (rarity, then new before copy, then draw order); the grid turns them from the last to the best. */
export function gridOrder<T extends { r: Rarity; isNew: boolean }>(rows: readonly T[]): { c: T; i: number }[] {
  return rows.map((c, i) => ({ c, i })).sort((a, b) => ri(b.c.r) - ri(a.c.r) || Number(b.c.isNew) - Number(a.c.isNew) || a.i - b.i);
}
export const MULTI_V7 = { deal: 26, dealDelay: 300, dealSettle: 420, turnStep: 45, highExtra: 260, bestCharge: 560, bestChargeWait: 600, summaryAfter: { high: 1500, plain: 700, reduced: 220 }, tearStagger: 110, rmDealt: 220 } as const;

/* ------------------------------------------------------------------ sounds (the notes of the prototype Snd, as data) */

/** The sparkle notes per edition (Hz), on a C major pentatonic, 70 ms apart, the last one long. */
export const SPARKLE_NOTES: readonly (readonly number[])[] = [[1568], [1319, 1760], [1319, 1568, 2093], [1047, 1319, 1568, 2093], [1319, 1568, 2093, 2637], [1568, 2093, 2637, 3136]];
export const FANFARE_GOLD = { intro: [[523.25, 0, 0.13], [659.25, 0.12, 0.13], [783.99, 0.24, 0.13]], chord: [523.25, 659.25, 783.99, 1046.5], chordAt: 0.38, chordSec: 1.25 } as const;
export const FANFARE_FULL = { intro: [[392, 0, 0.12], [523.25, 0.11, 0.12], [659.25, 0.22, 0.12], [783.99, 0.33, 0.14]], chord: [523.25, 659.25, 783.99, 1046.5, 1318.5], chordAt: 0.48, chordSec: 1.6, arpeggio: 10 } as const;

/* ------------------------------------------------------------------ the shards of a copy (prototype triangles(), shatter()) */

export const SHARDS_V7 = { cols: 3, rows: 4, pieces: 24, hideAt: 110, stagger: 14, durMin: 760, durMax: 900, crackMs: 90 } as const;
/** The 3 x 4 mesh of 24 triangles with jittered inner points, in percent of the card. `rnd(a, b)` is the random source. */
export function triangles(rnd: (a: number, b: number) => number): [number, number][][] {
  const { cols, rows } = SHARDS_V7;
  const pts: [number, number][][] = [];
  for (let y = 0; y <= rows; y++) {
    const row: [number, number][] = [];
    for (let x = 0; x <= cols; x++) {
      const edgeX = x === 0 || x === cols;
      const edgeY = y === 0 || y === rows;
      row.push([(x / cols) * 100 + (edgeX ? 0 : rnd(-9, 9)), (y / rows) * 100 + (edgeY ? 0 : rnd(-6, 6))]);
    }
    pts.push(row);
  }
  const tris: [number, number][][] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const a = pts[y]![x]!;
      const b = pts[y]![x + 1]!;
      const c = pts[y + 1]![x + 1]!;
      const d = pts[y + 1]![x]!;
      if ((x + y) % 2) tris.push([a, b, c], [a, c, d]);
      else tris.push([a, b, d], [b, c, d]);
    }
  }
  return tris;
}

/* ------------------------------------------------------------------ what the server told, as the opening shows it */

/** One card of the opening: the server's card and what it said about it. */
export interface RowV7 {
  r: Rarity;
  isNew: boolean;
  /** The copy this card is for the player after the draw (1 = new). 0 when the server did not say (the flag is off): the words then leave the count out. */
  copy: number;
  /** The copy became shards at the reveal (NET_CARDS_AUTO_SHARDS effective). */
  converted: boolean;
  /** The shards it gave when converted, else what it would be worth. */
  shards: number;
  kept: boolean;
  wished: boolean;
  fullArtGuarantee: boolean;
  /** The Gold guarantee fired for this card. */
  pity: boolean;
  /** Completes a pair or a set. */
  pair: boolean;
  name: string;
}

export function rowValue(x: Pick<RowV7, 'r' | 'converted' | 'shards'>): number {
  return x.converted ? x.shards : COPY_VALUE[x.r];
}

export const fill = (t: string, v: Record<string, string | number>): string => t.replace(/\{(\w+)\}/g, (_m, k: string) => String(v[k] ?? ''));
export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** The line under a duplicate kept in the binder: the copy it is when the server said so, and what one copy of its edition is worth (COPY_VALUE).
 *  Also drawn by the v4 opening (opening4-plan.ts worthLine4), so both say the same words. */
export const dupKept = (x: Pick<RowV7, 'r' | 'copy'>): string =>
  `Duplicate kept · ${x.copy > 1 ? `x${x.copy} · ` : ''}worth ${COPY_VALUE[x.r]} shard${COPY_VALUE[x.r] > 1 ? 's' : ''}`;

/** The words under a card once it is shown: the edition, then New, or the duplicate line. The Gold guarantee, the Full Art guarantee and the wished flag join the row. */
export function cardTags(x: RowV7, demo: boolean): { kind: string; text: string }[] {
  const t: { kind: string; text: string }[] = [{ kind: `t-${x.r}`, text: LABEL[x.r] }];
  if (demo) return t;
  // CARDS-DESIGN-2: New is quieter than the rarity: a small chip below Holo, an ink stamp from Holo (the engine draws it after the rarity line), never a tag here.
  if (x.isNew) { if (ri(x.r) < 2) t.push({ kind: 'new', text: 'New' }); }
  else if (x.converted) t.push({ kind: 'dup', text: dupShards(x.shards) });
  else t.push({ kind: 'dup', text: dupKept(x) });
  if (x.pair) t.push({ kind: 'half', text: 'Completes the pair' });
  if (x.pity) t.push({ kind: 'pity', text: 'Gold guarantee' });
  if (x.fullArtGuarantee) t.push({ kind: 'pity', text: FULL_ART_GUARANTEED });
  return t;
}
export const FULL_ART_GUARANTEED = 'Full Art guaranteed';
export const wishedToast = (name: string, r: Rarity): string => fill(UPGRADE_COPY.wishedToast, { name, edition: LABEL[r] });

/** The hint under the card while it shows: a Full Art takes any tap, the others the swipe. */
export function shownHint(r: Rarity, i: number, len: number, touch: boolean): string {
  const verb = touch ? 'Swipe' : 'Drag';
  return ri(r) === 5 ? `<b>${verb} or tap</b> to continue · ${i + 1} of ${len}` : `<b>${verb} the card away</b> ${i === len - 1 ? 'to see your pull' : 'for the next one'} · ${i + 1} of ${len}`;
}
export function packHint(touch: boolean, golden: boolean): string {
  if (golden) return '<b>A golden pack:</b> its fifth card is Holo or better';
  return `<b>${touch ? 'Swipe' : 'Drag'} across the top</b> to open · or press and hold`;
}
export function chargeHint(r: Rarity): string {
  return ri(r) >= 5 ? `<b>${LABEL.L}</b> on its way` : ri(r) === 4 ? `<b>${LABEL.UR}</b> or better` : ri(r) === 3 ? `<b>${LABEL.SR}</b> or better` : '';
}

/** A piece of a total chip: bold number or word, or plain text; `cls` colours the best rarity. */
export interface TotPart { t: string; b?: boolean; cls?: string }
export interface SummaryText {
  title: string;
  newN: number;
  dupN: number;
  /** Total shards of the duplicates (gained when converted, else what they are worth). */
  dupValue: number;
  best: Rarity;
  conv: boolean;
  totals: { kind: 'new' | 'dup' | 'best'; parts: TotPart[] }[];
}
/** The summary's words (UX-1 GLOSS2: one noun, "duplicate"). `conv` says the shards were added. The title of a pull with no new card says what happened to the duplicates. */
export function summaryText(rows: readonly RowV7[], opts: { multi: boolean; demo: boolean }): SummaryText {
  const newN = rows.filter((x) => x.isNew).length;
  const dups = rows.filter((x) => !x.isNew);
  const conv = dups.length > 0 && dups.every((x) => x.converted);
  const dupValue = dups.reduce((s, x) => s + rowValue(x), 0);
  const best = rows.reduce<Rarity>((b, x) => (ri(x.r) > ri(b) ? x.r : b), rows[0]?.r ?? 'C');
  let title: string;
  if (opts.demo) title = 'Your demo pack';
  else if (newN) title = `${newN} new card${newN > 1 ? 's' : ''} for your collection`;
  else title = conv ? fill(UPGRADE_COPY.noNewCards, { n: dupValue }) : 'Only duplicates this time';
  const totals: SummaryText['totals'] = [];
  if (!opts.demo) {
    totals.push({ kind: 'new', parts: [{ t: String(newN), b: true }, { t: 'new' }] });
    if (dups.length) {
      totals.push({ kind: 'dup', parts: conv
        ? [{ t: String(dups.length), b: true }, { t: `${plural(dups.length, 'duplicate', 'duplicates')}, +${dupValue} shard${dupValue > 1 ? 's' : ''}` }]
        : [{ t: String(dups.length), b: true }, { t: `${plural(dups.length, 'duplicate', 'duplicates')}, worth ${dupValue} shard${dupValue > 1 ? 's' : ''}` }] });
    }
  }
  totals.push({ kind: 'best', parts: [{ t: 'Best: ' }, { t: LABEL[best], b: true, cls: `v7-rt-${best}` }] });
  return { title, newN, dupN: dups.length, dupValue, best, conv, totals };
}
/** The chip over a summary card: New, or what the duplicate did. */
export function chipText(x: RowV7): { cls: 'new' | 'dup'; text: string } {
  if (x.isNew) return { cls: 'new', text: 'New' };
  return { cls: 'dup', text: x.converted ? `+${x.shards} shard${x.shards > 1 ? 's' : ''}` : (x.copy > 1 ? `x${x.copy} duplicate` : 'duplicate') };
}
/** The words of a converted duplicate, the spec's text with one shard said in the singular ("Duplicate: +1 shard"). */
export const dupShards = (n: number): string => fill(UPGRADE_COPY.copyShards, { n }).replace(/ \+1 shards$/, ' +1 shard');
/** The toast when a duplicate's shards arrive: the words of the spec when the server converted it. */
export function arrivalToast(v: number, converted: boolean): string {
  return converted ? dupShards(v) : `Duplicate worth +${v} shard${v > 1 ? 's' : ''}`;
}
/** The Full Art odds chip: "0.3% of cards, 1 in 333", the same as today's stamp; null when the odds are not known. */
export function oddsChip(odds: number | null | undefined): string | null {
  return odds && odds > 0 ? `${odds}% of cards · 1 in ${Math.round(100 / odds)}` : null;
}

/** The "Bonus pack ready" offer of the summary (RHYTHM): shown when the server says bonus packs still wait. */
export const BONUS_OFFER = 'Bonus pack ready';

/** Order in which the summary mounts its pieces: with motion, one per frame, the words of the summary after the second card (so the
 *  style and layout of five cards and of the words never fall in one frame); with reduced motion, all at once, the words first. */
export function summaryMountPlan(n: number, reduced: boolean): ('announce' | number)[] {
  const cards = Array.from({ length: n }, (_, k) => k);
  if (reduced) return ['announce', ...cards];
  const at = Math.min(2, n);
  return [...cards.slice(0, at), 'announce', ...cards.slice(at)];
}
