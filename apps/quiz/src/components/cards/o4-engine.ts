// CARDS-V4 (lot V4-B): the small time engine of the v4 opening, ported from the approved prototype (docs/chantier/cards-v4, anim/engine.js). One rAF loop,
// timelines that are pure functions of time, analytic springs, dirty-checked writes of transform and opacity only. A timeline is {dur, fn(t), at, done};
// fn(dur) gives the exact end pose, so any timeline can be jumped to its end. One engine per opening (no global), released by destroy().
const PI = Math.PI;
type EaseFn = (p: number) => number;
export const Ease = {
  lin: (p: number): number => p,
  inQ: (p: number): number => p * p,
  outQ: (p: number): number => 1 - (1 - p) * (1 - p),
  inC: (p: number): number => p * p * p,
  outC: (p: number): number => { const q = 1 - p; return 1 - q * q * q; },
  outQt: (p: number): number => { const q = 1 - p; return 1 - q * q * q * q; },
  ioS: (p: number): number => 0.5 - Math.cos(PI * p) / 2,
  ioC: (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2),
  back: (p: number): number => { const q = p - 1; return 1 + 2.4 * q * q * q + 1.4 * q * q; },
} as const;
export const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Damped spring from 0 to 1. z damping ratio, f undamped frequency in Hz, ms time. */
export function spring(z: number, f: number): (ms: number) => number {
  const w = 2 * PI * f, d = w * Math.sqrt(1 - z * z), k = (z * w) / d;
  return (ms) => { if (ms <= 0) return 0; const s = ms / 1000; return 1 - Math.exp(-z * w * s) * (Math.cos(d * s) + k * Math.sin(d * s)); };
}
/** Keyframes: kf(t, t0, v0, t1, v1, ease1, t2, v2, ease2...). */
export function kf(t: number, t0: number, v0: number, ...rest: (number | EaseFn | undefined)[]): number {
  if (t <= t0) return v0;
  for (let i = 0; i < rest.length; i += 3) {
    const t1 = rest[i] as number, v1 = rest[i + 1] as number, e = (rest[i + 2] as EaseFn | undefined) ?? Ease.lin;
    if (t < t1) return v0 + (v1 - v0) * e((t - t0) / (t1 - t0));
    t0 = t1; v0 = v1;
  }
  return v0;
}
const r2 = (v: number): number => Math.round(v * 100) / 100;
const r4 = (v: number): number => Math.round(v * 10000) / 10000;
function show(el: HTMLElement, o: number): void { el.style.opacity = String(r4(o)); el.style.visibility = o > 0.001 ? 'visible' : 'hidden'; }

export type Pose = Record<string, number>;
export interface Painted { el: HTMLElement; s: Pose; p: Record<string, number | boolean>; live?: number; apply(): void }

/** Any element: x, y (centre, px), sx, sy, rz, o. `flat` writes only the opacity. */
export class ONode implements Painted {
  s: Pose = { x: 0, y: 0, sx: 1, sy: 1, rz: 0, o: 0 };
  p: Record<string, number | boolean> = {};
  flat: boolean;
  live?: number;
  [k: string]: unknown;
  constructor(public el: HTMLElement, base?: Pose & { flat?: number | boolean }) {
    if (base) for (const k of Object.keys(base)) if (k !== 'flat') this.s[k] = base[k] as number;
    this.flat = !!(base && base.flat);
  }
  apply(): void {
    const s = this.s, p = this.p;
    if (!this.flat && (s.x !== p.x || s.y !== p.y || s.sx !== p.sx || s.sy !== p.sy || s.rz !== p.rz)) {
      this.el.style.transform = `translate3d(${r2(s.x!)}px,${r2(s.y!)}px,0) rotate(${r2(s.rz!)}deg) scale(${r4(s.sx!)},${r4(s.sy!)})`;
      p.x = s.x!; p.y = s.y!; p.sx = s.sx!; p.sy = s.sy!; p.rz = s.rz!;
    }
    if (s.o !== p.o) { show(this.el, s.o!); p.o = s.o!; }
  }
}
export interface CardParts { front: HTMLElement; back: HTMLElement; glow: HTMLElement; white: HTMLElement; sweep: HTMLElement; tag: HTMLElement }
/** A card: x, y (centre), s scale, ry turn (180 = back), rz, o, w white, g glow, sw sweep 0..1, tg tag. */
export class OCard implements Painted {
  s: Pose = { x: 0, y: 0, s: 1, ry: 0, rz: 0, o: 0, w: 0, g: 0, sw: 0, tg: 0 };
  p: Record<string, number | boolean> = {};
  live?: number;
  constructor(public el: HTMLElement, public q: CardParts | null) {}
  apply(): void {
    const s = this.s, p = this.p, q = this.q!;
    if (s.x !== p.x || s.y !== p.y || s.s !== p.s || s.ry !== p.ry || s.rz !== p.rz) {
      this.el.style.transform = `translate3d(${r2(s.x!)}px,${r2(s.y!)}px,0) perspective(1100px) rotate(${r2(s.rz!)}deg) rotateY(${r2(s.ry!)}deg) scale(${r4(s.s!)})`;
      const b = Math.cos((s.ry! * PI) / 180) < 0;
      if (b !== p.b) { q.back.style.visibility = b ? 'inherit' : 'hidden'; q.front.style.visibility = b ? 'hidden' : 'inherit'; p.b = b; }
      p.x = s.x!; p.y = s.y!; p.s = s.s!; p.ry = s.ry!; p.rz = s.rz!;
    }
    if (s.w !== p.w) { this.sub(q.white, s.w!); p.w = s.w!; }
    if (s.g !== p.g) { this.sub(q.glow, s.g!); p.g = s.g!; }
    if (s.tg !== p.tg) { this.sub(q.tag, s.tg!); p.tg = s.tg!; }
    if (s.sw !== p.sw) {
      this.sub(q.sweep, s.sw! > 0 && s.sw! < 1 ? 1 : 0);
      q.sweep.style.transform = `translate3d(${r2(-190 + 440 * s.sw!)}%,0,0) skewX(-22deg)`; p.sw = s.sw!;
    }
    if (s.o !== p.o) { show(this.el, s.o!); p.o = s.o!; }
  }
  sub(el: HTMLElement, o: number): void { el.style.opacity = String(r4(o)); el.style.visibility = o > 0.001 ? 'inherit' : 'hidden'; }
}

