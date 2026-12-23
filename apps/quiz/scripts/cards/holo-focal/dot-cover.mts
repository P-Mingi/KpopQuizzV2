// CARDS-C1b proof: the share of the Holo film's dot area that lands on the measured face, before and after the new focal point. Real oceanDots, real window geometry.
//   esbuild-bundle or tsx: tsx dot-cover.mts <pairs.json>   pairs: [{ num, b: [fx, fy], a: [fx, fy], face: {x,y,w,h} }]
import { readFileSync } from 'node:fs';
import { oceanDots } from '../../../src/components/cards/card-bake';
import { HOLO, holoFace, pointIn } from '../../../src/components/cards/face-masks';

type P = { num: string; b: number[]; a: number[]; face: { x: number; y: number; w: number; h: number } | null };
const pairs = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as P[];
const w = HOLO.win, ppu = 2, W = Math.round(w.w * ppu), H = Math.round(w.h * ppu);
const T = { x: w.x, y: w.y, w: w.w, h: w.h };
const nominal = oceanDots(W, H, null);
function cover(fx: number, fy: number, face: P['face']): number {
  if (!face) return NaN;
  // the face rectangle in window pixels (the photo point goes through the Holo window: cover crop at fx,fy then zoom 1.26 around it)
  const [x0, y0] = pointIn('R', fx, fy, face.x * 100, face.y * 100, T);
  const [x1, y1] = pointIn('R', fx, fy, (face.x + face.w) * 100, (face.y + face.h) * 100, T);
  const rect = { x0: (x0 / 100) * W, x1: (x1 / 100) * W, y0: (y0 / 100) * H, y1: (y1 / 100) * H };
  const inR = (d: number[]): boolean => d[0]! >= rect.x0 && d[0]! <= rect.x1 && d[1]! >= rect.y0 && d[1]! <= rect.y1;
  const area = (list: number[][]): number => list.filter(inR).reduce((s, d) => s + d[2]! ** 2, 0);
  const full = area(nominal as number[][]);
  const real = area(oceanDots(W, H, holoFace(fx, fy)) as number[][]);
  return full > 0 ? real / full : 0;
}
const rows = pairs.map((p) => ({ num: p.num, before: cover(p.b[0]!, p.b[1]!, p.face), after: cover(p.a[0]!, p.a[1]!, p.face) }));
console.log(JSON.stringify(rows));
