// CARDS-DESIGN-2, lane ART: the face-safe masks of the card faces (ported from the F design module, round 2 margins of B). The focal point of a
// photo is the eye line. A generic portrait model (in % of the photo) places the face skin, the jaw, the neck and the head with its hair
// around it; each edition maps that model through its own window (object-fit cover at the focal point, then the edition's zoom around the
// focal point), so foil never lands on skin whatever the crop. Every mask is a plain string baked into the markup when the card is built:
// no custom property sits inside an image value (a var() inside an image re-substitutes and repaints every frame on a live card).
// Pure, server-safe, no state.

/** The photo's aspect (the stored files are 640 x 989). */
const PHOTO_ASPECT = 640 / 989;

/** A box of the card in card units (the card is 100 x 154.5), and the zoom applied around the focal point. */
export interface WinBox { x: number; y: number; w: number; h: number; z: number }
type MaskEdition = 'C' | 'U' | 'UR' | 'L' | 'R';
export const WIN: Record<MaskEdition, WinBox> = {
  C: { x: 4.6, y: 4.6, w: 90.8, h: 114.9, z: 1 },
  U: { x: 5, y: 5, w: 90, h: 144.5, z: 1.13 },
  UR: { x: 8.5, y: 8.5, w: 83, h: 139.4, z: 1.12 },
  L: { x: -1.9, y: -1.9, w: 103.8, h: 158.3, z: 1.05 },
  R: { x: 4.6, y: 4.6, w: 90.8, h: 145.3, z: 1.26 },
};

export interface ZoneModel { dx: number; dy: number; rx: number; ry: number; k: number }
/** Face and neck grown, then grown again until the 8-light check passed: no lit dot, ring or flare within 4 % of the card width of skin, on six photos. */
export const MODEL: Record<'face' | 'jaw' | 'neck' | 'head' | 'aura', ZoneModel> = {
  face: { dx: 0, dy: -1, rx: 54, ry: 34, k: 90 },
  jaw: { dx: 0, dy: 20, rx: 44, ry: 18, k: 85 },
  neck: { dx: 0, dy: 33, rx: 29, ry: 23, k: 85 },
  head: { dx: 0, dy: -5, rx: 33, ry: 29, k: 84 },
  aura: { dx: 0, dy: 10, rx: 44, ry: 38, k: 58 },
};

const f2 = (v: number): string => v.toFixed(2);

function cover(wb: WinBox, fx: number, fy: number): { dw: number; dh: number; ox: number; oy: number; Ox: number; Oy: number } {
  let dw: number;
  let dh: number;
  if (wb.w / wb.h > PHOTO_ASPECT) { dw = wb.w; dh = wb.w / PHOTO_ASPECT; } else { dh = wb.h; dw = wb.h * PHOTO_ASPECT; }
  return { dw, dh, ox: ((wb.w - dw) * fx) / 100, oy: ((wb.h - dh) * fy) / 100, Ox: (wb.w * fx) / 100, Oy: (wb.h * fy) / 100 };
}

/** A clear-in-the-middle ellipse (transparent at the zone, opaque outside it), for a mask, placed through the edition's window. `target` is the box the mask is drawn on. */
export function ellipseIn(r: MaskEdition, fx: number, fy: number, m: ZoneModel, target?: WinBox | { x: number; y: number; w: number; h: number }): string {
  const wb = WIN[r];
  const { dw, dh, ox, oy, Ox, Oy } = cover(wb, fx, fy);
  const px = ox + ((fx + m.dx) / 100) * dw;
  const py = oy + ((fy + m.dy) / 100) * dh;
  const cx = wb.x + Ox + (px - Ox) * wb.z;
  const cy = wb.y + Oy + (py - Oy) * wb.z;
  const rx = (m.rx / 100) * dw * wb.z;
  const ry = (m.ry / 100) * dh * wb.z;
  const t = target ?? wb;
  return `radial-gradient(${f2((rx / t.w) * 100)}% ${f2((ry / t.h) * 100)}% at ${f2(((cx - t.x) / t.w) * 100)}% ${f2(((cy - t.y) / t.h) * 100)}%,transparent ${m.k}%,#000 100%)`;
}

