// CARDS-V4 (lot V4-B): the light of the v4 opening. The light itself is the approved prototype's own script (docs/chantier/cards-v4, fx/kfx.js), shipped
// unchanged as public/cards-opening4/kfx.js and fetched only on the opening screen, before the pack can be torn. It draws on one canvas (WebGL, or 2D
// when WebGL is missing) and gives its WebGL context back on destroy(). When the script cannot load, the small 2D fallback below (anim/fx-fallback.js,
// ported) draws the sparkles with the same calls. The opening drives both from its own loop (manual mode): no second rAF.
import { withBasePath } from '@/lib/site/base-path';

import type { Rarity } from '@/lib/cards/types';

export interface FxRect { x: number; y: number; w: number; h: number; a?: number }
export interface Fx {
  native: boolean;
  readonly busy: boolean;
  resize(): void;
  charge(id: Rarity, r: FxRect, ms: number, o?: { to: FxRect }): unknown;
  impact(id: Rarity, r: FxRect): void;
  burst(id: Rarity, r: FxRect): void;
  fuse(r: FxRect, ms: number, id?: Rarity, o?: { to: FxRect; follow: () => FxRect }): unknown;
  sweepSprite(id: Rarity): HTMLElement | null;
  track?(r: FxRect | null): void;
  stop(): void;
  destroy?(): void;
  step?(ms: number): void;
  tick?(dt: number): boolean;
  stats?: unknown;
}
interface KfxGlobal { create(canvas: HTMLCanvasElement, opts: Record<string, unknown>): Omit<Fx, 'native'> }

