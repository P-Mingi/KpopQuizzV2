// CARDS-DESIGN-3 (D2): the rules of the light of the new cards, as plain functions so they can be tested without a browser. Exactly ONE card is lit at a time
// (the focused one of the detail page or of the pack opening, the card that carries kb-live); every other card stays the still picture. The engine
// (public/cards-d3/foil.js, the one of the approved prototype) is a plain file fetched on demand by that one card, never part of any bundle.
//
// The light never touches the person: the photo is drawn into the window of the frame as it is, and the frame is lit around it. A card that cannot be lit
// (no WebGL, reduced motion, data saver, no photo, a half of a group photo, a context that fails) keeps the still face of D1: nothing breaks, nothing to see.
import type { Rarity } from '@/lib/cards/types';

/** Where the engine and its maps live (static files of public/cards-d3). */
export const LIGHT_BASE = '/cards-d3/';
export const LIGHT_ENGINE = `${LIGHT_BASE}foil.js`;

/** The colours the light takes in each frame: main, accent and the dark ground (the first palette of the prototype). */
export const LIGHT_COLOURS: Record<Rarity, { main: string; accent: string; dark: string }> = {
  C: { main: '#6E7BF2', accent: '#F4FF3A', dark: '#0b0c24' },
  U: { main: '#E8174B', accent: '#37F2E6', dark: '#160208' },
  R: { main: '#2657FF', accent: '#FF6A1F', dark: '#040820' },
  SR: { main: '#8A55FF', accent: '#9FFFE0', dark: '#0e0424' },
  UR: { main: '#E9A93A', accent: '#FFF0A0', dark: '#0c0702' },
  L: { main: '#7B5CFF', accent: '#B9FF6A', dark: '#030306' },
};

/** The three maps of an edition: the frame (the 360 size of D1, 720 x 1112), its relief (normal) and its mask, half size (360 x 556). */
export function lightMaps(r: Rarity): { frame: string; normal: string; mask: string } {
  return { frame: `${LIGHT_BASE}frames/${r}-360.webp`, normal: `${LIGHT_BASE}maps/${r}-nor.webp`, mask: `${LIGHT_BASE}maps/${r}-msk.webp` };
}

/** What the page tells us about the world around the card. */
export interface LightWorld {
  /** prefers-reduced-motion: reduce. */
  reducedMotion: boolean;
  /** The data saver of the browser (navigator.connection.saveData). */
  saveData: boolean;
  /** A WebGL context can be made here (probed once). */
  webgl: boolean;
}

/** One card that may be lit: an opaque handle for the page code, its edition. */
export interface LightCandidate<El> {
  el: El;
  rarity: Rarity;
}

/** A light on a card: what the engine hands back. */
export interface LightHandle {
  destroy(): void;
}

export interface LightDeps<El extends object> {
  world(): LightWorld;
  /** The one focused card that can be lit right now, or null. */
  scan(): LightCandidate<El> | null;
  /** Fetches the engine, builds the plate, mounts the light; null when it cannot (the still card stays). */
  mount(c: LightCandidate<El>): Promise<LightHandle | null>;
  /** Is this element still in the page and still the focused card. */
  alive(el: El): boolean;
}

/** Why a card is not lit, in words (for the tests and for a quiet console hint): null means it may be lit. */
export function whyNotLit(w: LightWorld): 'reduced-motion' | 'save-data' | 'no-webgl' | null {
  if (w.reducedMotion) return 'reduced-motion';
  if (w.saveData) return 'save-data';
  if (!w.webgl) return 'no-webgl';
  return null;
}

/** The keeper of the single light. `step()` is called when the page may have changed; it never throws and never lights two cards. */
export class OneLight<El extends object> {
  private cur: { el: El; handle: LightHandle } | null = null;
  private pending: El | null = null;
  private token = 0;
  private gone = false;
  /** Cards that could not be lit (a failed fetch, a photo the browser will not let a texture read): not tried again, the still card stays. */
  private readonly failed = new WeakSet<object>();
  /** How many lights were ever mounted (the tests read it, and so can a console check). */
  mounted = 0;

  constructor(private readonly d: LightDeps<El>) {}

  /** The element that carries the light now, if any. */
  get lit(): El | null {
    return this.cur?.el ?? null;
  }

  private drop(): void {
    const c = this.cur;
    this.cur = null;
    this.pending = null;
    this.token += 1;
    try { c?.handle.destroy(); } catch { /* the card is already gone */ }
  }

  async step(): Promise<void> {
    if (this.gone) return;
    if (whyNotLit(this.d.world())) { this.drop(); return; }
    const seen = this.d.scan();
    const want = seen && this.d.alive(seen.el) ? seen : null;
    if (this.cur && (!want || want.el !== this.cur.el)) this.drop();
    if (!want || this.cur || this.pending === want.el || this.failed.has(want.el)) return;
    this.pending = want.el;
    const my = ++this.token;
    let handle: LightHandle | null = null;
    try { handle = await this.d.mount(want); } catch { handle = null; }
    if (my !== this.token || this.gone) { handle?.destroy(); return; }
    this.pending = null;
    // A card that lost the focus while its light was being built is not a failure: it may be lit when it is focused again. A card still focused that could not be lit stays failed.
    if (!handle) { if (this.d.alive(want.el)) this.failed.add(want.el); return; }
    this.cur = { el: want.el, handle };
    this.mounted += 1;
  }

  /** The page is closing or the flag layer unmounts: nothing stays lit. */
  stop(): void {
    this.gone = true;
    this.drop();
  }
}