/** A point of the photo (in % of the photo) mapped into a target box of the card, in % of that box. */
export function pointIn(r: MaskEdition, fx: number, fy: number, px: number, py: number, target?: { x: number; y: number; w: number; h: number }): [number, number] {
  const wb = WIN[r];
  const { dw, dh, ox, oy, Ox, Oy } = cover(wb, fx, fy);
  const cx = wb.x + Ox + (ox + (px / 100) * dw - Ox) * wb.z;
  const cy = wb.y + Oy + (oy + (py / 100) * dh - Oy) * wb.z;
  const t = target ?? wb;
  return [((cx - t.x) / t.w) * 100, ((cy - t.y) / t.h) * 100];
}

/** The inner box of a Full Art card (inside its 1.6 unit rim). */
export const FA_IN = { x: 1.6, y: 1.6, w: 96.8, h: 151.3 } as const;

/** The three stacked ellipses of a face, jaw and neck, in the Full Art window. */
export const faceZones = (fx: number, fy: number, target?: { x: number; y: number; w: number; h: number }): string =>
  `${ellipseIn('L', fx, fy, MODEL.face, target)},${ellipseIn('L', fx, fy, MODEL.jaw, target)},${ellipseIn('L', fx, fy, MODEL.neck, target)}`;

/** The masks of the three Full Art light groups (aura rings, spotlight beam, prism flares), every one baked. `rx`, `ry` is the ring centre (% of the Full Art window). */
export interface FullArtMasks { aura: string; beam: string; flares: string; rx: number; ry: number; head: string }
export function fullArtMasks(fx: number, fy: number): FullArtMasks {
  const face = faceZones(fx, fy);
  const [rx, ry] = pointIn('L', fx, fy, fx, fy + 1);
  const rings = `repeating-radial-gradient(ellipse 100% 92% at ${f2(rx)}% ${f2(ry)}%,#000 0,#000 max(.6px,.34cqi),transparent max(1.2px,.66cqi),transparent max(2.4px,2.05cqi))`;
  const [ax, ay] = pointIn('L', fx, fy, fx, fy + 2);
  const aura = `radial-gradient(ellipse 66% 52% at ${f2(ax)}% ${f2(ay)}%,transparent 0 40%,rgba(0,0,0,.8) 52%,#000 66%,rgba(0,0,0,.8) 86%,rgba(0,0,0,.45) 100%)`;
  const [, hy] = pointIn('L', fx, fy, fx, fy);
  const fade = `linear-gradient(180deg,#000 0,#000 ${f2(Math.max(4, hy - 16))}%,transparent ${f2(hy + 4)}%)`;
  const head = ellipseIn('L', fx, fy, MODEL.head, { x: 6.8, y: 8, w: 86.4, h: 139.7 });
  return { aura: `${rings},${aura},${face}`, beam: `${fade},${face}`, flares: faceZones(fx, fy, FA_IN), rx, ry, head };
}

/** The mask pair CSS needs to intersect several mask layers. */
export const maskStyle = (v: string): Record<string, string> => ({ WebkitMask: v, mask: v, WebkitMaskComposite: 'source-in', maskComposite: 'intersect' });

/** The Holo wash's face-safe zone (A's rule): clean inside 72 % of an ellipse of 29 x 26.5 % (times the zoom) round the focal point. */
export const safeWash = (fx: number, fy: number, kx: number, ky: number): string =>
  `radial-gradient(ellipse ${f2(29 * kx)}% ${f2(26.5 * ky)}% at ${f2(fx)}% ${f2(fy + 1)}%,transparent 0 72%,rgba(0,0,0,.6) 84%,#000 100%)`;

/** A rounded rectangle as an SVG mask image: the Holo window's shape, in card units, stretched to the box. */
export function roundRectSvg(w: number, h: number, r: number): string {
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f2(w)} ${f2(h)}" preserveAspectRatio="none"><rect width="${f2(w)}" height="${f2(h)}" rx="${f2(r)}" fill="#000"/></svg>`)}`;
}

/** Holo geometry in card units: the photo window and the film's face parting (fractions of the window), the board ring's hole. */
export const HOLO = {
  win: { x: 4.6, y: 4.6, w: 90.8, h: 145.3, r: 2.4 },
  hole: 4.6,
  kx: 1.26 * 1.035,
  ky: 1.26,
} as const;
/** The face the film's dots part around, as fractions of the window canvas [x, y, rx, ry]. */
export const holoFace = (fx: number, fy: number): [number, number, number, number] => [fx / 100, (fy + 1) / 100, 0.21 * HOLO.kx, 0.195 * HOLO.ky];
