// KpopCards DESIGN-2 (lane PACK): the shape and the printed masks of a booster. Geometry in percent of the pack (so it is the same at every size), the
// silhouette (serrated crimps, two notches, a pinch toward each crimp), the ragged tear line and its 16 strips, and the static masks that are painted
// once per size and kind on a canvas (the foil zones, the spot gloss, the tone-on-tone hand of the crowd, the Golden pack's black ink). Pure: no DOM except
// in the canvas functions, which run in the browser only.
import type { Rarity } from '@/lib/cards/types';

export const PACK_RATIO = 0.6;
export const CT = 7.2; // crimp height, % of H
export const CB = 7.2;
const SER = 1.25; // serration depth, % of H
const TEETH = 28;
export const TY = 11.4; // tear line, % of H
const TJ = 0.55;
export const NS = 16; // strips of the flap
const NOTCH_D = 3.2; // notch depth, % of W
const NOTCH_H = 1.5; // notch half height, % of H
const PINCH = 3;
export const STRIP_H = TY + TJ + 1.2;

/** The six gems of the editions, in a 24 x 24 box. The Gold gem is the ingot, everywhere. */
export const GEM: Record<Rarity, string> = {
  C: 'M12 5.5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13Z',
  U: 'M12 3.5l7.5 8.5-7.5 8.5L4.5 12z',
  R: 'M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z',
  SR: 'M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z',
  UR: 'M7.3 6.2h9.4l2.9 4.9H4.4zM3.9 12.4h16.2l1.9 6.2H2z',
  L: 'M10 2l1.9 6.1L18 10l-6.1 1.9L10 18l-1.9-6.1L2 10l6.1-1.9zM18.5 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z',
};
export const RARITY_ORDER: readonly Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];

