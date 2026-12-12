// CARDS-DESIGN-2 lane OPEN: no particle is born on a face, and the canvas erases the keep-out rects after drawing.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Fx, MAX_P, edgePoint } from './v7-fx';

const R = { x: 100, y: 200, w: 120, h: 180 };
const fake = (): { fx: Fx; ops: string[] } => {
  const ops: string[] = [];
  const cx = new Proxy({}, { get: (_t, k: string) => (k === 'globalCompositeOperation' ? '' : () => undefined), set: (_t, k: string, v: unknown) => { if (k === 'globalCompositeOperation') ops.push(String(v)); return true; } });
  const cv = { width: 0, height: 0, getContext: () => cx } as unknown as HTMLCanvasElement;
  return { fx: new Fx(cv, () => false), ops };
};

describe('particles never start on a face', () => {
  beforeEach(() => { vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844); vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }); });
  it('edgePoint walks the perimeter of the rect', () => {
    for (let d = 0; d < 2 * (R.w + R.h); d += 7) {
      const p = edgePoint(R, d);
      const onEdge = p.x === R.x || p.x === R.x + R.w || p.y === R.y || p.y === R.y + R.h;
      expect(onEdge).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(R.x); expect(p.x).toBeLessThanOrEqual(R.x + R.w);
      expect(p.y).toBeGreaterThanOrEqual(R.y); expect(p.y).toBeLessThanOrEqual(R.y + R.h);
    }
  });
  it('burstRect is born on the perimeter, glintsRing outside the rect', () => {
    const { fx } = fake();
    fx.burstRect(R, 60, { colors: ['#fff'] });
    for (const p of fx.p) { const on = Math.abs(p.x - R.x) < 1e-6 || Math.abs(p.x - R.x - R.w) < 1e-6 || Math.abs(p.y - R.y) < 1e-6 || Math.abs(p.y - R.y - R.h) < 1e-6; expect(on).toBe(true); }
    fx.clearBursts();
    fx.glintsRing(R, 40, { colors: ['#fff'], pad: 30 });
    for (const p of fx.p) { const inside = p.x > R.x && p.x < R.x + R.w && p.y > R.y && p.y < R.y + R.h; expect(inside).toBe(false); }
  });
  it('the particle budget holds', () => {
    const { fx } = fake();
    fx.burstRect(R, 999); fx.glintsRing(R, 999);
    expect(fx.count).toBeLessThanOrEqual(MAX_P);
  });
  it('erases the keep-out rects after drawing', () => {
    const { fx, ops } = fake();
    fx.masks = [R];
    fx.burstRect(R, 4);
    fx.tick(0.016, 0, 0);
    expect(ops).toContain('destination-out');
    expect(ops[ops.length - 1]).toBe('source-over');
  });
});