export const KFX_PATH = '/cards-opening4/kfx.js';
let loading: Promise<KfxGlobal | null> | null = null;
/** Loads the light script once per page; resolves null when it cannot (blocked, offline, slower than `ms`). */
export function loadKfx(ms = 8000): Promise<KfxGlobal | null> {
  const w = window as unknown as { KFX?: KfxGlobal };
  if (w.KFX) return Promise.resolve(w.KFX);
  if (!loading) {
    loading = new Promise((ok) => {
      const s = document.createElement('script');
      const late = setTimeout(() => ok(null), ms);
      s.src = withBasePath(KFX_PATH);
      s.async = true;
      s.onload = () => { clearTimeout(late); ok(w.KFX ?? null); };
      s.onerror = () => { clearTimeout(late); loading = null; ok(null); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** The light on `canvas`: the prototype's KFX when it loaded, else the 2D fallback. `dim` is the dark layer between the room and the card. */
export function makeFx(canvas: HTMLCanvasElement, kfx: KfxGlobal | null, dim: HTMLElement, light: boolean): Fx {
  if (kfx) {
    const f = kfx.create(canvas, { manual: true, flash: false, holdDim: light, dim, reduced: false, ground: light ? 'light' : 'dark' }) as Fx;
    f.native = true;
    return f;
  }
  return fallback(canvas);
}

/* ------------------------------------------------------------------ the 2D fallback (anim/fx-fallback.js) */

const COL: Record<Rarity, string[]> = { C: ['#FFFFFF', '#C9CEDB'], U: ['#FFFFFF', '#4BE3A3'], R: ['#FFFFFF', '#5DB2FF'], SR: ['#FFFFFF', '#BE92FF', '#FF8DB8'], UR: ['#FFF6D8', '#FFC94D'], L: ['#FFFFFF', '#FF76B6', '#4CC9FF', '#FFD27A'] };
const N: Record<Rarity, number> = { C: 12, U: 18, R: 26, SR: 36, UR: 48, L: 70 };
const MAX = 200;
const cache = new Map<string, HTMLCanvasElement>();
function sprite(c: string): HTMLCanvasElement {
  const hit = cache.get(c);
  if (hit) return hit;
  const k = document.createElement('canvas'); k.width = k.height = 48; const x = k.getContext('2d')!;
  const gr = x.createRadialGradient(24, 24, 0, 24, 24, 24); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.globalAlpha = 0.35; x.fillStyle = gr; x.fillRect(0, 0, 48, 48); x.globalAlpha = 1; x.fillStyle = c; x.beginPath(); x.moveTo(24, 3);
  for (const p of [[45, 24], [24, 45], [3, 24], [24, 3]] as const) x.quadraticCurveTo(24 + (p[0] - 24) * 0.12, 24, p[0], p[1]);
  x.fill(); cache.set(c, k); return k;
}
interface P { x: number; y: number; vx?: number; vy?: number; d?: number; s: number; t: number; L: number; c: HTMLCanvasElement; r: number; tx?: number; ty?: number; x0?: number; y0?: number }
function fallback(cv: HTMLCanvasElement): Fx {
  const cx = cv.getContext('2d');
  let dpr = 1, W = 0, H = 0, p: P[] = [], em: { id: Rarity; r: FxRect; t: number; ms: number; acc: number } | null = null, dirty = false;
  const burst = (id: Rarity, r: FxRect): void => {
    const n = N[id] ?? 14, c = COL[id] ?? COL.C;
    for (let i = 0; i < n && p.length < MAX; i++) {
      const a = ((i + Math.random() * 0.8) / n) * Math.PI * 2, ex = Math.cos(a), ey = Math.sin(a), k = Math.min(r.w / 2 / Math.abs(ex || 1e-6), r.h / 2 / Math.abs(ey || 1e-6)), v = 170 + Math.random() * 260;
      p.push({ x: r.x + r.w / 2 + ex * k, y: r.y + r.h / 2 + ey * k, vx: ex * v, vy: ey * v, d: 5.5, s: 7 + Math.random() * 13, t: 0, L: 320 + Math.random() * (n > 30 ? 620 : 260), c: sprite(c[i % c.length]!), r: Math.random() * 0.8 });
    }
  };
  const A: Fx = {
    native: false,
    get busy() { return p.length > 0 || !!em; },
    resize() { dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; },
    charge(id, r, ms) { em = { id, r, t: 0, ms, acc: 0 }; return ms; },
    burst,
    impact() { em = null; },
    fuse(r) { burst('R', { x: r.x + r.w * 0.3, y: r.y, w: r.w * 0.4, h: r.h }); return 0; },
    sweepSprite() { return null; },
    stop() { p = []; em = null; },
    destroy() { p = []; em = null; },
    tick(dt) {
      if (!cx) { p = []; em = null; return false; }
      if (em) {
        em.t += dt; em.acc += dt * (0.02 + (0.05 * em.t) / em.ms); const cl = COL[em.id] ?? COL.C;
        while (em.acc > 1 && p.length < MAX) {
          em.acc--; const a = Math.random() * 6.283, R = 80 + Math.random() * 90, tx = em.r.x + em.r.w / 2, ty = em.r.y + em.r.h / 2;
          p.push({ x: tx + Math.cos(a) * R, y: ty + Math.sin(a) * R, tx, ty, x0: tx + Math.cos(a) * R, y0: ty + Math.sin(a) * R, s: 5 + Math.random() * 7, t: 0, L: 380, c: sprite(cl[p.length % cl.length]!), r: 0 });
        }
        if (em.t >= em.ms) em = null;
      }
      if (!p.length) { if (dirty) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); dirty = false; } return !!em; }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); dirty = true;
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i]!; q.t += dt; const u = q.t / q.L; if (u >= 1) { p.splice(i, 1); continue; }
        let sc: number;
        if (q.tx !== undefined) { const e = u * u * u; q.x = q.x0! + (q.tx - q.x0!) * e; q.y = q.y0! + (q.ty! - q.y0!) * e; cx.globalAlpha = Math.min(1, u * 3); sc = 1 - 0.6 * u; }
        else { const f = Math.exp((-q.d! * dt) / 1000); q.vx! *= f; q.vy! *= f; q.x += (q.vx! * dt) / 1000; q.y += (q.vy! * dt) / 1000; cx.globalAlpha = 1; sc = u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 0.7); }
        const z = q.s * sc; cx.drawImage(q.c, q.x - z, q.y - z, z * 2, z * 2);
      }
      cx.globalAlpha = 1; return true;
    },
  };
  return A;
}