/** `at` events receive true when they run because of a jump (fast), and must then skip their effects. */
export type At = [number, (fast: boolean) => void];
export interface Timeline {
  dur: number; fn?: ((t: number) => void) | null; at?: At[]; done?: (fast: boolean) => void; delay?: number; live?: Painted[] | null; blend?: boolean;
  t?: number;
}
interface Running extends Timeline { t: number; at: At[] }

export class Engine {
  tl: Running[] = [];
  nodes: Painted[] = [];
  speed = 1;
  raf = 0;
  last = -1;
  frames = 0;
  extra: ((dt: number) => boolean) | null = null;
  onRest: (() => void) | null = null;
  private dead = false;
  private readonly tickFn = (ts: number): void => this.tick(ts);

  play(o: Timeline): Running {
    const r = o as Running;
    r.t = -(o.delay ?? 0); r.at = (o.at ?? []).slice(); this.tl.push(r);
    if (o.live) for (const n of o.live) { n.live = (n.live ?? 0) + 1; n.el.classList.add('live'); }
    if (r.t >= 0) o.fn?.(0);
    this.wake(); return r;
  }
  wake(): void { if (!this.raf && !this.dead) { this.last = -1; this.raf = requestAnimationFrame(this.tickFn); } }
  end(o: Timeline): void {
    if (o.live) for (const n of o.live) { n.live = (n.live ?? 1) - 1; if (!n.live) n.el.classList.remove('live'); }
    o.live = null;
  }
  snap(): Pose[] { return this.nodes.map((n) => ({ ...n.s })); }
  /** Runs every running timeline to its end now, without its effects, then glides from the pose on screen to the end pose in ms. */
  skip(ms: number): boolean {
    if (this.tl.some((o) => o.blend)) return true; // already gliding to the end: taps cannot starve it
    const list = this.tl, from = this.snap(); this.tl = [];
    if (!list.length) return false;
    for (const o of list) { for (const e of o.at) e[1](true); o.fn?.(o.dur); }
    const to = this.snap();
    const mv: [Painted, Pose, Pose, string[]][] = [];
    this.nodes.forEach((n, i) => {
      const a = from[i]!, b = to[i]!;
      let d = false;
      for (const k of Object.keys(b)) if (typeof b[k] === 'number' && a[k] !== b[k]) d = true;
      if (!d) return;
      if (a.o! <= 0.001) { for (const k of Object.keys(b)) if (k !== 'o' && k !== 's') a[k] = b[k]!; if (b.s) a.s = b.s * 0.9; }
      if ('ry' in b) a.ry = b.ry! + ((((a.ry! - b.ry!) % 360) + 540) % 360 - 180);
      if ('sw' in b) a.sw = b.sw!;
      mv.push([n, a, b, Object.keys(b)]);
    });
    this.play({
      dur: ms, blend: true, live: mv.map((m) => m[0]),
      fn: (t) => {
        const p = Ease.outC(clamp(t / ms));
        for (const m of mv) for (const k of m[3]) { const a = m[1][k]!, b = m[2][k]; if (typeof b === 'number') m[0].s[k] = p >= 1 ? b : a + (b - a) * p; }
      },
      done: () => { for (const o of list) { this.end(o); o.done?.(true); } },
    });
    return true;
  }
  /** Drops every timeline (no end pose, no done). */
  clear(): void { const l = this.tl; this.tl = []; for (const o of l) this.end(o); }
  /** Runs every timeline to its end at once, with its done (a resize in the middle). */
  flush(): void {
    for (let k = 0; k < 6 && this.tl.length; k++) {
      const l = this.tl; this.tl = [];
      for (const o of l) { for (const e of o.at) e[1](true); o.fn?.(o.dur); this.end(o); o.done?.(true); }
    }
  }
  paint(): void { for (const n of this.nodes) n.apply(); }
  destroy(): void { this.dead = true; this.clear(); if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.extra = null; this.onRest = null; this.nodes = []; }
  private tick(ts: number): void {
    if (this.dead) return;
    const dt = this.last < 0 ? 0 : Math.min(ts - this.last, 48) * this.speed; this.last = ts; this.frames++;
    const list = this.tl.slice();
    for (const o of list) {
      if (!this.tl.includes(o)) continue;
      o.t += dt; if (o.t < 0) continue;
      const t = Math.min(o.t, o.dur);
      while (o.at.length && o.at[0]![0] <= t) o.at.shift()![1](false);
      o.fn?.(t);
      if (o.t >= o.dur && this.tl.includes(o)) { this.tl.splice(this.tl.indexOf(o), 1); this.end(o); o.done?.(false); }
    }
    this.paint();
    const fx = this.extra ? this.extra(dt) : false;
    if (this.tl.length || fx) this.raf = requestAnimationFrame(this.tickFn);
    else { this.raf = 0; this.onRest?.(); }
  }
}
