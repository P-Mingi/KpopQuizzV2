// CARDS-DESIGN-2, lane ART: the Holo dot films, "Light Ocean" (rows of lightstick dots on arcs, a crowd seen from the stage), drawn on a canvas once
// and used as a mask image on the film nodes of a Holo face (card-face.tsx marks them data-bake="film" | "board"). Ported from direction A with the same
// seed (1080) so the dots land where the owner approved them. Nothing here runs on the server: the face markup is complete without it (the node stays
// hidden until baked, see .kb-baked in cards-face.css).
//
// The bitmaps are in the card's own unit space (100 units across), drawn at a bucketed number of pixels per unit, so one bitmap serves every card size
// of the same bucket; the cache is bounded (least recently used out). The bake is a few milliseconds per bitmap and is done per card, once.
import { HOLO, holoFace } from './face-masks';
import { registerCardPrep } from './card-light';
import { inkCards } from './era-ink';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** A's generator (a 32-bit mix), kept so the dots land exactly where A drew them. */
export function rngA(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface OceanCut { r?: number; hole?: number }

/** The dots, as a list of circles [x, y, radius] in canvas pixels (pure: the tests read this, the canvas only paints it). */
export function oceanDots(W: number, H: number, face: readonly [number, number, number, number] | null): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  const u = W / 100, cx = W * 0.5, cy = H + W * 0.52;
  const rnd = rngA(1080);
  const rMin = cy - H, rMax = Math.hypot(cx + 4 * u, cy);
  const F = face ? { x: face[0] * W, y: face[1] * H, rx: face[2] * W, ry: face[3] * H } : null;
  let r = rMin + 1.2 * u, row = 0;
  while (r < rMax) {
    const t = clamp((r - rMin) / (rMax - rMin), 0, 1);
    const sp = u * (2.7 - 1.25 * t), rad = sp * 0.33;
    const dt = sp / r, off = (row % 2) * 0.5 * dt;
    const tMax = Math.asin(Math.min(1, (cx + 2 * sp) / r));
    for (let a = -tMax + off; a <= tMax; a += dt) {
      if (rnd() < 0.06) continue;
      const x = cx + r * Math.sin(a) + (rnd() - 0.5) * sp * 0.2, y = cy - r * Math.cos(a) + (rnd() - 0.5) * sp * 0.2;
      const big = rnd() < 0.05;
      if (y < -sp || y > H + sp || x < -sp || x > W + sp) continue;
      let k = 1;
      if (F) {
        const e = Math.hypot((x - F.x) / F.rx, (y - F.y) / F.ry);
        k = e <= 1 ? 0 : e >= 1.55 ? 1 : ((e - 1) / 0.55) ** 1.4;
      }
      if (k < 0.08) continue;
      out.push([x, y, (big ? rad * 1.5 : rad) * k]);
    }
    r += sp * 0.9;
    row++;
  }
  return out;
}

const URLS = new Map<string, string>();
const MAX_URLS = 48;
const remember = (key: string, url: string): string => {
  URLS.set(key, url);
  if (URLS.size > MAX_URLS) { const oldest = URLS.keys().next().value; if (oldest !== undefined) URLS.delete(oldest); }
  return url;
};

/** Pixels per card unit, bucketed upward so a few bitmaps serve every size (a card 100 units wide). */
export function ppuFor(cssWidth: number, dpr: number): number {
  const need = (cssWidth > 0 ? cssWidth : 200) * Math.min(2, Math.max(1, dpr)) / 100;
  return need <= 1.5 ? 1.5 : need <= 2 ? 2 : need <= 3 ? 3 : 4;
}

function paint(wUnits: number, hUnits: number, ppu: number, face: readonly [number, number, number, number] | null, cut: OceanCut): string | null {
  if (typeof document === 'undefined') return null;
  const W = Math.max(1, Math.round(wUnits * ppu)), H = Math.max(1, Math.round(hUnits * ppu));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff';
  for (const [x, y, rr] of oceanDots(W, H, face)) { g.beginPath(); g.arc(x, y, rr, 0, 6.2832); g.fill(); }
  // The cut is erased after the dots are drawn (a clip while drawing changes their antialiasing).
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  if (cut.r && typeof g.roundRect === 'function') { g.rect(0, 0, W, H); g.roundRect(0, 0, W, H, cut.r * ppu); g.fill('evenodd'); }
  if (cut.hole) { const k = cut.hole * ppu; g.rect(k, k, W - 2 * k, H - 2 * k); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  return `url('${c.toDataURL('image/png')}')`;
}

/** The mask image of a film ("film": on the photo window, "board": on the frame ring only), cached by kind, bucket and focal point. */
export function oceanMask(kind: 'film' | 'board', ppu: number, fx: number, fy: number): string | null {
  const key = `${kind}:${ppu}:${fx.toFixed(1)}:${fy.toFixed(1)}`;
  const hit = URLS.get(key);
  if (hit) { URLS.delete(key); URLS.set(key, hit); return hit; }
  const w = HOLO.win;
  const url = kind === 'film' ? paint(w.w, w.h, ppu, holoFace(fx, fy), { r: w.r }) : paint(100, w.h + 2 * w.y, ppu, null, { hole: HOLO.hole });
  return url ? remember(key, url) : null;
}

/** Bakes every unbaked Holo film under `root` (a card is baked once: its root gets .kb-baked). Returns how many it did. */
export function bakeCards(root: ParentNode): number {
  let n = 0;
  const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  root.querySelectorAll<HTMLElement>('.card:not(.kb-baked)').forEach((card) => {
    const nodes = card.querySelectorAll<HTMLElement>('[data-bake]');
    if (!nodes.length) return;
    const fx = Number(card.dataset.fx), fy = Number(card.dataset.fy);
    const ppu = ppuFor(card.clientWidth, dpr);
    let ok = true;
    nodes.forEach((node) => {
      const kind = node.dataset.bake === 'board' ? 'board' : 'film';
      const url = oceanMask(kind, ppu, Number.isFinite(fx) ? fx : 50, Number.isFinite(fy) ? fy : 30);
      if (!url) { ok = false; return; }
      const v = `${url} 0 0/100% 100% no-repeat`;
      node.style.setProperty('-webkit-mask', v);
      node.style.setProperty('mask', v);
    });
    if (ok) { card.classList.add('kb-baked'); n++; }
  });
  return n;
}

let observer: MutationObserver | null = null;
/** Starts watching the page: every Holo card that appears is baked in the next frame. Safe to call twice. Returns a stop function. */
export function watchCardBakes(doc: Document = document): () => void {
  if (observer || typeof MutationObserver === 'undefined') return () => undefined;
  let queued = false;
  const run = (): void => { queued = false; bakeCards(doc); void inkCards(doc); };
  const queue = (): void => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  observer = new MutationObserver(queue);
  observer.observe(doc.body, { childList: true, subtree: true });
  queue();
  return () => { observer?.disconnect(); observer = null; };
}

// `cardsReady` (card-light) waits for this, so a reveal never shows a Holo without its dots.
registerCardPrep((root) => { bakeCards(root); return Promise.resolve(); });
