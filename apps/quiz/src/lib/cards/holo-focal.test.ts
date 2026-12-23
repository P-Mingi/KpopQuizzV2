// CARDS-C1b: the Holo face frame rule and the file it writes for the owner.
import { describe, expect, it } from 'vitest';

import { HOLO, holoFace } from '@/components/cards/face-masks';
import { holoFocalOf, holoFocalRollback, holoFocalSql } from './holo-focal';

import type { HoloFocalRow } from './holo-focal';

const ROWS: HoloFocalRow[] = [
  { photo: 462, num: 'BV1-0045', from: { fx: 50, fy: 30 }, to: { fx: 68, fy: 16 } },
  { photo: 7, num: 'BV1-0001', from: { fx: 50, fy: 25 }, to: { fx: 43, fy: 35 } },
  { photo: 9, num: 'BV1-0002', from: { fx: 51, fy: 30 }, to: { fx: 50, fy: 30 } },
];

describe('holoFocalOf', () => {
  it('puts the point on a face off to the right, high up (a measured portrait)', () => {
    const f = holoFocalOf({ x: 0.554, y: 0.104, w: 0.266, h: 0.172, eyes: [0.674, 0.153] });
    expect(f).toEqual({ fx: 68, fy: 16 });
  });
  it('a centred face with the eyes at 30 percent gives back the default 50/30', () => {
    expect(holoFocalOf({ x: 0.3, y: 0.2, w: 0.4, h: 0.25, eyes: [0.5, 0.3] })).toEqual({ fx: 50, fy: 30 });
  });
  it('falls back on the rectangle when there are no eyes', () => {
    const f = holoFocalOf({ x: 0.4, y: 0.3, w: 0.2, h: 0.2, eyes: null });
    expect(f.fx).toBe(50);
    expect(f.fy).toBeGreaterThan(30);
    expect(f.fy).toBeLessThan(40);
  });
  it('whole numbers, kept off the edges', () => {
    const lo = holoFocalOf({ x: 0, y: 0, w: 0.05, h: 0.05, eyes: [0.02, 0.02] });
    const hi = holoFocalOf({ x: 0.95, y: 0.9, w: 0.05, h: 0.1, eyes: [0.98, 0.95] });
    expect(lo).toEqual({ fx: 5, fy: 8 });
    expect(hi.fx).toBe(95);
    expect(hi.fy).toBeLessThanOrEqual(70);
    for (const v of [lo.fx, lo.fy, hi.fx, hi.fy]) expect(Number.isInteger(v)).toBe(true);
  });
  it('the film parts its dots at the point it writes (the face is the middle of the parting)', () => {
    const f = holoFocalOf({ x: 0.554, y: 0.104, w: 0.266, h: 0.172, eyes: [0.674, 0.153] });
    const [px, py] = holoFace(f.fx, f.fy);
    expect(px * 100).toBeCloseTo(f.fx, 5);
    expect(py * 100).toBeCloseTo(f.fy + 1, 5);
    expect(HOLO.ky).toBeCloseTo(1.26, 5);
  });
});

describe('the SQL files', () => {
  const up = holoFocalSql(ROWS, '2026-12-22');
  const down = holoFocalRollback(ROWS, '2026-12-22');
  it('one DO block, the 23:50 to 00:30 UTC guard, nothing run outside the block', () => {
    for (const s of [up, down]) {
      expect((s.match(/^DO \$/gm) ?? []).length).toBe(1);
      expect(s).toContain("time '23:50'");
      expect(s).toContain("time '00:30'");
      expect(s).not.toMatch(/\bcreate temp|\btemporary table\b/i);
    }
  });
  it('one UPDATE per photo with an explicit WHERE id, and only the two focal columns', () => {
    const ups = up.split('\n').filter((l) => l.startsWith('  UPDATE '));
    expect(ups).toHaveLength(ROWS.length);
    for (const l of ups) {
      expect(l).toMatch(/^ {2}UPDATE public\.cards_photos SET focal_x = \d+, focal_y = \d+ WHERE id = \d+;/);
      expect(l).not.toMatch(/file_focal|status|storage_path/);
    }
    expect(ups[0]).toContain('focal_x = 68, focal_y = 16 WHERE id = 462');
  });
  it('the rollback writes the values from before, and its guard expects the values the apply file wrote', () => {
    const downs = down.split('\n').filter((l) => l.startsWith('  UPDATE '));
    expect(downs[0]).toContain('focal_x = 50, focal_y = 30 WHERE id = 462');
    expect(downs[1]).toContain('focal_x = 50, focal_y = 25 WHERE id = 7');
    expect(down).toContain('(462, 68, 16)');
    expect(up).toContain('(462, 50, 30)');
  });
  it('the guard refuses when a photo was moved since, and the file carries its Verify lines', () => {
    expect(up).toContain('IF v_ok <> 3 THEN');
    expect(up).toMatch(/^-- Verify 1/m);
    expect(up).toMatch(/^-- Verify 3/m);
  });
  it('no long dash and no ellipsis', () => {
    for (const s of [up, down]) expect(s).not.toMatch(/\u2014|\u2013|\u2026|\.\.\./);
  });
});
