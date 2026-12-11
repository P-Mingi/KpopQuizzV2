// KpopCards DESIGN-2, designer D2: the card module contract (W/CONTRACT.md) implemented over today's kit cards (W/context/kit/kit.js).
// The opening imports this when ?cards=kit, or when ../cards/A|B/cards.js is missing. No framework, no network: kit.css and the
// kit fonts are local files. Everything here is a thin wrapper: the faces are today's production cards (look 'v7', no blend mode).
import { cardFace, cardBack, setTilt, kitReady, setAssetBase as kitSetAssetBase } from '../../context/kit/kit.js';

export const DIRECTION = { id: 'kit', name: 'Today’s cards (kit adapter)' };

const KIT_CSS = new URL('../../context/kit/kit.css', import.meta.url).href;
const RATIO = 0.6472; // the photocard ratio of the 640 x 989 photos (CONTRACT.md)
const MQ = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const reduced = () => MQ.matches || document.documentElement.classList.contains('rm') || !!document.querySelector('.rm');

let injected = false;
function injectStyle() {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = KIT_CSS; l.dataset.cards = 'kit';
  document.head.appendChild(l);
  const s = document.createElement('style');
  s.dataset.cards = 'kit-adapter';
  // the contract's exact height; the tell glow a direction may draw on its back (the opening draws its own edge light anyway)
  s.textContent = `.kca-size{aspect-ratio:auto!important}
.kca-back{position:relative}
.kca-back .kca-tell{position:absolute;inset:0;border-radius:5.2% / 3.8%;pointer-events:none;opacity:0;z-index:3;
  box-shadow:inset 0 0 0 1.4cqi var(--tc),inset 0 0 6cqi var(--tc)}
.kca-back.tell .kca-tell{opacity:.9}`;
  document.head.appendChild(s);
}

let base = new URL('../../context/', import.meta.url);
kitSetAssetBase(base.href);
/** Photo URLs resolve against this folder (default W/context/). */
export function setAssetBase(url) { base = new URL(url, location.href); kitSetAssetBase(base.href); }

const H = (w) => Math.round(w / RATIO);
const TELL = { R: '#9FD0FF', SR: '#C9A6FF', UR: '#FFD27A', L: '#FF9BD0' };

/** A card face, exactly w x round(w / 0.6472) px. opts: { w, live, owned, isNew }. The kit never draws a stamp here (D2 draws stamps). */
export function cardEl(card, opts = {}) {
  injectStyle();
  const w = Math.round(opts.w ?? 287);
  const row = { ...card };
  if (card.rarity) row.rarity = card.rarity;
  const el = cardFace(row, { w, look: 'v7' });
  el.classList.add('kca-size');
  el.style.height = `${H(w)}px`;
  el.style.width = `${w}px`;
  if (opts.owned === false) { el.style.filter = 'grayscale(1) brightness(.75)'; }
  el.kcContract = { w, h: H(w) };
  if (opts.live) el.kcCleanup = attachTilt(el);
  return el;
}

/** The back of every card. opts: { w, tell: null | 'R' | 'SR' | 'UR' | 'L' }. The kit back has no tell of its own: a soft inner edge in the edition colour. */
export function cardBackEl(opts = {}) {
  injectStyle();
  const w = Math.round(opts.w ?? 287);
  const el = cardBack({ w });
  el.classList.add('kca-size', 'kca-back');
  el.style.height = `${H(w)}px`;
  el.style.width = `${w}px`;
  const t = document.createElement('i');
  t.className = 'kca-tell';
  el.appendChild(t);
  if (opts.tell && TELL[opts.tell]) { el.style.setProperty('--tc', TELL[opts.tell]); el.classList.add('tell'); }
  el.kcContract = { w, h: H(w) };
  return el;
}

/** Lean the card and move its light by hand. x, y in -1..1, on 0..1 (glare strength). */
export function setLight(el, x = 0, y = 0, on = 1) {
  if (!el) return el;
  setTilt(el, x, y, on);
  return el;
}

/** Pointer and device-orientation tilt on one card. Returns a cleanup function. Under reduced motion the card stays still. */
export function attachTilt(el) {
  if (reduced()) { setLight(el, 0, 0, 0); return () => {}; }
  let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0, on = 0, target = 0;
  const loop = () => {
    cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18; on += (target - on) * 0.18;
    setLight(el, cx, cy, on);
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) + Math.abs(target - on) > 0.002 ? requestAnimationFrame(loop) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const move = (e) => {
    const r = el.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    target = 1; kick();
  };
  const leave = () => { tx = 0; ty = 0; target = 0; kick(); };
  const orient = (e) => {
    if (e.gamma == null) return;
    tx = Math.max(-1, Math.min(1, e.gamma / 25)); ty = Math.max(-1, Math.min(1, (e.beta - 45) / 25)); target = 1; kick();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', leave);
  addEventListener('deviceorientation', orient);
  return () => {
    cancelAnimationFrame(raf);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerleave', leave);
    removeEventListener('deviceorientation', orient);
  };
}

/** Resolves when the fonts are loaded and every image under root is decoded. */
export async function ready(root = document) {
  injectStyle();
  // the kit stylesheet must be applied before a frame is measured
  const link = document.querySelector('link[data-cards="kit"]');
  if (link && !link.sheet) await new Promise((r) => { link.addEventListener('load', r, { once: true }); link.addEventListener('error', r, { once: true }); });
  await kitReady(root);
}