const pc = (v: number): string => `${v.toFixed(3)}%`;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** A small seeded generator (the same texture on every machine). */
export function rng(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

type Pt = readonly [number, number];
// the ragged tear line: a slow wave plus small fibres, fixed so every pack tears the same way
const RAG: readonly Pt[] = (() => {
  const r = rng(11);
  const p: Pt[] = [];
  const N = 48;
  for (let i = 0; i <= N; i++) p.push([(i / N) * 100, TY + Math.sin(i * 0.61) * TJ * 0.6 + (r() - 0.5) * TJ * 1.4]);
  return p;
})();
export function ragAt(x: number): number {
  const N = RAG.length - 1;
  const t = clamp(x / 100, 0, 1) * N;
  const i = Math.min(N - 1, Math.floor(t));
  const k = t - i;
  return RAG[i]![1] * (1 - k) + RAG[i + 1]![1] * k;
}
const serAt = (x: number): number => { const t = (x / 100) * TEETH * 2; const k = t - Math.floor(t); return (Math.floor(t) % 2 ? 1 - k : k) * SER; };
const pinchAt = (y: number): number => (y <= CT || y >= 100 - CB ? 0 : PINCH * (Math.exp(-(((y - CT - 0.9) / 6.2) ** 2)) + Math.exp(-(((y - (100 - CB) + 0.9) / 6.2) ** 2))));
const notchAt = (y: number): number => (Math.abs(y - TY) < NOTCH_H ? NOTCH_D * (1 - Math.abs(y - TY) / NOTCH_H) : 0);

function sidePts(right: boolean, from: number, to: number): Pt[] {
  const X = (v: number): number => (right ? 100 - v : v);
  const ys = [CT];
  for (let y = CT + 0.5; y < 100 - CB; y += y < CT + 12 || y > 100 - CB - 12 ? 0.8 : 6) ys.push(y);
  ys.push(TY - NOTCH_H, TY, TY + NOTCH_H, 100 - CB);
  ys.sort((a, b) => a - b);
  const pts: Pt[] = [];
  for (const y of ys) if (y >= from - 0.01 && y <= to + 0.01) pts.push([X(y === CT || y === 100 - CB ? 0 : pinchAt(y) + notchAt(y)), y]);
  return pts;
}
const poly = (p: readonly Pt[]): string => `polygon(${p.map(([x, y]) => `${pc(x)} ${pc(y)}`).join(',')})`;
const teeth = (bottom: boolean): Pt[] => {
  const p: Pt[] = [];
  for (let i = 0; i <= TEETH * 2; i++) { const x = (i / (TEETH * 2)) * 100; const d = i % 2 ? SER : 0; p.push([x, bottom ? 100 - d : d]); }
  return p;
};
/** The whole pack: serrated at both ends, pinched toward the crimps, with the two V notches of the tear. */
export function polyWhole(): string { return poly([...teeth(false), ...sidePts(true, 0, 100), ...teeth(true).reverse(), ...sidePts(false, 0, 100).reverse()]); }
/** What stays after the tear: from the ragged line down. */
export function polyBody(): string { return poly([...RAG, ...sidePts(true, TY + 0.1, 100), ...teeth(true).reverse(), ...sidePts(false, TY + 0.1, 100).reverse()]); }
/** The white core of the torn film: a thin ragged band along the tear line. */
export function polyRim(): string {
  const a = RAG.map(([x, y]): Pt => [x, y - 0.12]);
  const b = RAG.slice().reverse().map(([x, y], k): Pt => [x, y + 0.42 + (k % 3 === 0 ? 0.18 : 0)]);
  return poly([...a, ...b]);
}
/** The clip of strip i of the flap, in the strip's own box (percent). */
export function polyStrip(i: number): string {
  const x0 = (i / NS) * 100, x1 = ((i + 1) / NS) * 100, w = x1 - x0;
  const lx = (x: number): number => ((x - x0) / w) * 100, ly = (y: number): number => (y / STRIP_H) * 100;
  const top: Pt[] = [[x0, serAt(x0)]];
  for (let k = 1; k < TEETH * 2; k++) { const x = (k / (TEETH * 2)) * 100; if (x > x0 && x < x1) top.push([x, k % 2 ? SER : 0]); }
  top.push([x1, serAt(x1)]);
  const bot: Pt[] = [[x1, ragAt(x1)]];
  for (let k = RAG.length - 1; k >= 0; k--) { const [x, y] = RAG[k]!; if (x > x0 && x < x1) bot.push([x, y]); }
  bot.push([x0, ragAt(x0)]);
  let pts: Pt[] = [...top, ...bot];
  if (i === 0 || i === NS - 1) {
    const side: number[] = [];
    for (let y = CT; y <= TY + TJ; y += 0.5) side.push(y);
    if (i === 0) pts = [...top, ...bot.slice(0, -1), ...side.reverse().map((y): Pt => [x0 + (y <= CT ? 0 : pinchAt(y) + notchAt(y)), y])];
    else pts = [...top, ...side.map((y): Pt => [x1 - (y <= CT ? 0 : pinchAt(y) + notchAt(y)), y]), ...bot.slice(1)];
  }
  return poly(pts.map(([x, y]): Pt => [lx(x), ly(y)]));
}

/** The whole flap as ONE piece (the light mini pack of Open 5): the serrated top, the sides down to the tear and the ragged line, in the box of the flap (percent). */
export function polyFlap(): string {
  const ly = (y: number): number => (y / STRIP_H) * 100;
  const pts: Pt[] = [...teeth(false), ...sidePts(true, 0, TY + 0.05), ...RAG.slice().reverse(), ...sidePts(false, 0, TY + 0.05).reverse()];
  return poly(pts.map(([x, y]): Pt => [x, ly(y)]));
}

/* ------------------------------------------------------------------------------------------ the Lightstick Sea */
const STAGE = { x: 0.5, y: 0.705 };
const BEAM = { axis: -103, half: 9.5 };
/** Calls fn for every lightstick dot of the sea (px of a W x H face): arcs around the stage, an aisle every ninth row, nearer rows bigger. */
export function seaDots(W: number, H: number, fn: (x: number, y: number, d: number, row: number, deg: number) => void): void {
  const sx = W * STAGE.x, sy = H * STAGE.y, top = H * 0.235;
  let row = 0;
  for (let rad = W * 0.085; rad < W * 1.32; rad += W * 0.034, row++) {
    if (row % 9 === 8) continue;
    const d = W * (0.02 - 0.008 * Math.min(1, rad / (W * 1.25)));
    const dash = d * 2.35, off = ((row * 0.37) % 1) * dash, n = Math.floor((Math.PI * rad) / dash);
    for (let k = 0; k <= n; k++) {
      const a = Math.PI + (k * dash + off) / rad;
      const x = sx + Math.cos(a) * rad, y = sy + Math.sin(a) * rad * 0.92;
      if (x < -d || x > W + d || y < top || y > sy - d * 0.6) continue;
      fn(x, y, d, row, (a * 180) / Math.PI - 360);
    }
  }
}
const inBeam = (deg: number): boolean => Math.abs(deg - BEAM.axis) < BEAM.half;

/* ------------------------------------------------------------------------------------------------ canvas textures */
let GRAIN: string | null = null;
/** A 160 px tile of film grain (light and dark specks and a few fibres), painted once. */
export function grainURL(): string {
  if (GRAIN) return GRAIN;
  const r = rng(3);
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const x = c.getContext('2d');
  if (!x) return (GRAIN = '');
  const d = x.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = r(), a = Math.abs(n - 0.5) * 2;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = n > 0.5 ? 255 : 0;
    d.data[i + 3] = Math.round(a * a * 46);
  }
  x.putImageData(d, 0, 0);
  x.globalAlpha = 0.05; x.strokeStyle = '#fff'; x.lineWidth = 0.6;
  for (let k = 0; k < 26; k++) { x.beginPath(); const a = r() * 160, b = r() * 160; x.moveTo(a, b); x.bezierCurveTo(a + 8, b + r() * 6, a + 14, b - r() * 6, a + 22, b + r() * 4); x.stroke(); }
  return (GRAIN = c.toDataURL('image/png'));
}
let BRUSH: string | null = null;
/** A fine horizontal brushing for the metal of the crimps, painted once. */
export function brushURL(): string {
  if (BRUSH) return BRUSH;
  const r = rng(5);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  if (!x) return (BRUSH = '');
  for (let y = 0; y < 64; y++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${(r() * 0.09).toFixed(3)})`; x.fillRect(0, y, 256, 1); }
  for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(255,255,255,${(r() * 0.12).toFixed(3)})`; x.fillRect(r() * 256, r() * 64, 20 + r() * 80, 0.5); }
  return (BRUSH = c.toDataURL('image/png'));
}

