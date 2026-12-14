// CARDS-DESIGN-2, lane ART: the one light of a card (the seam the opening drives). The model is the one of the F design module:
//  - setLight(el, x, y, on) writes three numbers (--lx, --ly, --lo, registered as non-inherited in styles/cards/cards-face.css) on the MOVING
//    layers of the card only (the elements marked `kb-mv`), and the lean as one transform on the tilt node (`.kb-tilt`, else the card itself);
//  - every moving layer reads the numbers inside `transform` or `opacity` only, so nothing static restyles or repaints;
//  - attachTilt feeds setLight from the pointer (mouse, pen, a pressed finger) and from the gyroscope, through a soft spring;
//  - cardsReady resolves when the photos are decoded and the Era two-ink pictures are made (or have fallen back), never later than a timeout.
// Client-only (it touches the DOM): the server renders the markup, nothing here runs there.
import { reduced } from './kc-tilt';

import type { AttachTilt, CardsReady, SetLight } from './design2-contract';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

interface LightCache { tilt: HTMLElement | null; mv: HTMLElement[]; n: number }
const CACHE = new WeakMap<HTMLElement, LightCache>();

/** The lean of F: perspective 420 cqi, 15 degrees by 11 degrees at full light. */
export const LEAN = { perspective: 420, rx: 11, ry: 15 } as const;

function layers(el: HTMLElement): LightCache {
  const mv = el.querySelectorAll<HTMLElement>('.kb-mv');
  let c = CACHE.get(el);
  // The layers of a card do not change after it is built; a re-render that adds some changes their count, which drops the cache.
  if (!c || c.n !== mv.length) {
    c = { tilt: el.querySelector<HTMLElement>('.kb-tilt') ?? el, mv: [...mv], n: mv.length };
    CACHE.set(el, c);
  }
  return c;
}

/** Lean the card and move its light by hand. x and y from -1 to 1 (0, 0 is the resting light), on from 0 (still) to 1 (live). */
export const setLight: SetLight = (el, x = 0, y = 0, on = 1) => {
  const c = layers(el);
  const X = clamp(x, -1, 1);
  const Y = clamp(y, -1, 1);
  const O = clamp(on, 0, 1);
  el.classList.add('kb-lit');
  const sx = X.toFixed(4);
  const sy = Y.toFixed(4);
  const so = O.toFixed(3);
  for (const n of c.mv) {
    const st = n.style;
    st.setProperty('--lx', sx);
    st.setProperty('--ly', sy);
    st.setProperty('--lo', so);
  }
  if (c.tilt) c.tilt.style.transform = `perspective(${LEAN.perspective}cqi) rotateX(${(-Y * LEAN.rx).toFixed(2)}deg) rotateY(${(X * LEAN.ry).toFixed(2)}deg)`;
};

/** Puts the card back to its resting light (no lean, light off). */
export function resetLight(el: HTMLElement): void {
  const c = layers(el);
  for (const n of c.mv) {
    n.style.removeProperty('--lx');
    n.style.removeProperty('--ly');
    n.style.removeProperty('--lo');
  }
  if (c.tilt) c.tilt.style.removeProperty('transform');
  el.classList.remove('kb-lit');
}

interface IosOrientation { requestPermission?: () => Promise<'granted' | 'denied'> }

/**
 * Pointer and gyroscope tilt on one live card. Does nothing under reduced motion. The gyroscope: on iOS the system asks for a permission,
 * and it is asked on a tap (the first press on the card), never at load; refused or never asked means no tilt from the gyroscope, and no
 * message. Elsewhere the event needs no permission. A card with data-auto="1" is driven by script and the inputs step aside.
 */
