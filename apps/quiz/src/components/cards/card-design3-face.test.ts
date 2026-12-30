// CARDS B1 (Mingi 2026-12-30): the face is never under the frame, on every card of the game with a photo file (docs/design/cards/data/card-photos.csv: card,
// edition, photo; no picture in git) in all six editions. Checked against the pixels of the frames themselves, not against the zones the fit reads.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';

import { RARITIES } from '@/lib/cards/rules';

import { windowsOf, zones } from '../../../scripts/cards/gen-card-faces.mjs';
import { Design3Card } from './card-design3';
import { FACES, SIDE_RAIL, faceOnCard, fitFace, cropOf, stemOfSrc } from './card-design3-fit';
import { SIX } from './card-design3-fixture';
import { HOLE, WIN } from './card-design3-metrics';
import zonesData from './card-design3-zones.json';

import type { Rarity } from '@/lib/cards/types';

const ROOT = new URL('../../../../../', import.meta.url);
const CARDS = fs.readFileSync(new URL('docs/design/cards/data/card-photos.csv', ROOT), 'utf8').trim().split('\n').slice(1)
  .map((l) => { const [card, rarity, photo] = l.split(','); return { card: card!, rarity: rarity as Rarity, photo: photo! }; });
const url = (stem: string): string => `https://x.supabase.co/storage/v1/object/public/cards/${stem}-2x.webp`;
/** The focal y the card files are cut at. */
const FY = 30;

interface Frame { data: Buffer; width: number; height: number }
const frames = new Map<Rarity, Frame>();
beforeAll(async () => {
  for (const r of RARITIES) {
    const { data, info } = await sharp(new URL(`../../../public/cards-d3/frames/${r}-360.webp`, import.meta.url).pathname).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    frames.set(r, { data, width: info.width, height: info.height });
  }
});

const outlines = new Map<Rarity, ReadonlyArray<readonly [number, number]>>();
function outline(r: Rarity): ReadonlyArray<readonly [number, number]> {
  let p = outlines.get(r);
  if (!p) {
    const [x0, y0, x1, y1] = HOLE[r];
    p = WIN[r].split(',').map((s) => s.split(' ').map((v) => parseFloat(v))).map(([a, b]) => [x0 + (a! / 100) * (x1 - x0), y0 + (b! / 100) * (y1 - y0)] as const);
    outlines.set(r, p);
  }
  return p;
}
const inOutline = (r: Rarity, x: number, y: number): boolean => {
  const p = outline(r);
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i]!, [xj, yj] = p[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/** The points of the face of a card in edition `r` that are hidden: under the frame, outside the window, or outside the photo itself. */
function hidden(r: Rarity, stem: string, fy: number): number {
  const fit = fitFace(r, url(stem), fy), box = fit.box!;
  const at = fit.place ?? { s: 1, t: (-cropOf(r) * fit.fy) / 100 };
  const o = faceOnCard(r, box, at), [x0, y0, x1] = HOLE[r], f = frames.get(r)!, u = 1000 / f.width;
  const w = (x1 - x0) * at.s, left = x0 + (x1 - x0 - w) / 2, h = (w * 989) / 640;
  let bad = 0;
  for (let i = -9; i <= 9; i++) {
    for (let j = -9; j <= 9; j++) {
      // inside the oval, a hair in from its edge; the ears may pass under the side rails
      const dx = i / 10, dy = j / 10;
      if (dx * dx + dy * dy > 0.9) continue;
      const x = o.cx + dx * o.rx, y = o.cy + dy * o.ry;
      if (x < x0 + SIDE_RAIL + 10 || x > x1 - SIDE_RAIL - 10) continue;
      const alpha = f.data[(Math.round(y / u) * f.width + Math.round(x / u)) * 4 + 3]!;
      const onPhoto = x >= left && x <= left + w && y >= y0 + at.t - 1 && y <= y0 + at.t + h + 1;
      if (alpha >= 200 || !inOutline(r, x, y) || !onPhoto) bad++;
    }
  }
  return bad;
}

describe('the data', () => {
  it('has a face box for the photo of every card', () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(1086);
    expect(new Set(CARDS.map((c) => c.card)).size).toBe(CARDS.length);
    expect(CARDS.filter((c) => !FACES[c.photo]).map((c) => c.card)).toEqual([]);
    for (const [k, [x, y, w, h]] of Object.entries(FACES)) {
      expect(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= 1000 && y + h <= 1000, k).toBe(true);
    }
  });
  it('has the zones of the frames as they are now (run gen-card-faces.mjs after a frame changes)', async () => {
    expect(await zones()).toEqual(zonesData);
    const metrics = fs.readFileSync(new URL('./card-design3-metrics.ts', import.meta.url), 'utf8');
    expect(windowsOf(metrics)).toEqual({ hole: HOLE, win: WIN });
  });
});