type Ctx = CanvasRenderingContext2D;
function drawGem(x: Ctx, r: Rarity, cx: number, cy: number, size: number): void {
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24); x.fill(new Path2D(GEM[r])); x.restore();
}
function drawHero(x: Ctx, W: number, H: number, family: string): void {
  x.save();
  x.font = `900 ${(W * 0.4).toFixed(1)}px ${family}`;
  try { x.fontStretch = 'expanded'; } catch { /* an older canvas draws the normal width */ }
  x.textBaseline = 'alphabetic';
  try { x.letterSpacing = `${(-W * 0.012).toFixed(1)}px`; } catch { /* idem */ }
  x.fillText('BV1', -W * 0.03, H * 0.874);
  x.restore();
}
function drawLadder(x: Ctx, W: number, H: number, alphaOf: (r: Rarity) => number): void {
  let gx = W * 0.075;
  const gy = H * 0.262;
  RARITY_ORDER.forEach((r, i) => { const s = W * (0.044 + i * 0.0035); x.globalAlpha = alphaOf(r); drawGem(x, r, gx + s / 2, gy, s); gx += s + W * 0.016; });
  x.globalAlpha = 1;
}

export interface PackMasks { readonly foil: string; readonly gloss: string; readonly tone?: string; readonly ink?: string }
const MASKS = new Map<string, Promise<PackMasks>>();
/**
 * The static masks of one pack size, painted once after the font loads (cached by kind and size):
 * foil = where the spot foil is (regular: the code and the seats under one beam; golden: the Holo star and the band rules);
 * gloss = the spot-gloss monogram of the six gems (regular) or fine arcs (golden); tone = the crowd in the light ink of the colourway; ink = golden: the code in black.
 */
