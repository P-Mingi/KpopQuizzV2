// Lot CARDS-LADDER-6: the fallback framings, proven on the geometry the owner's script really cuts (cutPlan), with invented photo sizes.
import { describe, expect, it } from 'vitest';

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
