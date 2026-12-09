// KpopCards CARDS-UPGRADE-1, lane B: the engine under the v7 opening (prototype section 1): one clock that advances by frame time x speed (slow motion
// x0.25, hold to speed up x3), timers on that clock, the StepRunner of the opening on that clock (a tap is never lost: finish() runs every pending step,
// in order), Web Animations on transform and opacity only, spring easings as CSS linear(), and the physics sims that a jump ends. No React here.

export interface Sim { step: (dt: number) => void; end: () => void }
export interface Timer { due: number; fn: () => void; dead: boolean }
export type AnimOpts = KeyframeAnimationOptions;

const _sp: Record<number, string> = {};
/** A spring as a CSS linear() easing (damping ratio z, settles to 0.1 % at the end), with a cubic-bezier fallback. */
export function spring(z = 0.5): string {
  let lin = false;
  try { lin = typeof CSS !== 'undefined' && CSS.supports('animation-timing-function', 'linear(0, 1)'); } catch { lin = false; }
  if (!lin) return z < 0.45 ? 'cubic-bezier(.34,1.7,.64,1)' : z < 0.7 ? 'cubic-bezier(.34,1.45,.64,1)' : 'cubic-bezier(.22,1.12,.36,1)';
  const hit = _sp[z];
  if (hit) return hit;
  const w = 6.9 / z;
  const wd = w * Math.sqrt(1 - z * z);
  const n = 60;
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    pts.push(i === n ? 1 : +x.toFixed(4));
  }
  return (_sp[z] = `linear(${pts.join(',')})`);
}
export const EXPO_OUT = 'cubic-bezier(.16,1,.3,1)';
export const EXPO_IN = 'cubic-bezier(.7,0,.84,0)';
export const EASE = 'cubic-bezier(.2,.8,.2,1)';
export const INOUT = 'cubic-bezier(.65,0,.35,1)';

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
export const pick = <T,>(a: readonly T[]): T => a[(Math.random() * a.length) | 0]!;

/* Class names: every class of the opening is v7- prefixed, except the real card art's own. */
const KEEP = /^(card|cback|bm|bt|gem|ico|c-.*|ed-.*|k-.*|h[123]|half|p3|r-[CURSL]{1,2})$/;
/** 'pk-strip torn' becomes 'v7-pk-strip v7-torn'; the card art's classes stay. */
export const cx = (s: string): string => s.split(/\s+/).filter(Boolean).map((n) => (KEEP.test(n) ? n : `v7-${n}`)).join(' ');
/** '.pk-front .card' becomes '.v7-pk-front .card'. */
export const pfx = (s: string): string => s.replace(/\.([A-Za-z_][\w-]*)/g, (m, n: string) => (KEEP.test(n) ? m : `.v7-${n}`));
export function $(sel: string, root: ParentNode): HTMLElement {
  return root.querySelector(pfx(sel)) as HTMLElement;
}
export function $$(sel: string, root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(pfx(sel)));
}
export function el(tag: string, cls = '', html?: string): HTMLElement {
  const n = document.createElement(tag);
  if (cls) n.className = cx(cls);
  if (html != null) n.innerHTML = html;
  return n;
}

export class Core {
  t = 0;
  ff = false;
  slow = false;
  list: Timer[] = [];
  anims = new Set<Animation>();
  sims = new Set<Sim>();
  private pend: { fn: () => void; tm: Timer }[] = [];
  constructor(public reduced: () => boolean) {}

  speed(): number { return (this.slow ? 0.25 : 1) * (this.ff ? 3 : 1); }

  later(fn: () => void, ms: number): Timer {
    const e: Timer = { due: this.t + Math.max(0, ms), fn, dead: false };
    this.list.push(e);
    return e;
  }
  kill(e: Timer | null | undefined): void { if (e) e.dead = true; }
  /** Runs the timers that are due, earliest first. */
  runTimers(): void {
    for (let guard = 0; guard < 300; guard++) {
      let best: Timer | null = null;
      for (const e of this.list) if (!e.dead && e.due <= this.t && (!best || e.due < best.due)) best = e;
      if (!best) break;
      best.dead = true;
      try { best.fn(); } catch (err) { console.error(err); }
    }
    if (this.list.length > 40) this.list = this.list.filter((e) => !e.dead);
  }

