// CARDS-DESIGN-3 (D2), CARDS-V4: the rules of the light of the new cards, as plain functions so they can be tested without a browser. Exactly ONE card is lit at a
// time (the focused one of the detail page or of the pack opening, the card that carries kb-live); every other card stays the still picture.
// CARDS-V4: the light is no longer the WebGL foil of D2 (its relief maps do not fit the smoothed frames, owner brief of 2026-12-26). It is one soft band of
// light ABOVE the card (the kit's fx/sweep.css), moved by transform only: it crosses once when the card is focused, then follows the finger.
//
// The light never touches the person: it is a translucent band on top, at most half opaque over the face (d3.css caps its peak). A card that cannot be lit
// (reduced motion, data saver, a half of a group photo, a missing card) keeps the still face: nothing breaks, nothing to see.
import type { Rarity } from '@/lib/cards/types';

/** How long the band takes to cross the card once, by edition (KFX.TIMES of the kit, the sweep column). */
export const SWEEP_MS: Record<Rarity, number> = { C: 380, U: 400, R: 520, SR: 620, UR: 720, L: 900 };

/** The band's place across the card for a finger at `f` (0 left edge, 1 right edge), as the percent of its own width (the kit's -190% to 250%). */
export function bandAt(f: number): number {
  const k = Math.min(1, Math.max(0, f));
  return Math.round((-190 + 440 * k) * 10) / 10;
}

/** What the page tells us about the world around the card. */
export interface LightWorld {
  /** prefers-reduced-motion: reduce. */
  reducedMotion: boolean;
  /** The data saver of the browser (navigator.connection.saveData). */
  saveData: boolean;
}

/** One card that may be lit: an opaque handle for the page code, its edition. */
export interface LightCandidate<El> {
  el: El;
  rarity: Rarity;
}

/** A light on a card: what the mount hands back. */
export interface LightHandle {
  destroy(): void;
}

export interface LightDeps<El extends object> {
  world(): LightWorld;
  /** The one focused card that can be lit right now, or null. */
  scan(): LightCandidate<El> | null;
  /** Mounts the light; null when it cannot (the still card stays). */
  mount(c: LightCandidate<El>): Promise<LightHandle | null>;
  /** Is this element still in the page and still the focused card. */
  alive(el: El): boolean;
}

/** Why a card is not lit, in words (for the tests and for a quiet console hint): null means it may be lit. */
export function whyNotLit(w: LightWorld): 'reduced-motion' | 'save-data' | null {
  if (w.reducedMotion) return 'reduced-motion';
  if (w.saveData) return 'save-data';
  return null;
}

/** The keeper of the single light. `step()` is called when the page may have changed; it never throws and never lights two cards. */
export class OneLight<El extends object> {
  private cur: { el: El; handle: LightHandle } | null = null;
  private pending: El | null = null;
  private token = 0;
  private gone = false;
  /** Cards that could not be lit: not tried again, the still card stays. */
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