export function packMasks(W: number, kind: 'regular' | 'golden', family: string): Promise<PackMasks> {
  const key = `${kind}:${W}:${family}`;
  const hit = MASKS.get(key);
  if (hit) return hit;
  const p = paintMasks(W, kind, family);
  MASKS.set(key, p);
  return p;
}
async function paintMasks(W: number, kind: 'regular' | 'golden', family: string): Promise<PackMasks> {
  try { await document.fonts.load(`900 ${Math.round(W * 0.43)}px ${family}`); } catch { /* the fallback face draws */ }
  const H = Math.round(W / PACK_RATIO), S = 2;
  const mk = (): [HTMLCanvasElement, Ctx] => {
    const c = document.createElement('canvas');
    c.width = Math.round(W * S); c.height = Math.round(H * S);
    const x = c.getContext('2d')!;
    x.scale(S, S); x.fillStyle = '#000'; x.strokeStyle = '#000';
    return [c, x];
  };
  const hair = Math.max(0.6, W * 0.0028);
  if (kind === 'golden') {
    const [c, x] = mk();
    drawGem(x, 'R', W * 0.155, H * 0.424, W * 0.13);
    x.fillRect(0, H * 0.352, W, hair);
    x.fillRect(0, H * 0.497 - hair, W, hair);
    x.fillRect(W * 0.075, H * 0.236, W * 0.42, hair);
    const [c2, x2] = mk();
    x2.save(); x2.translate(0, Math.max(0.5, W * 0.003)); x2.fillStyle = 'rgba(255,250,236,.8)'; drawHero(x2, W, H, family); x2.restore();
    x2.fillStyle = '#17130D'; drawHero(x2, W, H, family);
    drawLadder(x2, W, H, (r) => (r === 'C' || r === 'U' ? 0.22 : 1));
    const [c3, x3] = mk();
    x3.lineWidth = Math.max(0.45, W * 0.002);
    for (let r = W * 0.08; r < W * 1.9; r += W * 0.026) { x3.beginPath(); x3.arc(W * 1.1, H * 0.18, r, 0, Math.PI * 2); x3.stroke(); }
    return { foil: c.toDataURL('image/png'), ink: c2.toDataURL('image/png'), gloss: c3.toDataURL('image/png') };
  }
  const [c, x] = mk();
  drawHero(x, W, H, family);
  const r1 = rng(21);
  seaDots(W, H, (px, py, d, row, deg) => {
    const lit = r1();
    if (!(row < 3 || inBeam(deg))) return;
    x.globalAlpha = Math.max(0, Math.min(1, (py - H * 0.24) / (H * 0.2))) * (lit < 0.18 ? 0.55 : 1);
    x.beginPath(); x.arc(px, py, d / 2, 0, Math.PI * 2); x.fill();
  });
  x.globalAlpha = 1;
  const [c4, x4] = mk();
  const sx = W * STAGE.x, sy = H * STAGE.y;
  const bg = x4.createLinearGradient(0, sy, 0, H * 0.16);
  bg.addColorStop(0, 'rgba(0,0,0,.55)'); bg.addColorStop(0.5, 'rgba(0,0,0,.22)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
  x4.fillStyle = bg; x4.beginPath(); x4.moveTo(sx, sy);
  for (const dd of [-1, 1]) { const ang = ((BEAM.axis + dd * BEAM.half * 1.1) * Math.PI) / 180; x4.lineTo(sx + Math.cos(ang) * H, sy + Math.sin(ang) * H); }
  x4.closePath(); x4.fill();
  const r2 = rng(21);
  seaDots(W, H, (px, py, d, row, deg) => {
    const lit = r2();
    if (row < 3 || inBeam(deg)) return;
    const fade = Math.min(1, (py - H * 0.235) / (H * 0.12)) * (1 - Math.min(0.5, row / 44)) * (lit < 0.22 ? 0.45 : lit > 0.94 ? 1.25 : 1);
    x4.globalAlpha = Math.max(0, Math.min(1, fade)); x4.fillStyle = '#000'; x4.beginPath(); x4.arc(px, py, d / 2, 0, Math.PI * 2); x4.fill();
  });
  x4.globalAlpha = 1;
  const [c3, x3] = mk();
  const step = W * 0.135;
  let row = 0;
  for (let y = H * 0.09; y < H * 1.02; y += step * 0.86, row++) {
    for (let k = -1, X = (row % 2 ? step / 2 : 0) - step * 0.2; X < W + step; X += step, k++) drawGem(x3, RARITY_ORDER[(k + row * 2 + 60) % 6]!, X, y, W * 0.05);
  }
  return { foil: c.toDataURL('image/png'), tone: c4.toDataURL('image/png'), gloss: c3.toDataURL('image/png') };
}