  /* StepRunner of the opening: timed steps a tap runs to their end at once, in order. */
  get busy(): boolean { return this.pend.length > 0; }
  at(ms: number, fn: () => void): void {
    const e = { fn, tm: null as unknown as Timer };
    e.tm = this.later(() => { const i = this.pend.indexOf(e); if (i >= 0) this.pend.splice(i, 1); fn(); }, ms);
    this.pend.push(e);
  }
  finish(): boolean {
    if (!this.pend.length) return false;
    const rest = this.pend.slice().sort((a, b) => a.tm.due - b.tm.due);
    this.pend = [];
    rest.forEach((e) => this.kill(e.tm));
    rest.forEach((e) => { try { e.fn(); } catch (err) { console.error(err); } });
    return true;
  }
  cancel(): void { this.pend.forEach((e) => this.kill(e.tm)); this.pend = []; }

  /** Web Animations, transform and opacity only. The end state is written inline first, the animation plays from the start state (fill backwards for the delay): a finished or jumped animation leaves the element at its end. */
  anim(node: Element | null | undefined, frames: Keyframe[], o: AnimOpts = {}): Animation | null {
    const n = node as HTMLElement | null | undefined;
    if (!n) return null;
    const opts: KeyframeAnimationOptions = { fill: 'backwards', easing: 'linear', ...o };
    const last = frames[frames.length - 1] as Record<string, string>;
    for (const k in last) if (k !== 'offset' && k !== 'easing' && k !== 'composite') (n.style as unknown as Record<string, string>)[k] = String(last[k]);
    let a: Animation;
    try { a = n.animate(frames, opts); } catch { return null; }
    a.playbackRate = this.speed();
    this.anims.add(a);
    const done = (): void => { this.anims.delete(a); };
    a.addEventListener('finish', done);
    a.addEventListener('cancel', done);
    return a;
  }
  stopAnims(node: Element | null | undefined): void {
    if (!node || !node.getAnimations) return;
    node.getAnimations().forEach((a) => { if (this.anims.has(a)) a.cancel(); });
  }
  finishAnims(): void {
    for (const a of Array.from(this.anims)) {
      try {
        const t = a.effect?.getComputedTiming();
        if (t && t.endTime === Infinity) continue;
        a.finish();
      } catch { /* left to run */ }
    }
  }
  fade(node: Element | null | undefined, to: number, ms: number, delay = 0, easing = 'ease'): Animation | null {
    if (!node) return null;
    const from = getComputedStyle(node).opacity;
    return this.anim(node, [{ opacity: from }, { opacity: String(to) }], { duration: ms, delay, easing });
  }
  /** A jump: finishes every pending step, every finite animation and every sim, in order, up to 10 passes. Infinite loops keep running. */
  jump(): void {
    if (this.reduced()) this.finishAnims();
    for (let k = 0; k < 10; k++) {
      const any = this.finish();
      for (const s of Array.from(this.sims)) s.end();
      this.finishAnims();
      if (!any && !this.busy) break;
    }
  }
  applySpeed(root: Document | null): void {
    const s = this.speed();
    for (const a of this.anims) { try { if (a.updatePlaybackRate) a.updatePlaybackRate(s); else a.playbackRate = s; } catch { /* ignore */ } }
    root?.getAnimations().forEach((a) => { if (!this.anims.has(a)) { try { a.playbackRate = s; } catch { /* ignore */ } } });
  }
  reset(): void {
    this.cancel();
    for (const a of Array.from(this.anims)) a.cancel();
    this.sims.clear();
  }
  /** One frame: the clock advances by dt x speed, timers and sims run. Returns the scaled dt in ms. */
  frame(dt: number): number {
    const sdt = dt * this.speed();
    this.t += sdt;
    this.runTimers();
    for (const s of Array.from(this.sims)) s.step(sdt / 1000);
    return sdt;
  }
}
