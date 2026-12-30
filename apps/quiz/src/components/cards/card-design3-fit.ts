// CARDS B1 (Mingi 2026-12-30): the face of a card is never under its frame. The photo is whole and covered into the window of the edition, so only its
// height is cropped: the one thing to choose is object-position y. This module reads the face box of the photo (card-design3-faces.json, numbers only,
// gen-card-faces.mjs) and the face-clear zone of the frame (card-design3-zones.json, measured on the frames), and keeps the card's own focal y when the
// face already shows, else the nearest one that shows it. Pure; loaded with card-design3.tsx only (NET_CARDS_DESIGN3 on).
import faces from './card-design3-faces.json';
import { ADVANCE, HOLE } from './card-design3-metrics';
import zonesData from './card-design3-zones.json';

import type { Rarity } from '@/lib/cards/types';

/** x, y, w, h in thousandths of the card file. */
export type FaceBox = readonly [number, number, number, number];

export const FACES = faces as unknown as Readonly<Record<string, FaceBox>>;
const ZONES = zonesData as unknown as Readonly<Record<Rarity, ReadonlyArray<readonly [number, number]>>>;

/** The column step of a zone, in card units (gen-card-faces.mjs STEP). */
const STEP = 10;
/** A card file is 640 x 989 (2x) or 320 x 495. */
const FILE_RATIO = 989 / 640;
/** The box of the finder runs from the brows to the chin: the forehead above it must show too. */
export const FOREHEAD = 0.12;
/** The outermost slivers of the face oval (ears) may pass under the rail. */
const EDGE_OF_OVAL = 0.25;
/** The side rails of the frames lip over the photo, or notch it, by this much at most: under it, only a face the file itself already cuts at its side. */
export const SIDE_RAIL = 45;
/** The Era year is printed over the foot of the window, at its left (card-design3.tsx SLOTS.SR.era: x 96, baseline 1186, size 98). */
const ERA_YEAR = { right: 96 + 98 * 4 * ADVANCE.name.max * 0.62, top: 1186 - 98 * 0.76 } as const;

/** The key of the photo of a card file address (".../<stem>-1x.webp"), else null (a source photo cropped by CSS: another geometry). */
export function stemOfSrc(src: string): string | null {
  const m = /\/([^/?#]+)-(?:1x|2x)\.webp(?:[?#]|$)/.exec(src);
  return m ? m[1]! : null;
}

export interface Oval { cx: number; cy: number; rx: number; ry: number }

/** Where the whole photo is drawn in the window: `s` times the window's width, its top `t` card units under the window's top (negative: cropped above). */
export interface Placement { s: number; t: number }

/** The face as an oval in card units at width `s`; its y is measured from the top of the photo. */
function ovalOf(r: Rarity, box: FaceBox, s: number): Oval {
  const [x0, , x1] = HOLE[r], w = (x1 - x0) * s, h = w * FILE_RATIO, left = x0 + (x1 - x0 - w) / 2;
  const [bx, by, bw, bh] = box;
  const top = Math.max(0, by - FOREHEAD * bh) / 1000, bottom = Math.min(1000, by + bh) / 1000;
  return { cx: left + ((bx + bw / 2) / 1000) * w, cy: ((top + bottom) / 2) * h, rx: (bw / 2000) * w, ry: ((bottom - top) / 2) * h };
}

/** How much of the photo's height the window crops when the photo is as wide as the window, in card units. */
export function cropOf(r: Rarity): number {
  const [x0, y0, x1, y1] = HOLE[r];
  return (x1 - x0) * FILE_RATIO - (y1 - y0);
}

/** The face oval on the card for a placement of the photo. */
export function faceOnCard(r: Rarity, box: FaceBox, at: Placement): Oval {
  const o = ovalOf(r, box, at.s);
  return { ...o, cy: HOLE[r][1] + at.t + o.cy };
}

/** The range of `t` at which the whole face shows in the window of `r`, the photo `s` times as wide as the window; null when there is none. */
export function clearRange(r: Rarity, box: FaceBox, s: number): readonly [number, number] | null {
  const o = ovalOf(r, box, s), [x0, y0, x1] = HOLE[r], zone = ZONES[r];
  let lo = -Infinity, hi = Infinity;
  for (let i = 0; i < zone.length; i++) {
    const cx = x0 + STEP / 2 + i * STEP;
    const d = (cx - o.cx) / o.rx;
    const half = Math.abs(d) < 1 ? Math.sqrt(1 - d * d) : 0;
    if (half <= EDGE_OF_OVAL || cx < x0 + SIDE_RAIL || cx > x1 - SIDE_RAIL) continue;
    const top = zone[i]![0];
    let bottom = zone[i]![1];
    if (r === 'SR' && cx < ERA_YEAR.right) bottom = Math.min(bottom, ERA_YEAR.top);
    if (bottom <= top) return null;
    lo = Math.max(lo, top - y0 - (o.cy - o.ry * half));
    hi = Math.min(hi, bottom - y0 - (o.cy + o.ry * half));
  }
  return lo <= hi ? [lo, hi] : null;
}

export interface Fit {
  /** object-position y, percent, for the photo covering the window. */
  fy: number;
  /** Set when covering cannot show the face: the whole photo, drawn here over a soft copy of itself. */
  place: Placement | null;
  /** The face box used; null when the photo has none. */
  box: FaceBox | null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** The narrowest a placed photo gets. */
export const MIN_SCALE = 0.5;

/** The position of a card's photo in the window of edition `r`: its own `fy` whenever the face shows there, else the nearest one that shows it, else
 *  the whole photo moved down and, only if the face still does not fit, drawn narrower. */
export function fitFace(r: Rarity, src: string | null | undefined, fy: number): Fit {
  const stem = src ? stemOfSrc(src) : null;
  const box = stem ? (FACES[stem] ?? null) : null;
  if (!box) return { fy, place: null, box: null };
  const over = cropOf(r), at = (-over * fy) / 100, full = clearRange(r, box, 1);
  if (full) {
    // whole percents of object-position inside the range
    const a = Math.max(0, Math.ceil((-full[1] / over) * 100 - 1e-9)), b = Math.min(100, Math.floor((-full[0] / over) * 100 + 1e-9));
    if (a <= b) return { fy: clamp(fy, a, b), place: null, box };
  }
  for (let k = 100; k >= MIN_SCALE * 100; k -= 2) {
    const s = k / 100, range = clearRange(r, box, s);
    if (range) return { fy, place: { s, t: Math.round(clamp(at, range[0], range[1]) * 10) / 10 }, box };
  }
  return { fy, place: null, box };
}
