// The opening's clock, steps and animations. One clock advances by frame time x speed (Hold to speed up = x3, slow motion for
// the Gold flip), so timers, Web Animations (playbackRate) and particles all follow it. A tap during an animation runs jump():
// every pending step runs in order and every finite animation ends (reveal-steps.ts StepRunner + finishAnimations, with a scaled clock).
export const K = { t: 0, speed: 1, timers: [], anims: new Set(), sims: new Set() };
export function later(ms, fn) { const e = { due: K.t + Math.max(0, ms), fn, dead: false }; K.timers.push(e); return e; }
export function kill(e) { if (e) e.dead = true; }
export function runTimers() {
  for (let guard = 0; guard < 400; guard++) {
    let best = null;
    for (const e of K.timers) if (!e.dead && e.due <= K.t && (!best || e.due < best.due)) best = e;
    if (!best) break;
    best.dead = true;
    try { best.fn(); } catch (err) { console.error(err); }
  }
  if (K.timers.length > 60) K.timers = K.timers.filter((e) => !e.dead);
}
/** A group of timed steps that jump() can run to their end at once, in order. */
export class Seq {
  constructor() { this.p = []; }
  get busy() { return this.p.some((e) => !e.dead); }
  at(ms, fn) { const e = later(ms, () => { this.p = this.p.filter((x) => x !== e); fn(); }); e.run = fn; this.p.push(e); return e; }
  finish() {
    let ran = 0;
    for (let pass = 0; pass < 12 && this.p.length; pass++) {
      const list = this.p.filter((e) => !e.dead).sort((a, b) => a.due - b.due); this.p = [];
      for (const e of list) { e.dead = true; try { e.run(); } catch (err) { console.error(err); } ran++; }
    }
    return ran;
  }
  cancel() { for (const e of this.p) e.dead = true; this.p = []; }
}
/** Web Animation registered on the clock (its playbackRate follows the speed). */
export function A(el, frames, { dur = 400, ease = 'linear', delay = 0, fill = 'both', iter = 1, comp } = {}) {
  if (!el) return null;
  const a = el.animate(frames, { duration: dur, easing: ease, delay, fill, iterations: iter, composite: comp || 'replace' });
  a.playbackRate = K.speed;
  K.anims.add(a);
  // a finished animation leaves its end state as an inline style and lets go of its compositor layer (no filled animations pile up)
  a.finished.then(() => { K.anims.delete(a); if ((fill === 'both' || fill === 'forwards') && iter !== Infinity && el.isConnected) { try { a.commitStyles(); a.cancel(); } catch { /* not rendered */ } } }, () => K.anims.delete(a));
  return a;
}
export function setSpeed(s) { K.speed = s; for (const a of K.anims) { try { a.playbackRate = s; } catch { /* finished */ } } }
export function finishAnims() {
  for (const a of [...K.anims]) {
    try { if (a.effect && a.effect.getComputedTiming().endTime !== Infinity) a.finish(); } catch { /* cannot finish */ }
  }
}
/** A physics sim stepped by the loop; end() jumps it to its last state. */
export function sim(step, dur, end) { const s = { t: 0, step, dur, end }; K.sims.add(s); return s; }
export function stepSims(dt) {
  for (const s of [...K.sims]) { s.t += dt; if (s.t >= s.dur) { K.sims.delete(s); s.step(s.dur); s.end && s.end(); } else s.step(s.t); }
}
export function endSims() { for (const s of [...K.sims]) { K.sims.delete(s); s.step(s.dur); s.end && s.end(); } }

/** CSS linear() easing sampled from a damped spring of damping ratio z that settles (0.1 %) at the end of the duration. */
export function spring(z = 0.6, n = 36) {
  const w = 6.9 / z, wd = w * Math.sqrt(Math.max(1e-4, 1 - z * z));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    pts.push(i === n ? 1 : +x.toFixed(4));
  }
  return `linear(${pts.join(',')})`;
}
export const E = {
  out: 'cubic-bezier(.16,1,.3,1)', in: 'cubic-bezier(.7,0,.84,0)', ease: 'cubic-bezier(.2,.8,.2,1)', inout: 'cubic-bezier(.65,0,.35,1)',
  fling: 'cubic-bezier(.25,.6,.5,1)', press: 'cubic-bezier(.55,0,.9,.45)', overshoot: 'cubic-bezier(.25,1.1,.3,1.35)',
  s45: spring(0.45), s5: spring(0.5), s55: spring(0.55), s62: spring(0.62), s7: spring(0.7), s8: spring(0.8),
};
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const rnd = (a, b) => a + Math.random() * (b - a);
export const wait = (ms) => new Promise((r) => later(ms, r));
