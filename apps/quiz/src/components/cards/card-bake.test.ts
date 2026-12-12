import { describe, expect, it } from 'vitest';
import { oceanDots, ppuFor, rngA } from './card-bake';

describe('the Holo dot film (Light Ocean, seed 1080)', () => {
  it('the generator is deterministic and in [0, 1)', () => {
    const a = rngA(1080), b = rngA(1080);
    for (let i = 0; i < 50; i++) { const v = a(); expect(v).toBe(b()); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('the same canvas gives the same dots; the dots stay on the canvas (with a margin of one spacing)', () => {
    const x = oceanDots(300, 464, null), y = oceanDots(300, 464, null);
    expect(x.length).toBeGreaterThan(500);
    expect(x).toEqual(y);
    for (const [px, py] of x) { expect(px).toBeGreaterThan(-12); expect(px).toBeLessThan(312); expect(py).toBeGreaterThan(-12); expect(py).toBeLessThan(476); }
  });
  it('the dots part round the idol: none sits at the heart of the face ellipse, and the film has fewer dots with a face than without', () => {
    const face: [number, number, number, number] = [0.5, 0.3, 0.25, 0.2];
    const free = oceanDots(300, 464, null), parted = oceanDots(300, 464, face);
    expect(parted.length).toBeLessThan(free.length);
    for (const [px, py] of parted) expect(Math.hypot((px - 150) / 75, (py - 139.2) / 92.8)).toBeGreaterThan(1);
  });
  it('the bitmap is bucketed by size, never per pixel', () => {
    expect([60, 120, 150, 200, 300, 400, 900].map((w) => ppuFor(w, 2))).toEqual([1.5, 2.4, 3, 4, 4, 4, 4].map((v) => (v === 2.4 ? 3 : v)));
    expect(ppuFor(0, 1)).toBe(2);
  });
});
