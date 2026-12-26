// CARDS-DESIGN-3 (D2), CARDS-V4: the light of the focused card. Started by the gate (card-design3-light-gate.tsx), which the Cards layout draws only while
// NET_CARDS_DESIGN3 is on and which fetches this module on demand (flag off: not in the page, not fetched). It watches for the one card that carries kb-live
// (the big card of the detail page, the card being revealed in a pack opening) and gives that card, and only that card, one soft band of light above it:
// the band crosses once, then follows the finger (or the mouse) across the card. Transform only, nothing runs at rest. Every other card stays a still picture.
// The rules live in card-design3-light-core.ts (one light at a time, nothing in reduced motion or with the data saver on).
import { OneLight, SWEEP_MS, bandAt } from './card-design3-light-core';

import type { LightCandidate, LightHandle, LightWorld } from './card-design3-light-core';
import type { Rarity } from '@/lib/cards/types';

const FOCUSED = '.card.kd3.kb-live';

function world(): LightWorld {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, saveData: conn?.saveData === true };
}

/** The one card that can be lit now: focused, not a half of a group photo, not a missing card. */
function scan(): LightCandidate<HTMLElement> | null {
  const el = document.querySelector<HTMLElement>(FOCUSED);
  if (!el || el.classList.contains('half') || el.classList.contains('kc-missing')) return null;
  const m = / r-(C|U|R|SR|UR|L)(?: |$)/.exec(` ${el.className} `);
  if (!m || !el.querySelector('.kb-face')) return null;
  return { el, rarity: m[1] as Rarity };
}

const alive = (el: HTMLElement): boolean => el.isConnected && el.classList.contains('kb-live');

/** Puts the band in the card's face: one pass, then it follows the pointer while it is over the card. */
export function mountBand(card: HTMLElement, r: Rarity): LightHandle | null {
  const face = card.querySelector<HTMLElement>('.kb-face');
  if (!face) return null;
  const band = document.createElement('div');
  band.className = 'kd3-sweep play';
  band.setAttribute('aria-hidden', 'true');
  band.style.setProperty('--sweep-ms', `${SWEEP_MS[r]}ms`);
  band.appendChild(document.createElement('i'));
  face.appendChild(band);
  let box: DOMRect | null = null;
  const enter = (): void => { box = card.getBoundingClientRect(); };
  const move = (e: PointerEvent): void => {
    if (!box) box = card.getBoundingClientRect();
    // classes change once only: the page's watcher listens to class changes
    if (!band.classList.contains('follow')) { band.classList.remove('play'); band.classList.add('follow'); }
    band.style.setProperty('--sx', `${bandAt((e.clientX - box.left) / Math.max(1, box.width))}%`);
  };
  const leave = (): void => { box = null; band.style.setProperty('--sx', '-190%'); };
  const done = (): void => { band.classList.remove('play'); band.classList.add('follow'); };
  card.addEventListener('pointerenter', enter);
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerleave', leave);
  band.addEventListener('animationend', done);
  return {
    destroy: () => {
      card.removeEventListener('pointerenter', enter);
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerleave', leave);
      band.removeEventListener('animationend', done);
      band.remove();
    },
  };
}

async function mount(c: LightCandidate<HTMLElement>): Promise<LightHandle | null> {
  return alive(c.el) ? mountBand(c.el, c.rarity) : null;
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
