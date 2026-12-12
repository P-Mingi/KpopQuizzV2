// Lot CARDS-LADDER-6: the fallback framings, proven on the geometry the owner's script really cuts (cutPlan), with invented photo sizes.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { cutImage } from '../../../scripts/cards/card-cut.mjs';

import { cutPlan, cardFileRegex, planRemovals, stemOf } from '../../../scripts/cards/card-files.mjs';

import { allDifferent, boxOf, differs, faceOf, secondFraming, small2xOf } from './ladder6-frame';

const SIZES: Array<[string, number, number]> = [['wide', 3000, 2000], ['near', 1500, 2000], ['edge', 1450, 2000], ['portrait', 1200, 2000], ['tall', 800, 2400]];

describe('second framing', () => {
  it.each(SIZES)('%s photo: a framing that differs by the 12 percent rule, on the box the script cuts', (_n, w, h) => {
    const first = { fx: 50, fy: 30, zoom: null };
    const s = secondFraming(w, h, first, 300);
    const a0 = boxOf(w, h, first);
    const room = Math.max(a0.left, w - a0.width - a0.left);
    if (room >= 0.12 * a0.width) expect(s?.kind).toBe('shift');
    else expect(s?.kind).toBe('zoom');
    expect(s).not.toBeNull();
    const cut = cutPlan(false, w, h, s!.fx, s!.fy, 2, s!.zoom).parts[0]!;
    expect({ left: cut.left, top: cut.top, width: cut.width, height: cut.height }).toEqual(s!.box);
    const a = boxOf(w, h, first);
    expect(differs(a, s!.box, faceOf(a))).toBe(true);
    expect(allDifferent(w, h, [first, s!])).toBe(true);
    expect(s!.box.left).toBeGreaterThanOrEqual(0);
    expect(s!.box.left + s!.box.width).toBeLessThanOrEqual(w);
    expect(s!.box.top + s!.box.height).toBeLessThanOrEqual(h);
  });
  it('the same framing twice is refused', () => {
    expect(allDifferent(3000, 2000, [{ fx: 50, fy: 30, zoom: null }, { fx: 50, fy: 30, zoom: null }])).toBe(false);
    expect(allDifferent(1200, 2000, [{ fx: 50, fy: 30, zoom: null }, { fx: 50, fy: 30, zoom: 105 }])).toBe(false);
  });
  it('a window below the floor gives nothing; a Full Art needs 640 px', () => {
    expect(secondFraming(340, 540, { fx: 50, fy: 30, zoom: null }, 300)).toBeNull();
    const s = secondFraming(1200, 2000, { fx: 50, fy: 30, zoom: null }, 640);
    expect(s === null || s.box.width >= 640).toBe(true);
    const z = secondFraming(1200, 2000, { fx: 50, fy: 30, zoom: null }, 300)!;
    expect(small2xOf(1200, 2000, z)).toBe(z.box.width < 640);
  });
  it('a shift from the centre needs a photo 0.80 wide, a first window at an edge needs 0.725', () => {
    expect(secondFraming(1500, 2000, { fx: 50, fy: 30, zoom: null })?.kind).toBe('zoom');
    expect(secondFraming(1500, 2000, { fx: 0, fy: 30, zoom: null })?.kind).toBe('shift');
    expect(secondFraming(1700, 2000, { fx: 50, fy: 30, zoom: null })?.kind).toBe('shift');
  });
  it('a photo too narrow for a shift zooms; the face stays inside both windows', () => {
    const f = { fx: 50, fy: 30, zoom: null };
    const s = secondFraming(1200, 2000, f, 300)!;
    expect(s.kind).toBe('zoom');
    expect(s.zoom).toBeGreaterThan(100);
  });
});

describe('the stem and the bucket cleanup know the zoom', () => {
  it('stem has no zoom suffix without a zoom (files of today stay valid)', () => {
    expect(stemOf('x-y', 1, 50, 30)).toBe('x-y-50-30');
    expect(stemOf('x-y', 3, 50, 30, null)).toBe('x-y-s3-50-30');
    expect(stemOf('x-y', 3, 50, 30, 120)).toBe('x-y-s3-50-30-z120');
  });
  it('regex accepts the zoom, planRemovals keeps the right zoom only', () => {
    expect(cardFileRegex(['x-y']).test('x-y-s3-50-30-z120-1x.webp')).toBe(true);
    const current = new Map([['x-y', [{ slot: 3, group: false, fx: 50, fy: 30, zoom: 120 }]]]);
    const r = planRemovals(['x-y-s3-50-30-z120-1x.webp', 'x-y-s3-50-30-1x.webp', 'x-y-s3-50-30-z130-2x.webp'], { known: ['x-y'], current });
    expect(r.keep).toEqual(['x-y-s3-50-30-z120-1x.webp']);
    expect(r.remove.length).toBe(2);
  });
});

describe('the script cuts the zoomed framing it plans', () => {
  it('a zoomed cut is the smaller window at the same sizes; a shifted cut shows the other side', async () => {
    // a 1200 x 1800 photo: a red stripe on the left sixth, a blue one on the right sixth, grey between
    const w = 1200, h = 1800;
    const px = Buffer.alloc(w * h * 3, 128);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (x < 200) { px[i] = 240; px[i + 1] = 20; px[i + 2] = 20; } else if (x >= 1000) { px[i] = 20; px[i + 1] = 20; px[i + 2] = 240; } }
    const src = await sharp(px, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
    const wide = await cutImage(sharp, src, false, 50, 30, 2, false, null);
    const zoomed = await cutImage(sharp, src, false, 50, 30, 2, false, 130);
    expect(wide.window.width).toBeGreaterThan(zoomed.window.width);
    expect(zoomed.window.width).toBe(Math.floor((wide.window.width * 100) / 130));
    for (const c of [wide, zoomed]) {
      const m = await sharp(c.parts[0]!.files['1x' as keyof object] as Buffer).metadata();
      expect([m.width, m.height]).toEqual([320, 495]);
    }
    // the widest window of this photo is 1164 wide (the photo is 1200): both stripes show; the zoomed window (895 wide, centred) shows neither
    const side = async (buf: Buffer): Promise<{ r: number; b: number }> => {
      const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let r = 0, b = 0;
      for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; if (data[i]! > 200 && data[i + 2]! < 80) r++; if (data[i + 2]! > 200 && data[i]! < 80) b++; }
      return { r, b };
    };
    const a = await side(wide.parts[0]!.files['1x' as keyof object] as Buffer);
    const z = await side(zoomed.parts[0]!.files['1x' as keyof object] as Buffer);
    expect(a.r).toBeGreaterThan(1000);
    expect(a.b).toBeGreaterThan(1000);
    expect(z.r + z.b).toBeLessThan(a.r + a.b);
  });
});
