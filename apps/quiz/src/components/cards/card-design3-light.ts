// CARDS-DESIGN-3 (D2): the light of the focused card. Started by the gate (card-design3-light-gate.tsx), which the Cards layout draws only while NET_CARDS_DESIGN3 is on
// and which fetches this module on demand (flag off: not in the page, not fetched). It draws nothing. It watches for the one card that carries kb-live (the big card of the detail page, the card being revealed in a pack opening) and gives
// that card, and only that card, a WebGL light (public/cards-d3/foil.js, fetched on demand). Every other card stays a still picture.
// The rules live in card-design3-light-core.ts (one light at a time, nothing in reduced motion, nothing without WebGL or with the data saver on).
import { LIGHT_COLOURS, LIGHT_ENGINE, OneLight, lightMaps } from './card-design3-light-core';

import type { LightCandidate, LightHandle, LightWorld } from './card-design3-light-core';
import type { Rarity } from '@/lib/cards/types';

const FOCUSED = '.card.kd3.kb-live';
/** The size of the plate the photo is placed on: the frame's own size (720 x 1112). */
const PW = 720, PH = 1112;

let glProbe: boolean | null = null;
function webglHere(): boolean {
  if (glProbe !== null) return glProbe;
  try {
    const c = document.createElement('canvas');
    const g = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    glProbe = !!g;
    (g?.getExtension('WEBGL_lose_context') as { loseContext(): void } | null | undefined)?.loseContext();
  } catch { glProbe = false; }
  return glProbe;
}

function world(): LightWorld {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, saveData: conn?.saveData === true, webgl: webglHere() };
}

/** The one card that can be lit now: focused, one whole photo in its window (not a half of a group photo, not a drawn placeholder), not a missing card. */
function scan(): LightCandidate<HTMLElement> | null {
  const el = document.querySelector<HTMLElement>(FOCUSED);
  if (!el || el.classList.contains('half') || el.classList.contains('kc-missing')) return null;
  const m = / r-(C|U|R|SR|UR|L)(?: |$)/.exec(` ${el.className} `);
  const win = el.querySelector('.kb-win');
  if (!m || !win || win.querySelector('.c-pair') || win.querySelectorAll('img.c-photo').length !== 1) return null;
  return { el, rarity: m[1] as Rarity };
}

const alive = (el: HTMLElement): boolean => el.isConnected && el.classList.contains('kb-live');

const pct = (v: string, d: number): number => (v.endsWith('%') ? parseFloat(v) / 100 : d);

/** The card's own photo, placed in the window of the frame exactly as the page shows it (cover, focal point, the card's own zoom), on a transparent plate of the frame's size. Never altered. */
function plateOf(card: HTMLElement, img: HTMLImageElement, px: HTMLImageElement): HTMLCanvasElement | null {
  const win = card.querySelector<HTMLElement>('.kb-win');
  if (!win || !px.naturalWidth || !img.offsetWidth || !img.offsetHeight) return null;
  const fr = (k: 'left' | 'top' | 'width' | 'height'): number => parseFloat(win.style[k]) / 100;
  const x = fr('left') * PW, y = fr('top') * PH, w = fr('width') * PW, h = fr('height') * PH;
  if (!(w > 0 && h > 0)) return null;
  const cs = getComputedStyle(img);
  const [opx = '50%', opy = '50%'] = cs.objectPosition.split(' ');
  const [orx = '50%', ory = '50%'] = cs.transformOrigin.split(' ');
  const zoom = cs.transform.startsWith('matrix(') ? parseFloat(cs.transform.slice(7)) || 1 : 1;
  const k = Math.max(w / px.naturalWidth, h / px.naturalHeight);
  const dw = px.naturalWidth * k, dh = px.naturalHeight * k;
  const c = document.createElement('canvas');
  c.width = PW; c.height = PH;
  const g = c.getContext('2d');
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const ox = x + (parseFloat(orx) / img.offsetWidth) * w, oy = y + (parseFloat(ory) / img.offsetHeight) * h;
  g.translate(ox, oy); g.scale(zoom, zoom); g.translate(-ox, -oy);
  g.drawImage(px, x + (w - dw) * pct(opx, 0.5), y + (h - dh) * pct(opy, 0.5), dw, dh);
  g.restore();
  return c;
}

interface FoilApi { ready: Promise<unknown>; mode: string; destroy(): void }
type FoilModule = { mountFoil(el: HTMLElement, o: Record<string, unknown>): FoilApi };
let engine: Promise<FoilModule | null> | null = null;
/** The engine is fetched once, from the static folder, and only when a card is about to be lit. */
function loadEngine(): Promise<FoilModule | null> {
  engine ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ LIGHT_ENGINE).then((m) => m as FoilModule).catch(() => null);
  return engine;
}

async function mount(c: LightCandidate<HTMLElement>): Promise<LightHandle | null> {
  const card = c.el, img = card.querySelector<HTMLImageElement>('.kb-win img.c-photo');
  const face = card.querySelector<HTMLElement>('.kb-face'), words = card.querySelector('svg.kd3-type');
  if (!img || !face || !words) return null;
  if (!img.complete) await new Promise<void>((ok) => { img.addEventListener('load', () => ok(), { once: true }); img.addEventListener('error', () => ok(), { once: true }); });
  const mod = await loadEngine();
  if (!mod || !alive(card)) return null;
  // The photo goes to the engine through a second request with CORS (a texture needs it); if the file server does not allow it, the canvas read fails and the still card stays.
  const plate = await withCors(img).then((im) => (im ? plateOf(card, img, im) : null));
  if (!plate || !alive(card)) return null;
  const maps = lightMaps(c.rarity), col = LIGHT_COLOURS[c.rarity];
  const foil = mod.mountFoil(card, { edition: c.rarity, plate, frame: maps.frame, normal: maps.normal, mask: maps.mask, main: col.main, accent: col.accent, dark: col.dark, mount: face, before: words, touch: false, lean: 0 });
  await foil.ready;
  if (foil.mode === 'css' || !alive(card)) { foil.destroy(); return null; }
  return { destroy: () => foil.destroy() };
}

/** A copy of the photo that a texture may read (same file, requested with CORS), at the size the page loaded it. */
function withCors(img: HTMLImageElement): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((ok) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => { const probe = document.createElement('canvas'); probe.width = probe.height = 1; try { const g = probe.getContext('2d'); g?.drawImage(im, 0, 0, 1, 1); g?.getImageData(0, 0, 1, 1); } catch { ok(null); return; } ok(im); };
    im.onerror = () => ok(null);
    im.src = img.currentSrc || img.src;
  });
}

/** Starts watching the page; returns the function that stops it (and puts every card back to its still picture). */
export function startLight(): () => void {
  const one = new OneLight<HTMLElement>({ world, scan, mount, alive });
  let t = 0;
  const soon = (): void => { window.clearTimeout(t); t = window.setTimeout(() => { void one.step(); }, 120); };
  const mo = new MutationObserver(soon);
  mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  const rm = matchMedia('(prefers-reduced-motion: reduce)');
  rm.addEventListener('change', soon);
  soon();
  return () => { window.clearTimeout(t); mo.disconnect(); rm.removeEventListener('change', soon); one.stop(); };
}
