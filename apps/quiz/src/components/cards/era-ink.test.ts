import { describe, expect, it } from 'vitest';
import { inkPixels } from './era-ink';

const px = (rgb: number[]): Uint8ClampedArray => Uint8ClampedArray.from(rgb.flatMap((v) => [v, v, v, 255]));

describe('the Era two-ink print', () => {
  it('maps black to the night ink and white below paper white, monotonically, with the alpha kept', () => {
    const d = px([0, 64, 128, 192, 255]);
    inkPixels(d);
    const lum = (i: number): number => d[i * 4]! + d[i * 4 + 1]! + d[i * 4 + 2]!;
    for (let i = 1; i < 5; i++) expect(lum(i)).toBeGreaterThan(lum(i - 1) - 24); // the grain may move a step by a few levels, never reverse the ramp
    expect(lum(0)).toBeLessThan(120);
    expect(lum(4)).toBeGreaterThan(520);
    for (let i = 0; i < 5; i++) expect(d[i * 4 + 3]).toBe(255);
    for (let i = 0; i < 5; i++) expect(d[i * 4 + 2]!).toBeGreaterThanOrEqual(d[i * 4]!); // every ink leans violet
  });
  it('is deterministic (seed 1090) and self-contained, so the Worker can be built from its source', () => {
    const a = px([10, 90, 200, 30, 250]), b = px([10, 90, 200, 30, 250]);
    inkPixels(a); inkPixels(b);
    expect([...a]).toEqual([...b]);
    expect(inkPixels.toString()).not.toMatch(/\brndA\b|\brngA\b/);
  });
});
