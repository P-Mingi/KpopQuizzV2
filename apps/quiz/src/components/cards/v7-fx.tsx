// KpopCards CARDS-UPGRADE-1, lane B: the one canvas of the v7 opening (prototype section 4): one canvas pixel per CSS pixel, at most 260 particles alive
// (motes count), glow sprites pre-rendered per colour, integration per second with drag, the types spark, glint, confetti, mote and home (a bezier to a
// target with an arrival callback). A time factor `slow` slows the particles of a Gold charge. Reduced motion: the layer returns early.
import { clamp, pick, rnd } from './v7-core';

export const MAX_P = 260;
export interface BurstOpts {
  n?: number; colors?: readonly string[]; speed?: number; angle?: number; spread?: number; g?: number; drag?: number; size?: number; life?: number; up?: number; type?: 'spark' | 'glint' | 'confetti'; jx?: number; jy?: number;
}
interface P {
  t: string; x: number; y: number; vx: number; vy: number; g: number; drag: number; age: number; life: number; s: number; c: string; rot: number; vr: number; fl: number;
  a?: number; ph?: number; z?: number; sx?: number; sy?: number; tx?: number; ty?: number; cx?: number; cy?: number; on?: (() => void) | undefined;
}

/** The point at distance `d` along the perimeter of a rect (clockwise from the top left). */
export function edgePoint(r: { x: number; y: number; w: number; h: number }, d: number): { x: number; y: number } {
  const per = 2 * (r.w + r.h);
  let t = ((d % per) + per) % per;
  if (t < r.w) return { x: r.x + t, y: r.y };
  t -= r.w;
  if (t < r.h) return { x: r.x + r.w, y: r.y + t };
  t -= r.h;
  if (t < r.w) return { x: r.x + r.w - t, y: r.y + r.h };
  t -= r.w;
  return { x: r.x, y: r.y + r.h - t };
}

