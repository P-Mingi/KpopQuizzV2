// Lot INSTA-1, lane B: where the image slot of each template sits, for the Canva export (the slot is cut out of the PNG: alpha 0).
// The numbers are the boards' own geometry (measured in the board rendered at its native size, see scripts/insta/render-compare.mts) and a test checks that the pixels inside
// the hole of a Canva export are fully transparent and the pixels outside are opaque.
import type { TemplateId } from './types';

export interface Hole {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  /** degrees, about (cx, cy) when given, else about the centre of the rectangle */
  readonly rotate?: number;
  readonly cx?: number;
  readonly cy?: number;
}

export const SLOT_HOLES: Partial<Readonly<Record<TemplateId, Hole>>> = {
  'news-cover': { x: 72, y: 144, width: 936, height: 452, radius: 44 },
  // image area 476 x 390 inside the 520-wide polaroid, rotated -2.5 deg; centre measured by rendering a flat-colour photo (see report)
  'explainer-cover': { x: 101.3, y: 768.7, width: 476, height: 390, radius: 0, rotate: -2.5, cx: 339.3, cy: 963.7 },
  birthday: { x: 72, y: 144, width: 936, height: 800, radius: 28 },
};
