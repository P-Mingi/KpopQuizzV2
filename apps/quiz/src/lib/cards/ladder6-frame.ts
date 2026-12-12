// Bunnyverse Cards, lot CARDS-LADDER-6: the fallback of the six editions. When a person has fewer good photos than editions, one photo may sit on two
// editions, each time as a DIFFERENT framing of it (owner yes 2026-12-10, both forms):
//   - a centre shift: the same window, moved sideways, when the photo leaves 12 percent of the window free on one side (aspect 0.725 or more for a first window at an edge, 0.80 for a centred one);
//   - a zoom: a smaller window around the same point (cards_photos.zoom, an additive column of 143), otherwise.
// A framing is the crop box the owner's script really cuts (card-geometry.mjs cardBox, through card-files.mjs cutPlan), never a guess.
//
// "Different" (the 12 percent rule): two windows of one photo are two framings when the widths differ by 12 percent or more (of the wider), or the
// centres are 12 percent or more of the narrower window apart (sideways or up and down), AND the face point sits inside both windows (otherwise the
// face leaves one card). Everything here is pure: no row is read, no file is cut. Geometry only, no name, no date.
import { CARD_RATIO, MIN_2X, ZOOM_MAX, cardBox, zoomOf } from '../../../scripts/cards/card-geometry.mjs';

export interface Box { left: number; top: number; width: number; height: number }
export interface Framing { fx: number; fy: number; zoom: number | null }
export interface Second extends Framing { kind: 'shift' | 'zoom'; box: Box }

/** The two windows are different framings when they differ by this share (of the wider window, or of the narrower one for the centres). */
export const DIFF_SHARE = 0.12;
/** A photo whose widest window leaves 12 percent of its width free: a shift is possible from a window at an edge. From a centred window it needs room on one side, aspect 0.80 (1.24 times the card ratio). */
export const SHIFT_ASPECT = CARD_RATIO * (1 + DIFF_SHARE);
/** Where the face sits in a window, as a share of its width and of its height (a portrait: near the top third). */
export const FACE_AT = { x: 0.5, y: 0.3 } as const;

export const boxOf = (w: number, h: number, f: Framing): Box => cardBox(w, h, f.fx, f.fy, f.zoom) as Box;

/** The face point of a framing: its FACE_AT spot inside the window, in photo pixels. */
export const faceOf = (b: Box): { x: number; y: number } => ({ x: b.left + b.width * FACE_AT.x, y: b.top + b.height * FACE_AT.y });

const inside = (b: Box, p: { x: number; y: number }): boolean => p.x >= b.left && p.x <= b.left + b.width && p.y >= b.top && p.y <= b.top + b.height;

/** True when `b` is a different framing from `a` for the face point `p` (the 12 percent rule, see the top of this file). */
export function differs(a: Box, b: Box, p: { x: number; y: number }): boolean {
  if (!inside(a, p) || !inside(b, p)) return false;
  const wide = Math.max(a.width, b.width);
  const narrow = Math.min(a.width, b.width);
  const high = Math.min(a.height, b.height);
  if (Math.abs(a.width - b.width) >= DIFF_SHARE * wide) return true;
  const dx = Math.abs(a.left + a.width / 2 - (b.left + b.width / 2));
  const dy = Math.abs(a.top + a.height / 2 - (b.top + b.height / 2));
  return dx >= DIFF_SHARE * narrow || dy >= DIFF_SHARE * high;
}

/** The share the focal point (0 to 100) must have for the window to sit at `left` (inverse of windowBox, rounded; the caller checks the box). */
const shareFor = (left: number, free: number): number => (free <= 0 ? 50 : Math.max(0, Math.min(100, Math.round((left * 100) / free))));

/** Smallest window, in px, a framing may have: WINDOW_PX (300) for a look-3-or-better card, MIN_2X (640) for a Full Art. */
export const WINDOW_PX = 300;
export const minWindow = (fullArt: boolean): number => (fullArt ? MIN_2X : WINDOW_PX);

/**
 * The second framing of a w x h photo whose first framing is `first` (null zoom: today's widest window). A centre shift when the photo leaves room,
 * else a zoom around the face point; null when neither keeps the window at `minPx` or more. A shift never leaves the photo; a zoom is centred on the
 * face point with the face at FACE_AT of the window, then pushed back inside the photo.
 */
export function secondFraming(w: number, h: number, first: Framing, minPx: number = WINDOW_PX): Second | null {
  const a = boxOf(w, h, first);
  const p = faceOf(a);
  const free = w - a.width;
  // a centre shift, only from a window that is the widest one
  if (zoomOf(first.zoom) === 100 && free >= DIFF_SHARE * a.width + 1) {
    const room = [a.left, free - a.left]; // room on the left, on the right
    const sides = room[1]! >= room[0]! ? [1, -1] : [-1, 1];
    for (const side of sides) {
      if (room[side === 1 ? 1 : 0]! < DIFF_SHARE * a.width) continue;
      for (let step = Math.ceil(DIFF_SHARE * a.width); step <= Math.floor(room[side === 1 ? 1 : 0]!); step++) {
        const left = a.left + side * step;
        let fx = shareFor(left, free);
        for (let tries = 0; tries < 4; tries++) {
          const f: Framing = { fx, fy: first.fy, zoom: null };
          const b = boxOf(w, h, f);
          if (differs(a, b, p) && b.width >= minPx) return { ...f, kind: 'shift', box: b };
          fx = Math.max(0, Math.min(100, fx + (side === 1 ? 1 : -1)));
        }
      }
    }
  }
  // a zoom: the smallest zoom whose window is 12 percent narrower, centred on the face point
  const z0 = zoomOf(first.zoom);
  for (let z = Math.max(z0 + 1, Math.ceil(100 / (1 - DIFF_SHARE) * z0 / 100)); z <= ZOOM_MAX; z++) {
    const probe = boxOf(w, h, { fx: 50, fy: 50, zoom: z });
    if (probe.width < minPx) break;
    const left = Math.max(0, Math.min(w - probe.width, Math.round(p.x - probe.width * FACE_AT.x)));
    const top = Math.max(0, Math.min(h - probe.height, Math.round(p.y - probe.height * FACE_AT.y)));
    const f: Framing = { fx: shareFor(left, w - probe.width), fy: shareFor(top, h - probe.height), zoom: z };
    const b = boxOf(w, h, f);
    if (b.width >= minPx && differs(a, b, p)) return { ...f, kind: 'zoom', box: b };
  }
  return null;
}

/** True when no two framings of the list are the same (pairwise, with the face point of the first one of the pair). Photos are compared one by one. */
export function allDifferent(w: number, h: number, list: readonly Framing[]): boolean {
  const boxes = list.map((f) => boxOf(w, h, f));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) if (!differs(boxes[i]!, boxes[j]!, faceOf(boxes[i]!))) return false;
  }
  return true;
}

/** The window width of a framing (the file the script cuts is as wide), and the 2x flag a catalog row carries: true when the card would be upscaled. */
export const windowWidth = (w: number, h: number, f: Framing): number => boxOf(w, h, f).width;
export const small2xOf = (w: number, h: number, f: Framing): boolean => windowWidth(w, h, f) < MIN_2X;