export const attachTilt: AttachTilt = (el) => {
  if (!el || reduced()) return () => undefined;
  const node: HTMLElement = el;
  let tx = 0, ty = 0, to = 0, cx = 0, cy = 0, co = 0, raf = 0, pressed = false, gyro = false, gyroOn = false;
  let base: { g: number; b: number } | null = null;
  const step = (): void => {
    raf = 0;
    cx += (tx - cx) * 0.16;
    cy += (ty - cy) * 0.16;
    co += (to - co) * 0.12;
    setLight(node, cx, cy, co);
    if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002 || Math.abs(to - co) > 0.004) raf = requestAnimationFrame(step);
  };
  const kick = (): void => { if (!raf) raf = requestAnimationFrame(step); };
  const move = (e: PointerEvent): void => {
    if (node.dataset.auto) return;
    if (e.pointerType !== 'mouse' && !pressed) return;
    const b = node.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) return;
    tx = clamp(((e.clientX - b.left) / b.width) * 2 - 1, -1, 1);
    ty = clamp(((e.clientY - b.top) / b.height) * 2 - 1, -1, 1);
    to = 1;
    kick();
  };
  const leave = (): void => { if (node.dataset.auto || gyro) return; tx = 0; ty = 0; to = 0; kick(); };
  const orient = (e: DeviceOrientationEvent): void => {
    if (node.dataset.auto || e.gamma == null || e.beta == null) return;
    if (!base) base = { g: e.gamma, b: e.beta };
    gyro = true;
    tx = clamp((e.gamma - base.g) / 22, -1, 1);
    ty = clamp((e.beta - base.b) / 22, -1, 1);
    to = Math.min(1, Math.hypot(tx, ty) * 1.6 + 0.25);
    kick();
  };
  const listenGyro = (): void => { if (gyroOn) return; gyroOn = true; window.addEventListener('deviceorientation', orient); };
  const D = (typeof window !== 'undefined' ? (window as unknown as { DeviceOrientationEvent?: IosOrientation }).DeviceOrientationEvent : undefined);
  const needsAsk = !!D && typeof D.requestPermission === 'function';
  const down = (e: PointerEvent): void => {
    pressed = true;
    move(e);
    // The iOS permission is asked on a tap, once. Refused or failed: nothing more, no message.
    if (needsAsk && !gyroOn && !asked) {
      asked = true;
      D?.requestPermission?.().then((s) => { if (s === 'granted') listenGyro(); }).catch(() => undefined);
    }
  };
  let asked = false;
  const up = (): void => { pressed = false; leave(); };
  if (D && !needsAsk) listenGyro();
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerleave', leave);
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  return () => {
    if (raf) cancelAnimationFrame(raf);
    node.removeEventListener('pointermove', move);
    node.removeEventListener('pointerleave', leave);
    node.removeEventListener('pointerdown', down);
    node.removeEventListener('pointerup', up);
    node.removeEventListener('pointercancel', up);
    if (gyroOn) window.removeEventListener('deviceorientation', orient);
  };
};

/** Preparations added by other modules (the Era two-ink pictures): each takes the root and resolves when done; one that throws is ignored. */
const PREPARE: Array<(root: ParentNode, signal: { stopped: boolean }) => Promise<void>> = [];
export function registerCardPrep(fn: (root: ParentNode, signal: { stopped: boolean }) => Promise<void>): void {
  if (!PREPARE.includes(fn)) PREPARE.push(fn);
}

function decoded(im: HTMLImageElement): Promise<void> {
  const done = (): Promise<void> => (typeof im.decode === 'function' ? im.decode().catch(() => undefined) : Promise.resolve());
  if (im.complete && im.naturalWidth) return done();
  return new Promise<void>((res) => {
    im.addEventListener('load', () => { void done().then(res); }, { once: true });
    im.addEventListener('error', () => res(), { once: true });
  });
}

/**
 * Resolves when every photo under `root` is decoded and every Era two-ink picture is made (or has fallen back to the CSS look). Never
 * rejects, never waits longer than `timeoutMs`: a slow photo must not hold a reveal.
 */
export const cardsReady: CardsReady = async (root, timeoutMs = 2500) => {
  const signal = { stopped: false };
  const work = (async (): Promise<void> => {
    const imgs = [...root.querySelectorAll<HTMLImageElement>('img')];
    await Promise.all(imgs.map((im) => decoded(im)));
    await Promise.all(PREPARE.map((p) => p(root, signal).catch(() => undefined)));
  })().catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<void>((res) => { timer = setTimeout(res, Math.max(0, timeoutMs)); });
  await Promise.race([work, cap]);
  signal.stopped = true;
  if (timer) clearTimeout(timer);
};