export function hexA(c: string, a: number): string {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export class Fx {
  cx: CanvasRenderingContext2D | null;
  p: P[] = [];
  spr: Record<string, HTMLCanvasElement> = {};
  slow = 1;
  /** CARDS-DESIGN-2 keep-out: the rect of every face on screen (x, y, w, h in px). The canvas erases them after drawing, so no particle is ever seen over a face. */
  masks: { x: number; y: number; w: number; h: number }[] = [];
  dirty = false;
  w = 0;
  h = 0;
  constructor(public cv: HTMLCanvasElement, public reduced: () => boolean) {
    this.cx = cv.getContext('2d');
    this.size();
  }
  size(): void { this.w = innerWidth; this.h = innerHeight; this.cv.width = this.w; this.cv.height = this.h; }
  sprite(c: string): HTMLCanvasElement {
    const hit = this.spr[c];
    if (hit) return hit;
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const x = s.getContext('2d');
    if (x) {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.16, c); g.addColorStop(0.42, hexA(c, 0.32)); g.addColorStop(1, hexA(c, 0));
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    }
    return (this.spr[c] = s);
  }
  room(n: number): number { return Math.max(0, Math.min(n, MAX_P - this.p.length)); }
  get count(): number { return this.p.length; }
  burst(x: number, y: number, o: BurstOpts): void {
    if (this.reduced()) return;
    const n = this.room(o.n ?? 20);
    const cols = o.colors ?? ['#fff'];
    for (let i = 0; i < n; i++) {
      const a = o.angle != null ? o.angle + rnd(-(o.spread ?? 0), o.spread ?? 0) : Math.random() * Math.PI * 2;
      const v = (o.speed ?? 300) * (0.3 + Math.random() * 0.9);
      this.p.push({ t: o.type ?? 'spark', x: x + rnd(-(o.jx ?? 0), o.jx ?? 0), y: y + rnd(-(o.jy ?? 0), o.jy ?? 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up ?? 0), g: o.g ?? 500, drag: o.drag ?? 1.8, age: 0, life: rnd(0.5, 1) * (o.life ?? 1.1), s: (o.size ?? 3) * rnd(0.55, 1.25), c: cols[i % cols.length]!, rot: rnd(0, 6.28), vr: rnd(-8, 8), fl: rnd(0, 6.28) });
    }
  }
  motes(n: number): void {
    if (this.reduced()) return;
    const cols = ['#FFD6EC', '#C9B8FF', '#9EE7FF', '#FFFFFF'];
    const k = this.room(n);
    for (let i = 0; i < k; i++) this.p.push({ t: 'mote', x: rnd(0, this.w), y: rnd(0, this.h), vx: rnd(-6, 6), vy: rnd(-16, -5), g: 0, drag: 0, age: rnd(0, 6), life: Infinity, s: rnd(1.4, 3.6), c: pick(cols), a: rnd(0.12, 0.42), ph: rnd(0, 6.28), z: rnd(0.3, 1), rot: 0, vr: 0, fl: 0 });
  }
  clearMotes(): void { this.p = this.p.filter((p) => p.t !== 'mote'); }
  /** Sparks born on the perimeter of a rect, flying outward (never from a face). */
  burstRect(r: { x: number; y: number; w: number; h: number }, n: number, o: BurstOpts = {}): void {
    if (this.reduced()) return;
    const k = this.room(n);
    const cols = o.colors ?? ['#fff'];
    const cx0 = r.x + r.w / 2;
    const cy0 = r.y + r.h / 2;
    const per = 2 * (r.w + r.h);
    for (let i = 0; i < k; i++) {
      const e = edgePoint(r, Math.random() * per);
      const a = Math.atan2(e.y - cy0, e.x - cx0) + rnd(-0.35, 0.35);
      const v = (o.speed ?? 300) * (0.3 + Math.random() * 0.9);
      this.p.push({ t: o.type ?? 'spark', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? 500, drag: o.drag ?? 1.8, age: 0, life: rnd(0.5, 1) * (o.life ?? 1), s: (o.size ?? 2.4) * rnd(0.7, 1.3), c: pick(cols), rot: rnd(0, 6.28), vr: rnd(-8, 8), fl: rnd(0, 6.28) });
    }
  }
  /** Glints in a ring OUTSIDE a rect, rising a little. */
  glintsRing(r: { x: number; y: number; w: number; h: number }, n: number, o: BurstOpts & { pad?: number } = {}): void {
    if (this.reduced()) return;
    const k = this.room(n);
    const cols = o.colors ?? ['#fff'];
    const pad = o.pad ?? 24;
    const cx0 = r.x + r.w / 2;
    const cy0 = r.y + r.h / 2;
    for (let i = 0; i < k; i++) {
      const q = pad * rnd(0.4, 1);
      const e = edgePoint({ x: r.x - q, y: r.y - q, w: r.w + 2 * q, h: r.h + 2 * q }, (i / k) * 2 * (r.w + r.h + 4 * q) + rnd(0, 8));
      const a = Math.atan2(e.y - cy0, e.x - cx0);
      this.p.push({ t: 'glint', x: e.x, y: e.y, vx: Math.cos(a) * 20, vy: Math.sin(a) * 20 - (o.up ?? 30), g: 0, drag: 1, age: 0, life: rnd(0.9, 1.5) * (o.life ?? 1), s: (o.size ?? 2.2) * rnd(0.7, 1.2), c: pick(cols), rot: 0, vr: 0, fl: 0 });
    }
  }
    clearBursts(): void { this.p = this.p.filter((p) => p.t === 'mote'); }
  home(x: number, y: number, tx: number, ty: number, o: { delay?: number; dur?: number; size?: number; color?: string; onArrive?: () => void }): void {
    if (this.reduced() || !this.room(1)) { o.onArrive?.(); return; }
    this.p.push({ t: 'home', x, y, sx: x, sy: y, tx, ty, cx: (x + tx) / 2 + rnd(-60, 60), cy: Math.min(y, ty) - rnd(40, 140), age: -(o.delay ?? 0) / 1000, life: (o.dur ?? 700) / 1000, s: o.size ?? 5, c: o.color ?? '#BE92FF', rot: rnd(0, 6.28), vr: rnd(-10, 10), on: o.onArrive, g: 0, drag: 0, vx: 0, vy: 0, fl: 0 });
  }
  tick(dt: number, px: number, py: number): void {
    const cx = this.cx;
    if (!cx) return;
    if (!this.p.length) { if (this.dirty) { cx.clearRect(0, 0, this.w, this.h); this.dirty = false; } return; }
    this.dirty = true;
    const d = dt * this.slow;
    cx.clearRect(0, 0, this.w, this.h);
    for (let i = this.p.length - 1; i >= 0; i--) {
      const p = this.p[i]!;
      p.age += d;
      if (p.t === 'mote') {
        p.x += (p.vx + Math.sin(p.age * 0.7 + (p.ph ?? 0)) * 6) * d; p.y += p.vy * d;
        if (p.y < -10) { p.y = this.h + 10; p.x = rnd(0, this.w); }
        const tw = 0.6 + 0.4 * Math.sin(p.age * 1.7 + (p.ph ?? 0));
        cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = (p.a ?? 0.2) * tw;
        const s = p.s * 4;
        cx.drawImage(this.sprite(p.c), p.x - px * 20 * (p.z ?? 1) - s / 2, p.y - py * 12 * (p.z ?? 1) - s / 2, s, s);
        continue;
      }
      if (p.t === 'home') {
        if (p.age < 0) continue;
        const k = clamp(p.age / p.life, 0, 1);
        const e = k * k * (3 - 2 * k);
        const u = 1 - e;
        p.x = u * u * p.sx! + 2 * u * e * p.cx! + e * e * p.tx!; p.y = u * u * p.sy! + 2 * u * e * p.cy! + e * e * p.ty!; p.rot += p.vr * d;
        if (k >= 1) { this.p.splice(i, 1); p.on?.(); continue; }
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillStyle = p.c; cx.beginPath(); cx.moveTo(0, -p.s); cx.lineTo(p.s * 0.8, p.s * 0.6); cx.lineTo(-p.s * 0.7, p.s * 0.5); cx.closePath(); cx.fill(); cx.strokeStyle = 'rgba(255,255,255,.8)'; cx.lineWidth = 1; cx.stroke(); cx.restore();
        continue;
      }
      if (p.age >= p.life) { this.p.splice(i, 1); continue; }
      const dragK = Math.exp(-p.drag * d);
      p.vx *= dragK; p.vy = p.vy * dragK + p.g * d; p.x += p.vx * d; p.y += p.vy * d; p.rot += p.vr * d;
      const life = 1 - p.age / p.life;
      if (p.t === 'confetti') {
        cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.min(1, life * 2);
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(1, Math.cos(p.age * 9 + p.fl)); cx.fillStyle = p.c; cx.fillRect(-p.s, -p.s * 0.45, p.s * 2, p.s * 0.9); cx.restore();
      } else if (p.t === 'glint') {
        cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = Math.sin(Math.PI * clamp(p.age / p.life, 0, 1));
        const s = p.s * 3.2;
        cx.strokeStyle = p.c; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(p.x - s, p.y); cx.lineTo(p.x + s, p.y); cx.moveTo(p.x, p.y - s); cx.lineTo(p.x, p.y + s); cx.stroke();
        cx.drawImage(this.sprite(p.c), p.x - s * 0.6, p.y - s * 0.6, s * 1.2, s * 1.2);
      } else {
        cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = clamp(life * 1.5, 0, 1);
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 260) { cx.strokeStyle = p.c; cx.lineWidth = p.s * 0.55; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); cx.stroke(); }
        const s = p.s * 4 * (0.5 + life * 0.5);
        cx.drawImage(this.sprite(p.c), p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    if (this.masks.length) {
      cx.globalCompositeOperation = 'destination-out'; cx.fillStyle = '#000';
      for (const m of this.masks) cx.fillRect(m.x, m.y, m.w, m.h);
      cx.globalCompositeOperation = 'source-over';
    }
  }
}