describe('the whole face shows', () => {
  for (const r of RARITIES) {
    it(`edition ${r}: every card`, () => {
      // 3 of about 250 points of the oval: the anti-aliased edge of a rail
      expect(CARDS.map((c) => [c.card, hidden(r, c.photo, FY)] as const).filter(([, n]) => n > 3)).toEqual([]);
    }, 120_000);
  }
  it('also where a card was moved by hand (focal y anywhere)', () => {
    for (const c of CARDS.filter((_, i) => i % 9 === 0)) for (const fy of [0, 50, 100]) expect(hidden(c.rarity, c.photo, fy), `${c.card} ${fy}`).toBeLessThanOrEqual(3);
  });
  it('keeps the card own focal when the face already shows, and leaves a photo it does not know alone', () => {
    const kept = CARDS.filter((c) => { const f = fitFace(c.rarity, url(c.photo), FY); return !f.place && f.fy === FY; });
    expect(kept.length).toBeGreaterThan(CARDS.length * 0.85);
    expect(fitFace('UR', url('nobody-50-30'), 41)).toEqual({ fy: 41, place: null, box: null });
    expect(fitFace('UR', 'https://x.supabase.co/storage/v1/object/public/images/a.jpg', 41)).toEqual({ fy: 41, place: null, box: null });
    expect(stemOfSrc('/a/b/2ne1-50-50-h1-1x.webp?v=2')).toBe('2ne1-50-50-h1');
  });
  it('BV1-1396, seen under the top plate on the control sheet, shows in Gold', () => {
    const c = CARDS.find((x) => x.card === 'BV1-1396')!;
    expect(hidden('UR', c.photo, FY)).toBeLessThanOrEqual(3);
    const f = fitFace('UR', url(c.photo), FY);
    expect(f.fy !== FY || f.place !== null).toBe(true);
  });
});

describe('the face of the card draws the fit', () => {
  const draw = (stem: string, rarity: Rarity): string => {
    const card = { ...SIX.find((c) => c.rarity === rarity)!, fx: 50, fy: FY, img: { src: url(stem), srcSet: null, cut: true } };
    return renderToStaticMarkup(createElement(Design3Card, { card, art: { photo: () => createElement('i', { className: 'c-photo' }) }, chip: null, tag: null }));
  };
  const first = (rarity: Rarity, want: (f: ReturnType<typeof fitFace>) => boolean): string => CARDS.find((c) => want(fitFace(rarity, url(c.photo), FY)))!.photo;
  it('nothing added when the card focal already shows the face', () => {
    expect(draw(first('UR', (f) => !f.place && f.fy === FY), 'UR')).not.toMatch(/kd3-fit|kd3-placed|--fyf/);
  });
  it('the moved y as --fyf', () => {
    const stem = first('UR', (f) => !f.place && f.fy !== FY);
    const html = draw(stem, 'UR');
    expect(html).toMatch(/kd3-win[^"]* kd3-fit/);
    expect(html).toContain(`--fyf:${fitFace('UR', url(stem), FY).fy}%`);
  });
  it('the whole photo placed over its soft copy when covering cannot show the face', () => {
    const html = draw(first('UR', (f) => f.place !== null), 'UR');
    expect(html).toContain('class="kd3-under"');
    expect(html).toContain('class="c-photo kd3-placed"');
  });
});
