// KpopCards CARDS-UPGRADE-1, lane B: the engine of the v7 opening, a port of the validated prototype (pack-opening-v7.html sections 6 to 10) onto the real
// card art. It is imperative on purpose (one clock, Web Animations, one canvas, physics sims): React owns the shell, the summary words and the buttons
// (v7-opening.tsx), this class owns the stage. The server decided every card; nothing here draws or decides a result. A tap is never lost (Core.finish),
// only transform and opacity animate, one canvas holds at most 260 particles, sound and vibration only after a gesture and per the prefs, reduced motion
// gives 200 ms fades with no shake, flash or particles.
import {
  GLOW, LABEL, LC, NEXT_AFTER, RCOL, SHARDS_V7, SLOWMO, SWIPE, TEAR_V7, TEARCOL, TL, TONE, VIBE_V7, FLIP_SPRING, MULTI_V7, RM_FADE,
  arrivalToast, autoTearMs, bestIndex, cardTags, chargeHint, chipText, gridGeom, gridOrder, hitAt, holdRate, inOut, isFling, layoutV7, miniPacks, packHint, releaseFinishes,
  ri as RI, rmShownAt, rowValue, shownAt, shownHint, stackPose, summaryGeom, summaryMountPlan, summaryOrder, summaryText, swipeMode, swipeProgress, takeoverScale, tapAlsoAdvances,
  tearSparks, triangles, warnOf, wishedToast,
} from '@/lib/cards/opening-plan-v7';
import type { SummaryMore } from '@/lib/cards/opening-plan-v7';
import { shortcutsOn } from '@/lib/keyboard-shortcuts';
import {
  MOUTH_LIGHT,
  AFTER_HIT, FLIP_STOPS, LEAK_HINT, SWEEP, announce, copyFate, edgeLightMs, ladderLine, rarityLine, tellsOf,
} from '@/lib/cards/opening-plan-d2';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

import { cardsReady, setLight } from './card-light';
import { Pack3D } from './pack-3d';
import { reducedMotion } from './fx';
import { BEAM_BLUE, BEAM_PINK, beamSprite, prepareWorld, worldNow } from './spotlight-world';
import { backHTML, cardHTML } from './v7-cards';
import { miniPackBox, miniPackProps, miniPackShell } from './v7-mini-packs';
import { $, $$, Core, EASE, EXPO_IN, EXPO_OUT, INOUT, clamp, cx, el, lerp, rnd, spring } from './v7-core';
import { Fx } from './v7-fx';
import { V7Sound } from './v7-sound';

import type { Pack3DHandle } from './design2-contract';
import type { PackInks } from './design2-contract';
import type { Root } from 'react-dom/client';
import type { Layout, RowV7, SummaryGeom, SummaryText, Warn } from '@/lib/cards/opening-plan-v7';
import type { Rarity } from '@/lib/cards/types';
import type { SlimCard } from '@/lib/cards/ui-types';

export interface EngineRow extends RowV7 { card: SlimCard; pal: readonly [string, string, string]; group: string }
export type Then = 'none' | 'stock' | 'stock5';
export interface SumInfo { text: SummaryText; vars: { titleY: number; totY: number; actY: number; ladder: boolean; progress: boolean }; multi: boolean; best: EngineRow; bestPos: number }
export interface EngineOpts {
  root: HTMLElement;
  rows: EngineRow[];
  multi: boolean;
  /** Px the summary keeps under its buttons for the extra lines of the lot (0: the prototype's layout). */
  reserve?: number;
  /** What the summary adds under the headline and under the totals (U1 W1); it is left out on a screen too short for it. */
  more?: SummaryMore;
  /** Packs of this opening (1 to 5): the mini packs of Open all. */
  packCount?: number;
  demo: boolean;
  title: string;
  /** The inks of the pack (theme or group); null: the default pack. */
  inks?: PackInks | null;
  /** The lot printed on the back seam of the pack. */
  lot?: string;
  golden: boolean;
  odds: number | null;
  /** Called once when the screen reaches the summary (analytics, the React words). */
  onSummary: (s: SumInfo) => void;
  /** Called when the player leaves; the engine has already flown the cards away. */
  onLeave: (then: Then) => void;
  /** A card of the summary was tapped (not in the demo). */
  onCard: (r: EngineRow) => void;
  /** CARDS-V4: Open 5 is torn (its first pack, or every pack at once): the opening turns the room dark. */
  onTear?: () => void;
  /** A set completed on this card: the panorama reveal runs over the opening, `done` resumes it. null: none. */
  pano?: (rowIndex: number, done: () => void) => boolean;
  /** Whether the next pack can be offered (stock left), for the leave handoff only. */
  /** What the opening says about card `i` (in show order) at the moment it is shown: the "first" line and the idol ladder (never counting cards still to come). */
  lineInfo?: (i: number) => LineInfo;
  /** The six gems of the idol ladder as markup (the ladder component of the card art), when the caller has it. */
  ladderHTML?: (owned: readonly Rarity[], exists: readonly Rarity[], fresh: Rarity | null) => string;
  stock5: boolean;
}

/** The "first" line and the ladder of one card of the opening. */
export interface LineInfo { first: string | null; owned: Rarity[]; exists: Rarity[] }

type Phase = 'idle' | 'pack' | 'tearing' | 'opening' | 'reveal' | 'leaving' | 'summary' | 'leaving-sum' | 'multi' | 'mdeal' | 'pano';
interface Pt { id: number; x0: number; y0: number; t0: number; mode: 'swipe' | 'hold' | 'none' | null; p0: number; r: DOMRect; lx: number; lt: number; v: number }

const PAPER: readonly string[] = ['#FF6FA8', '#FFD166', '#7CF2B0', '#6EC3FF', '#B892FF', '#FFFFFF', '#FF8E5E'];

/** The flip of Gold and Full Art: quick to 70 degrees, slow through the edge to 108 (the edge burns with light), then the face with an overshoot. */
function flipFrames(r: Rarity): Keyframe[] {
  const k = FLIP_STOPS[r] ?? [0.22, 0.62];
  return [
    { transform: 'rotateY(0deg)', easing: 'cubic-bezier(.5,0,1,1)' },
    { transform: 'rotateY(70deg)', offset: k[0], easing: 'linear' },
    { transform: 'rotateY(108deg)', offset: k[1], easing: 'cubic-bezier(.25,1.1,.3,1.35)' },
    { transform: 'rotateY(180deg)' },
  ];
}

export class Engine {
  core: Core;
  fx: Fx;
  snd: V7Sound;
  L!: Layout;
  G = { phase: 'idle' as Phase, token: 0, idx: 0, shown: false, shownAt: 0, warn: null as Warn, dir: 1 as 1 | -1, tearP: 0, packLive: false, auto: false, holding: null as null | { t: number }, queued: false, dragCard: null as HTMLElement | null, topCard: null as HTMLElement | null, heldCard: null as HTMLElement | null, shards: 0, shardShown: 0, sumT0: 0, tells: tellsOf([]) };
  R: Record<string, any> = {};
  private tilt = { tx: 0, ty: 0, x: 0, y: 0, lastPtr: -1e9, gyro: false };
  private raf = 0;
  /** The printed pack (PACK lane's Pack3D) and its React root; the engine moves it only through the handle. */
  private p3: Pack3DHandle | null = null;
  private p3root: Root | null = null;
  /** The roots of the five printed mini packs of Open 5 (one Pack3D each), unmounted with the slots. */
  private mroots: Root[] = [];
  private last = 0;
  private janitor = 0;
  private offs: (() => void)[] = [];
  private dead = false;
  private n: { app: HTMLElement; scene: HTMLElement; cam: HTMLElement; hint: HTMLElement; label: HTMLElement; tray: HTMLElement; shardsBox: HTMLElement; shardN: HTMLElement; pill: HTMLElement; rays: HTMLElement; tint: HTMLElement; dim: HTMLElement; flashN: HTMLElement; takeover: HTMLElement; toName: HTMLElement; toast: HTMLElement; far: HTMLElement; spot: HTMLElement; slit: HTMLElement; live: HTMLElement; ffBtn: HTMLElement; allBtn: HTMLElement; binder: HTMLElement | null };
  private rows: EngineRow[];
  private ff = false;

  constructor(private o: EngineOpts) {
    const root = o.root;
    this.rows = o.rows;
    this.core = new Core(() => reducedMotion());
    this.fx = new Fx($('.fx', root) as unknown as HTMLCanvasElement, () => reducedMotion());
    this.snd = new V7Sound(() => this.core.speed());
    this.n = {
      app: root, scene: $('.scene', root), cam: $('.cam', root), hint: $('.hint', root), label: $('.label', root), tray: $('.tray', root), shardsBox: $('.shards', root), shardN: $('.shard-n', root), pill: $('.pill', root),
      rays: $('.rays', root), tint: $('.r-tint', root), dim: $('.r-dim', root), flashN: $('.flash', root), takeover: $('.takeover', root), toName: $('.to-name', root), toast: $('.toast', root),
      far: $('.r-far', root), spot: $('.r-spot', root), slit: $('.slit', root), live: $('.live', root), ffBtn: $('.ff', root), allBtn: $('.ghost', root), binder: root.querySelector('[data-v7-binder]'),
    };
    // C2: the Spotlight world of every Full Art of this opening is made now, so the hit frame only reads it (kit R2 note 3).
    for (const r of this.rows) if (r.r === 'L' && r.card.img) void prepareWorld(r.card.img.src);
    this.layout();
    this.bind();
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
    this.motes();
    this.start();
  }

  /* ------------------------------------------------------------------ small helpers */
  get rm(): boolean { return reducedMotion(); }
  private later = (fn: () => void, ms: number) => this.core.later(fn, ms);
  private anim = (n: Element | null | undefined, f: Keyframe[], o: KeyframeAnimationOptions = {}) => this.core.anim(n, f, o);
  private fade = (n: Element | null | undefined, to: number, ms: number, d = 0, e = 'ease') => this.core.fade(n, to, ms, d, e);
  private setHint(html: string): void { this.n.hint.innerHTML = html; }
  private isTouch(): boolean { return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; }
  private buzz(p: readonly number[] | number | null | undefined): void { this.snd.buzz(p); }
  private rcOf(i: number): HTMLElement | null { const p = this.R.pile as HTMLElement | undefined; return p ? (p.querySelector(`.v7-rc[data-i="${i}"]`) as HTMLElement | null) : null; }
  private setRays(c: string, top?: number): void { this.n.rays.className = cx(c); if (top != null) this.n.rays.style.top = `${top}px`; }

  destroy(): void {
    this.dead = true;
    this.dropPack();
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.sumRaf);
    this.offs.forEach((f) => f());
    this.core.reset();
    this.snd.destroy();
  }

  layout(): void {
    const L = layoutV7(innerWidth, innerHeight);
    this.L = L;
    const s = this.n.app.style;
    const set = (k: string, v: number): void => s.setProperty(k, `${v}px`);
    set('--packW', L.packW); set('--packH', L.packH); set('--cardW', L.cardW); set('--cardH', L.cardH); set('--cy', L.cy); set('--labelY', L.labelY); set('--hintY', L.hintY); set('--slotW', L.slotW); set('--floorY', L.floorY); set('--hudH', L.hudH);
    this.fx.size();
  }
  private motes(): void { this.fx.clearMotes(); if (!this.rm) this.fx.motes(this.L.desk ? 30 : 20); }

  private bind(): void {
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions): void => { addEventListener(t, f, o); this.offs.push(() => removeEventListener(t, f, o)); };
    on('pointermove', (e) => { if (e.pointerType === 'mouse') { const T = this.tilt; T.tx = clamp((e.clientX / this.L.vw - 0.5) * 2, -1, 1); T.ty = clamp((e.clientY / this.L.vh - 0.5) * 2, -1, 1); T.lastPtr = performance.now(); } }, { passive: true });
    on('deviceorientation', (e) => { if (e.gamma == null) return; const T = this.tilt; T.gyro = true; T.tx = clamp(e.gamma / 25, -1, 1); T.ty = clamp(((e.beta ?? 45) - 45) / 25, -1, 1); });
    const unlock = (): void => this.snd.unlock();
    (['pointerdown', 'keydown', 'touchstart'] as const).forEach((t) => on(t as 'pointerdown', unlock, { capture: true, passive: true }));
    // UX-1 A3: F (fast-forward) is a one-key command, off with the "Keyboard shortcuts" switch; Escape stays.
    on('keydown', (e) => { if (e.key === 'Escape') this.revealAll(); if ((e.key === 'f' || e.key === 'F') && !e.repeat && shortcutsOn()) this.setFF(true); });
    on('keyup', (e) => { if (e.key === 'f' || e.key === 'F') this.setFF(false); });
    on('resize', () => this.layout());
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    const onMq = (): void => { this.n.app.classList.toggle('v7-rm', this.rm); this.motes(); };
    mq?.addEventListener?.('change', onMq);
    this.offs.push(() => mq?.removeEventListener?.('change', onMq));
    this.n.app.classList.toggle('v7-rm', this.rm);
    // The two buttons belong to React and outlive this engine: their listeners leave with it (development mounts the opening twice, and a stopped engine
    // that still heard "Reveal all" built a second last screen).
    const tap = (n: HTMLElement, t: string, f: (e: Event) => void): void => { n.addEventListener(t, f); this.offs.push(() => n.removeEventListener(t, f)); };
    const ff = this.n.ffBtn;
    const ffOn = (e: Event): void => { e.preventDefault(); try { ff.setPointerCapture((e as PointerEvent).pointerId); } catch { /* ignore */ } this.setFF(true); };
    const ffOff = (): void => this.setFF(false);
    tap(ff, 'pointerdown', ffOn);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => tap(ff, t, ffOff));
    tap(ff, 'keydown', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.setFF(true); } });
    tap(ff, 'keyup', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Enter' || e.key === ' ') this.setFF(false); });
    tap(this.n.allBtn, 'click', () => this.revealAll());
  }

  setFF(on: boolean): void {
    if (this.ff === on) return;
    this.ff = on;
    this.core.ff = on;
    this.n.ffBtn.classList.toggle('v7-on', on);
    this.core.applySpeed(document);
  }
  private ffStep(): void {
    if (!this.ff) return;
    const G = this.G;
    if (G.phase === 'pack') this.autoTear();
    else if (this.o.multi && G.phase === 'multi') this.tearAllAuto();
    else if (G.phase === 'reveal' && G.shown) { const c = this.rows[G.idx]!; if (this.core.t - G.shownAt > TL[c.r].dwell + 250) this.advance(); }
  }

  /* ------------------------------------------------------------------ the frame loop */
  private loop(nowT: number): void {
    if (this.dead) return;
    const dt = Math.min(50, nowT - this.last);
    this.last = nowT;
    const sdt = this.core.frame(dt);
    this.holdStep(sdt);
    this.updateMasks();
    this.ffStep();
    const red = this.rm;
    const T = this.tilt;
    if (!T.gyro && nowT - T.lastPtr > 2500) { T.tx = Math.sin(nowT * 0.00055) * 0.38; T.ty = Math.cos(nowT * 0.00041) * 0.24; }
    const k = 1 - Math.exp(-dt * 0.007);
    T.x += (T.tx - T.x) * k; T.y += (T.ty - T.y) * k;
    const tx = red ? 0 : T.x;
    const ty = red ? 0 : T.y;
    if (!red) {
      this.n.far.style.transform = `translate3d(${(-tx * 22).toFixed(1)}px,${(-ty * 14).toFixed(1)}px,0)`;
      this.n.spot.style.transform = `translate3d(${(-tx * 9).toFixed(1)}px,0,0)`;
    }
    const R = this.R;
    const G = this.G;
    if (R.float && G.packLive) {
      const t = this.core.t;
      const calm = G.phase === 'opening' ? 0 : 1;
      if (this.p3) { this.p3.pose(-ty * 12, tx * 16, t / 1000, calm, red); this.p3.light(tx, ty); }
    }
    const card = G.dragCard ? null : G.phase === 'reveal' && G.shown ? G.topCard : G.phase === 'summary' ? G.heldCard : null;
    // The one light of a card (card-light.ts). Never write --fx or --fy here: on a card they are the place of the face in the photo.
    if (card && !red) setLight(card, tx * 0.9, ty * 0.9, 1);
    this.fx.tick(sdt / 1000, tx, ty);
    if (++this.janitor % 20 === 0) for (const n of [this.n.rays, this.n.takeover]) if (n.classList.contains('v7-on') && !n.getAnimations().some((a) => a.playState === 'running') && +getComputedStyle(n).opacity < 0.01) n.classList.remove('v7-on');
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  /** Keep-out: the rect of every face on screen (the top card with its lift, tremble and drag, the tray, the summary, the Open 5 grid), minus a thin frame band; for a Full Art also the column above the card (the typed name). The particle canvas erases them every frame. */
  private updateMasks(): void {
    const G = this.G;
    const out: { x: number; y: number; w: number; h: number }[] = [];
    const add = (n: Element | null | undefined, inset = 0.03, above = false): void => {
      if (!n) return;
      const b = n.getBoundingClientRect();
      if (!b.width) return;
      const ins = b.width * inset;
      out.push({ x: b.left + ins - 1, y: b.top + ins - 1, w: b.width - 2 * ins + 2, h: b.height - 2 * ins + 2 });
      if (above) out.push({ x: b.left, y: 0, w: b.width, h: Math.max(0, b.top + ins) });
    };
    if (G.phase === 'reveal' || G.phase === 'leaving' || G.phase === 'pano') {
      const rc = this.rcOf(G.idx);
      add(rc?.querySelector('.v7-rc-lift'), 0.03, this.rows[G.idx]?.r === 'L');
      for (const s of Array.from(this.n.tray.children)) if (s.firstElementChild) add(s, 0);
    } else if (G.phase === 'summary' || G.phase === 'leaving-sum') {
      this.n.app.querySelectorAll('.v7-sc, .v7-mc').forEach((e) => add(e, 0.03));
    } else if (G.phase === 'mdeal') this.n.app.querySelectorAll('.v7-mc').forEach((e) => add(e, 0.03));
    this.fx.masks = out;
  }

  /* ------------------------------------------------------------------ start and reset */
  private reset(): void {
    const G = this.G;
    G.token++;
    this.core.reset();
    this.snd.tearStop();
    this.fx.clearBursts();
    this.fx.slow = 1;
    const n = this.n;
    n.scene.innerHTML = ''; n.label.innerHTML = ''; n.tray.innerHTML = ''; this.setHint('');
    n.shardsBox.innerHTML = ''; n.toName.innerHTML = ''; n.toName.style.opacity = '0';
    [n.takeover, n.rays, n.tint, n.dim, n.flashN].forEach((x) => { x.style.opacity = '0'; });
    n.rays.className = cx('rays'); n.takeover.classList.remove('v7-on', 'v7-world-on'); n.takeover.style.removeProperty('--wimg');
    [$('.hud', n.app), $('.ctrls', n.app), n.tray, n.hint, n.label].forEach((x) => { x.style.opacity = '1'; x.style.pointerEvents = ''; });
    n.ffBtn.hidden = false; n.allBtn.hidden = false;
    n.cam.style.transform = '';
    this.dropPack();
    Object.keys(this.R).forEach((k) => delete this.R[k]);
    Object.assign(G, { packLive: false, dragCard: null, queued: false, shown: false, topCard: null, heldCard: null, holding: null, auto: false });
    n.app.style.setProperty('--tone', '255,118,182');
  }

  start(drop = false): void {
    this.reset();
    const G = this.G;
    G.idx = 0; G.tearP = 0; G.dir = 1;
    G.warn = warnOf(this.rows.map((r) => r.r));
    G.tells = tellsOf(this.rows.map((r) => r.r), this.o.golden);
    G.shards = 0; G.shardShown = 0; this.setShardN(0);
    if (this.o.multi) this.setupMulti(drop); else this.setupPack(drop);
  }

  /* ------------------------------------------------------------------ the stage: the pack arrives, floats, breathes */
  private setupPack(drop: boolean): void {
    const G = this.G;
    const L = this.L;
    G.phase = 'pack';
    const w = G.warn;
    const z = el('div', `packzone${w ? ' warn' : ''}`);
    z.tabIndex = 0; z.setAttribute('role', 'button');
    z.setAttribute('aria-label', 'Open the pack. Swipe across the top, press and hold, or press Enter.');
    z.style.setProperty('--lc', MOUTH_LIGHT[G.tells.light]);
    z.style.setProperty('--tearY', `${TEAR_V7.lineY}%`);
    const title = this.o.golden ? 'GOLDEN PACK' : this.o.title;
    const W = this.L.packW;
    const hostH = Math.round(W / 0.6);
    z.innerHTML = `<i class="v7-halo"></i><div class="v7-p3" style="left:0;top:${Math.round((this.L.packH - hostH) / 2)}px;width:${W}px;height:${hostH}px"></div>`
      + `<div class="v7-holdring">${Array.from({ length: 20 }, (_, k) => `<i style="transform:rotate(${k * 18}deg) translateY(-28px)"></i>`).join('')}</div>`;
    this.mountPack3D(z, W, title);
    this.n.scene.appendChild(z);
    Object.assign(this.R, { zone: z, float: z.querySelector('.v7-p3'), front: z.querySelector('.v7-p3'), shadow: el('div'), refl: el('div'), ring: $('.holdring', z), halo: $('.halo', z) });
    this.R.ringDots = $$('.holdring i', z);
    this.R.foils = [];
    this.buildTray();
    G.packLive = true;
    this.bindPack(z);
    this.setHint(w ? `<b>${LEAK_HINT}</b> · ${this.isTouch() ? 'swipe' : 'drag across'} the top to open` : packHint(this.isTouch(), this.o.golden));
    if (w) this.buzz(VIBE_V7.warn);
    if (this.rm) { this.fade(z, 1, RM_FADE); return; }
    if (drop) {
      this.anim(z, [{ transform: `translate3d(0,${-L.vh * 0.9}px,0) rotate(-9deg)`, opacity: 1, easing: EXPO_IN }, { transform: 'translate3d(0,0,0) rotate(0deg) scale(1.04,.95)', opacity: 1, offset: 0.62, easing: spring(0.42) }, { transform: 'none', opacity: 1 }], { duration: 900 });
      this.later(() => { if (G.phase !== 'pack') return; this.snd.thump(); this.buzz(VIBE_V7.land); const r = z.getBoundingClientRect(); this.fx.burst(r.left + r.width / 2, L.floorY, { n: 18, colors: ['#FFD6EC', '#C9B8FF', '#FFFFFF'], speed: 160, angle: -Math.PI / 2, spread: 1.3, g: 260, size: 2, life: 0.7, jx: r.width * 0.35 }); }, 560);
    } else {
      this.anim(z, [{ transform: 'translate3d(0,40px,0) scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 760, easing: spring(0.55) });
    }
  }
  /** Draws the printed pack into the host of the zone. The handle arrives at commit; every use is guarded until then. */
  private mountPack3D(z: HTMLElement, w: number, _title: string): void {
    const host = z.querySelector<HTMLElement>('.v7-p3');
    if (!host) return;
    const root = createRoot(host);
    this.p3root = root;
    root.render(createElement(Pack3D, { kind: this.o.golden ? 'golden' : 'regular', w, theme: this.o.inks ?? null, lot: this.o.lot ?? 'A', floor: true, ref: (h: Pack3DHandle | null) => { this.p3 = h; if (h) this.fillEmerge(h); } }));
  }
  private fillEmerge(h: Pack3DHandle): void {
    const em = h.el.querySelector<HTMLElement>('.kp-emerge');
    if (!em) return;
    em.style.setProperty('--cardW', `${Math.round(h.w * 0.84)}px`);
    let s = '';
    for (let i = 0; i < 5; i++) s += `<div class="v7-eb" style="transform:translate(${(i - 2) * 0.8}px,${-i * 1.6}px)">${backHTML()}</div>`;
    em.innerHTML = s;
  }
  private emergeNode(): HTMLElement | null { return this.p3?.el.querySelector<HTMLElement>('.kp-emerge') ?? null; }
  private dropPack(): void {
    this.dropMini();
    const r = this.p3root;
    this.p3 = null; this.p3root = null;
    if (r) setTimeout(() => r.unmount(), 0);
  }
  private dropMini(): void {
    const rs = this.mroots;
    this.mroots = [];
    if (rs.length) setTimeout(() => rs.forEach((r) => r.unmount()), 0);
  }
  /** Steps `f` from 0 to 1 over `ms` of the scaled clock. */
  private ramp(ms: number, f: (k: number) => void): void {
    const core = this.core;
    let a = 0;
    const o = {
      step: (dt: number): void => { a += dt * 1000; const k = Math.min(1, a / ms); f(k); if (k >= 1) core.sims.delete(o); },
      end: (): void => { core.sims.delete(o); f(1); },
    };
    core.sims.add(o);
  }
  private buildTray(): void { this.n.tray.innerHTML = this.rows.map(() => '<div class="v7-slot"></div>').join(''); this.n.tray.style.opacity = '1'; }

  /* ------------------------------------------------------------------ the tear: swipe, press and hold, tap */
  private bindPack(z: HTMLElement): void {
    const G = this.G;
    let d: Pt | null = null;
    let holdT = 0;
    z.addEventListener('pointerdown', (e) => {
      if (G.phase !== 'pack' && G.phase !== 'tearing') return;
      if (G.phase === 'tearing' && G.auto) { this.jump(); return; }
      const r = z.getBoundingClientRect();
      d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), mode: null, p0: G.tearP, r, lx: e.clientX, lt: performance.now(), v: 0 };
      try { z.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      clearTimeout(holdT);
      holdT = window.setTimeout(() => { if (d && !d.mode) { d.mode = 'hold'; this.startHold(e.clientX - r.left, e.clientY - r.top); } }, TEAR_V7.holdAfter);
    });
    z.addEventListener('pointermove', (e) => {
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      const t = performance.now();
      if (!d.mode) {
        const m = swipeMode(dx, dy);
        if (m === 'swipe') {
          d.mode = 'swipe'; clearTimeout(holdT);
          if (G.tearP === 0) G.dir = dx > 0 ? 1 : -1;
          G.phase = 'tearing'; this.beginTear(); this.snd.tearStart();
        } else if (m === 'cancel') { d.mode = 'none'; clearTimeout(holdT); }
      }
      if (d.mode === 'swipe') {
        const dt = Math.max(1, t - d.lt);
        d.v = lerp(d.v, (e.clientX - d.lx) / dt, 0.35); d.lx = e.clientX; d.lt = t;
        const p = swipeProgress(d.p0, G.dir, dx, d.r.width);
        if (p > G.tearP) this.setTear(p);
        this.snd.tearMove(Math.abs(d.v));
        if (G.tearP >= TEAR_V7.complete) { d = null; this.completeTear(); }
      }
    });
    const up = (e: PointerEvent): void => {
      clearTimeout(holdT);
      if (!d || d.id !== e.pointerId) return;
      const m = d.mode;
      const v = d.v;
      const dd = d;
      d = null;
      if (m === 'swipe') {
        this.snd.tearStop();
        if (releaseFinishes(G.tearP, v, G.dir)) this.autoTear(TEAR_V7.flingMs);
        else if (G.phase === 'tearing') this.setHint('<b>Keep tearing</b> · or tap to finish');
      } else if (m === 'hold') this.stopHold();
      else if (!m && performance.now() - dd.t0 < 400) this.autoTear();
    };
    z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up);
    z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (G.phase === 'pack' || (G.phase === 'tearing' && !G.auto)) this.autoTear(); else this.jump(); } });
  }
  private beginTear(): void {
    const R = this.R;
    if (R.zone.classList.contains('v7-torn')) return;
    R.zone.classList.add('v7-torn');
    if (R.halo) this.fade(R.halo, 0, 300);
  }
  private setTear(p: number): void {
    const G = this.G;
    const R = this.R;
    const L = this.L;
    const prev = G.tearP;
    G.tearP = p;
    if (this.rm) return;
    const x = (G.dir > 0 ? p : 1 - p) * L.packW;
    this.p3?.setTear(p, G.dir);
    const r = (R.front as HTMLElement).getBoundingClientRect();
    this.fx.burst(r.left + x * (r.width / L.packW), r.top + r.height * (TEAR_V7.lineY / 100), { n: tearSparks(p - prev), colors: TEARCOL[G.warn === 'L' ? 'UR' : G.warn ?? 'none'], speed: 240, angle: -Math.PI / 2 - G.dir * 0.5, spread: 1.1, g: 700, size: 2.2, life: 0.55 });
    if (Math.floor(p * 8) > Math.floor(prev * 8)) this.buzz(VIBE_V7.tearTick);
  }
  private startHold(x: number, y: number): void {
    const G = this.G;
    const R = this.R;
    if (G.phase !== 'pack' && G.phase !== 'tearing') return;
    G.phase = 'tearing'; this.beginTear(); R.zone.classList.add('v7-held');
    R.ring.style.transform = `translate3d(${x}px,${y}px,0)`; R.ring.style.opacity = '1';
    this.snd.tearStart();
    G.holding = { t: performance.now() };
  }
  private stopHold(): void {
    this.G.holding = null; this.snd.tearStop();
    if (this.R.ring) this.R.ring.style.opacity = '0';
    if (this.G.phase === 'tearing') this.setHint('<b>Keep holding</b> · or swipe the top');
  }
  private holdStep(dt: number): void {
    const G = this.G;
    const R = this.R;
    if (!G.holding || G.phase !== 'tearing') return;
    const p = clamp(G.tearP + (dt / 1000) * holdRate(G.tearP), 0, 1);
    this.setTear(p); this.snd.tearMove(0.9 + p);
    const dots = R.ringDots as HTMLElement[];
    const on = Math.floor(p * dots.length);
    dots.forEach((dEl, k) => { const v = k < on ? '1' : '.18'; if (dEl.style.opacity !== v) dEl.style.opacity = v; });
    if (p >= 1) { G.holding = null; R.ring.style.opacity = '0'; this.completeTear(); }
  }
  autoTear(ms?: number): void {
    const G = this.G;
    if (G.phase !== 'pack' && G.phase !== 'tearing') return;
    G.phase = 'tearing'; G.auto = true; this.beginTear();
    this.snd.rip();
    const p0 = G.tearP;
    const dur = ms ?? autoTearMs(p0);
    const tok = G.token;
    if (this.rm) { this.core.at(60, () => { if (tok === G.token) this.completeTear(); }); return; }
    const t0 = this.core.t;
    const core = this.core;
    const o = {
      step: (): void => { const k = clamp((core.t - t0) / dur, 0, 1); this.setTear(lerp(p0, 1, inOut(k))); if (k >= 1) { core.sims.delete(o); if (tok === G.token) this.completeTear(); } },
      end: (): void => { core.sims.delete(o); this.setTear(1); if (tok === G.token) this.completeTear(); },
    };
    core.sims.add(o);
  }

  /* ------------------------------------------------------------------ the tear completes */
  private completeTear(): void {
    const G = this.G;
    const R = this.R;
    const L = this.L;
    if (G.phase === 'opening' || G.phase === 'reveal') return;
    G.phase = 'opening'; G.auto = false; G.holding = null;
    this.setHint('');
    this.snd.tearStop(); this.snd.pop(); this.buzz(VIBE_V7.tear);
    const tok = G.token;
    const w = G.warn;
    this.p3?.setTear(1, G.dir);
    if (this.rm) {
      this.fade(R.float, 0, RM_FADE);
      this.core.at(RM_FADE, () => { if (tok === G.token) this.buildPile(true); });
      return;
    }
    const dir = G.dir;
    const core = this.core;
    const flap = {
      age: 0,
      step: (dt: number): void => { flap.age += dt; this.p3?.flap(flap.age, dir, 1); if (flap.age > 0.75) flap.end(); },
      end: (): void => { core.sims.delete(flap); this.p3?.flap(0.75, dir, 1); },
    };
    core.sims.add(flap);
    this.ramp(1250, (k) => this.p3?.mouth(k < 0.28 ? k / 0.28 : Math.max(0, 1 - (k - 0.28) / 0.72)));
    this.ramp(950, (k) => this.p3?.bloom(0.95 * (1 - k)));
    const rays = this.n.rays;
    const rr = (R.zone as HTMLElement).getBoundingClientRect();
    // The light of the mouth is warm for a Gold and a Full Art; a Full Art turns prismatic PRISM_AT_MS later (a tell never goes above the contents).
    this.setRays(`rays on${w ? '' : ' white'}`, rr.top + rr.height * 0.12);
    this.anim(rays, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: w ? 0.95 : 0.45, transform: 'scale(1)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.1)' }], { duration: w ? 1500 : 1000, easing: EASE });
    if (w === 'UR') this.anim(this.n.tint, [{ opacity: 0 }, { opacity: 0.7, offset: 0.3 }, { opacity: 0 }], { duration: 1500, easing: EASE });
    const mx = rr.left + rr.width / 2;
    const my = rr.top + rr.height * (TEAR_V7.lineY / 100);
    this.fx.burst(mx, my, { n: w ? 46 : 32, colors: TEARCOL[w === 'L' ? 'UR' : w ?? 'none'], speed: w ? 560 : 440, angle: -Math.PI / 2, spread: 0.9, g: 420, size: w ? 2.8 : 2.4, life: 1.2, jx: rr.width * 0.3 });
    if (G.tells.prismAtMs !== null) {
      this.core.at(G.tells.prismAtMs, () => {
        if (tok !== G.token) return;
        this.setRays('rays on prism', rr.top + rr.height * 0.12);
        this.anim(this.n.rays, [{ opacity: 0.5, transform: 'scale(.8)' }, { opacity: 0.75, transform: 'none' }], { duration: 1400, easing: EASE });
        this.fx.burst(mx, my, { n: 26, colors: RCOL.L, speed: 380, angle: -Math.PI / 2, spread: 1.4, g: 260, size: 3.2, type: 'glint', life: 1.3, jx: rr.width * 0.4 });
        this.snd.tone(1568, 0, 0.5, 'triangle', 0.05, 0.5); this.snd.tone(2093, 0.1, 0.6, 'triangle', 0.04, 0.6); this.snd.tone(2637, 0.2, 0.8, 'triangle', 0.04, 0.7);
      });
    }
    if (w) { this.snd.tone(w === 'L' ? 1568 : 1318.5, 0.05, 0.6, 'triangle', 0.05, 0.6); this.snd.tone(w === 'L' ? 2093 : 1760, 0.12, 0.8, 'triangle', 0.04, 0.7); }
    this.shake(w ? 5 : 3.5, 220);
    if (w) this.buzz(VIBE_V7.warnTear);
    R.zone.classList.add('v7-open');
    this.core.at(120, () => { if (tok !== G.token) return; this.snd.whoosh(0.8); const em = this.emergeNode(); if (em) { em.style.opacity = '1'; this.anim(em, [{ transform: 'translateZ(0) translateY(0)' }, { transform: `translateZ(0) translateY(${-L.packH * 0.6}px)` }], { duration: 620, easing: spring(0.62) }); } });
    this.core.at(560, () => { if (tok === G.token) this.buildPile(false); });
  }
  private shake(amp: number, ms: number): void {
    if (this.rm) return;
    const f: Keyframe[] = [];
    for (let i = 0; i <= 8; i++) { const k = 1 - i / 8; const a = amp * k * k; f.push({ transform: i === 8 ? 'none' : `translate3d(${rnd(-a, a).toFixed(1)}px,${rnd(-a, a).toFixed(1)}px,0) rotate(${(rnd(-a, a) * 0.08).toFixed(2)}deg)` }); }
    this.anim(this.n.cam, f, { duration: ms, easing: 'linear' });
  }
  private flash(peak: number, ms: number): void { if (this.rm) return; this.anim(this.n.flashN, [{ opacity: 0 }, { opacity: peak, offset: 0.12 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); }
  private dimChrome(to: number, ms: number): void { [$('.hud', this.n.app), $('.ctrls', this.n.app), this.n.tray, this.n.hint].forEach((n) => { this.fade(n, to, ms); n.style.pointerEvents = to < 0.5 ? 'none' : ''; }); }

  /* ------------------------------------------------------------------ the pile: a FLIP from the cards in the pack */
  private buildPile(reduced: boolean): void {
    const G = this.G;
    const R = this.R;
    const L = this.L;
    const tok = G.token;
    G.phase = 'reveal';
    const pile = el('div', 'pile');
    pile.tabIndex = 0; pile.setAttribute('role', 'button'); pile.setAttribute('aria-label', 'Card. Swipe it away or press Enter for the next one.');
    this.rows.forEach((c, i) => {
      const rc = el('div', 'rc');
      rc.dataset.i = String(i);
      rc.style.zIndex = String(10 - i);
      rc.style.transform = stackPose(i);
      if (RI(c.r) >= 2) rc.classList.add('v7-foiled');
      rc.innerHTML = `<div class="v7-rc-lift"><i class="v7-rc-aura"></i><i class="v7-rc-ring"></i><i class="v7-rc-glow"></i><div class="v7-rc-flip"><div class="v7-side v7-back">${backHTML()}</div><div class="v7-side v7-front">${cardHTML(c.card, c.wished)}<span class="v7-stamp">NEW</span></div></div></div>`;
      pile.appendChild(rc);
    });
    this.n.scene.appendChild(pile);
    R.pile = pile;
    this.bindPile(pile);
    if (reduced || this.rm) {
      pile.style.opacity = '0'; this.fade(pile, 1, RM_FADE);
      if (R.zone) this.fade(R.zone, 0, RM_FADE);
      this.core.at(RM_FADE + 20, () => { if (tok === G.token) { if (R.zone) R.zone.remove(); this.whenReady(pile, () => this.startCard(0)); } });
      return;
    }
    const emn = this.emergeNode();
    const src = ((emn?.lastElementChild ?? this.R.float) as HTMLElement).getBoundingClientRect();
    const dst = pile.getBoundingClientRect();
    const sx = src.left + src.width / 2 - (dst.left + dst.width / 2);
    const sy = src.top + src.height / 2 - (dst.top + dst.height / 2);
    const s = src.width / dst.width;
    if (emn) emn.style.opacity = '0';
    this.anim(pile, [{ transform: `translate3d(${sx}px,${sy}px,0) scale(${s})` }, { transform: 'none' }], { duration: 640, easing: spring(0.58) });
    G.packLive = false;
    this.anim(R.float, [{ transform: R.float.style.transform || 'none', opacity: 1, easing: EXPO_IN }, { transform: `translate3d(${G.dir * 14}px,${L.vh * 0.55}px,0) rotate(${G.dir * 9}deg) rotateX(-38deg) scale(.88)`, opacity: 0 }], { duration: 640 });
    this.fade(R.shadow, 0, 300); this.fade(R.refl, 0, 260);
    this.snd.whoosh(0.5, 0.05);
    this.core.at(660, () => { if (tok === G.token && R.zone) { R.zone.remove(); R.zone = null; } });
    this.core.at(560, () => { if (tok === G.token) this.whenReady(pile, () => this.startCard(0)); });
  }

  /** Every card of the pack is prepared (photos decoded, Era two-ink made) before the first one turns; the wait is capped, so a slow photo never holds the reveal. */
  private whenReady(pile: HTMLElement, go: () => void): void {
    const tok = this.G.token;
    void cardsReady(pile, 2500).then(() => { if (tok === this.G.token) go(); }, () => { if (tok === this.G.token) go(); });
  }

  /* ------------------------------------------------------------------ each card: the edition sets its moment */
  private startCard(i: number): void {
    const G = this.G;
    const R = this.R;
    const tok = G.token;
    const c = this.rows[i];
    const rc = this.rcOf(i);
    if (!c || !rc) return;
    G.idx = i; G.phase = 'reveal'; G.shown = false;
    const ri = RI(c.r);
    const T = TL[c.r];
    const lift = $('.rc-lift', rc);
    const flip = $('.rc-flip', rc);
    const glow = $('.rc-glow', rc);
    const aura = $('.rc-aura', rc);
    const card = rc.querySelector('.v7-front .card') as HTMLElement;
    if (G.topCard) G.topCard.classList.remove('v7-live', 'kb-live', 'kb-lit', 'kb-blend');
    // Only the one foreground card moves: it alone gets the live hints (will-change, and the Holo blend with its alpha fallback in the face css).
    G.topCard = card; card.classList.add('v7-live', 'kb-live', 'kb-lit');
    if (c.r === 'R') card.classList.add('kb-blend');
    // Lit while the card is still face down, so the first raster of its light never lands on the reveal.
    if (!this.rm) setLight(card, 0, 0, 1);
    rc.classList.add('v7-top');
    this.n.app.style.setProperty('--tone', TONE[c.r]);
    this.n.tint.style.setProperty('--tc', TONE[c.r]);
    rc.style.setProperty('--gc', ri >= 5 ? '#FFFFFF' : ri >= 4 ? '#FFD36B' : '#D9B8FF');
    rc.style.setProperty('--gc2', GLOW[c.r]);
    this.setHint(`<span class="v7-sr">Card ${i + 1} of ${this.rows.length}</span>`);
    this.n.label.innerHTML = '';
    const ok = (): boolean => tok === G.token && G.idx === i;
    if (this.rm) {
      const wait = rmShownAt(c.r) - RM_FADE;
      if (T.charge) { this.setHint(chargeHint(c.r)); this.fade(glow, 0.8, RM_FADE); }
      this.core.at(wait, () => {
        if (!ok()) return;
        this.snd.flip();
        const back = $('.back', rc);
        const front = $('.front', rc);
        flip.style.transform = 'none'; front.style.transform = 'none'; front.style.opacity = '0';
        this.fade(back, 0, RM_FADE); this.fade(front, 1, RM_FADE); this.fade(glow, 0, RM_FADE);
        if (ri >= 5) { const S = takeoverScale(this.L); lift.style.transform = `translate3d(0,${S.dy}px,0) scale(${S.s})`; this.takeoverIn(c, true); }
        else if (ri >= 4) this.fade(this.n.tint, 0.5, RM_FADE);
      });
      this.core.at(wait + RM_FADE, () => { if (ok()) this.afterFlip(i, true); });
      return;
    }
    if (ri === 2) this.anim(lift, [{ transform: 'none' }, { transform: 'translate3d(0,-6px,0) scale(1.015)' }], { duration: T.charge, easing: EXPO_OUT });
    if (ri === 3) {
      this.setTone('SR', 0.55);
      this.setHint(chargeHint(c.r));
      this.anim(glow, [{ opacity: 0 }, { opacity: 1 }], { duration: T.charge, easing: EASE });
      this.anim(lift, [{ transform: 'none' }, { transform: 'translate3d(0,-8px,0) rotate(-1.6deg) scale(1.03)', offset: 0.45 }, { transform: 'translate3d(0,-10px,0) rotate(1.2deg) scale(1.04)', offset: 0.75 }, { transform: 'translate3d(0,-10px,0) scale(1.04)' }], { duration: T.charge, easing: INOUT });
      this.snd.tone(196, 0, 0.45, 'triangle', 0.05, 0.3, 392); this.buzz(VIBE_V7.SRcharge);
    }
    if (ri >= 4) {
      this.setHint(chargeHint(c.r));
      const frames: Keyframe[] = [];
      const n = 26;
      for (let k = 0; k <= n; k++) { const e = k / n; const a = k === n ? 0 : 0.4 + e * (ri === 5 ? 3.4 : 2.6); const sgn = k % 2 ? 1 : -1; frames.push({ transform: k === n ? 'translate3d(0,-6px,0) scale(1.03)' : `translate3d(${(sgn * a).toFixed(2)}px,${(-e * 6).toFixed(2)}px,0) rotate(${(sgn * a * 0.45).toFixed(2)}deg) scale(${(1 + e * 0.03).toFixed(3)})` }); }
      this.anim(lift, frames, { duration: T.charge, easing: 'linear' });
      this.anim(glow, [{ opacity: 0 }, { opacity: 0.55, offset: 0.25 }, { opacity: 0.25, offset: 0.4 }, { opacity: 0.8, offset: 0.62 }, { opacity: 0.45, offset: 0.75 }, { opacity: 1 }], { duration: T.charge, easing: 'ease-in-out' });
      this.anim(aura, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 0.9, transform: 'scale(1)' }], { duration: T.charge, easing: EASE });
      if (ri === 4) { this.fade(this.n.tint, 0.55, T.charge, 0, EASE); this.fade(this.n.dim, 0.3, T.charge); }
      else { this.fade(this.n.dim, 0.86, T.charge, 0, EASE); this.setRays('rays on prism', this.L.cy); this.fade(this.n.rays, 0.25, T.charge); }
      this.dimChrome(0.25, T.charge);
      this.snd.hum(T.charge + 200, ri); this.buzz(ri === 5 ? VIBE_V7.Lcharge : VIBE_V7.URcharge);
      const pr = (R.pile as HTMLElement).getBoundingClientRect();
      for (let k = 0; k < 6; k++) this.core.at(k * (T.charge / 6), () => { if (ok()) this.fx.burst(pr.left + pr.width / 2, pr.top + pr.height * 0.9, { n: 4, colors: ri === 5 ? RCOL.L : RCOL.UR, speed: 120, angle: -Math.PI / 2, spread: 0.5, g: -60, size: 2.2, life: 1.1, jx: pr.width * 0.55, drag: 0.6 }); });
      if (ri === 4) this.core.at(T.charge * SLOWMO.from, () => { if (ok()) this.fx.slow = SLOWMO.factor; });
    }
    this.core.at(T.charge, () => {
      if (!ok()) return;
      this.snd.flip(); this.snd.whoosh(0.3 + ri * 0.15);
      const sp = FLIP_SPRING[c.r];
      if (ri <= 1) this.anim(flip, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: T.flip, easing: spring(sp) });
      if (ri === 2) {
        this.anim(flip, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: T.flip, easing: spring(sp) });
        this.anim(lift, [{ transform: 'translate3d(0,-6px,0) scale(1.015)' }, { transform: 'none' }], { duration: T.flip, easing: spring(sp) });
      }
      if (ri === 3) {
        this.anim(flip, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: T.flip, easing: spring(sp) });
        this.anim(lift, [{ transform: 'translate3d(0,-10px,0) scale(1.04)' }, { transform: 'translate3d(0,-26px,0) scale(1.12)', offset: 0.42, easing: spring(0.45) }, { transform: 'none' }], { duration: T.flip + 120 });
        this.fade(glow, 0, T.flip * 0.6, T.flip * 0.4);
      }
      if (ri === 4) {
        this.anim(flip, flipFrames(c.r), { duration: T.flip });
        this.anim(lift, [{ transform: 'translate3d(0,-6px,0) scale(1.03)' }, { transform: 'translate3d(0,-18px,0) scale(1.13)', offset: 0.6, easing: spring(0.5) }, { transform: 'none' }], { duration: T.flip + 200 });
        this.fade(glow, 0, 400, T.flip * 0.6);
      }
      if (ri === 5) {
        const S = takeoverScale(this.L);
        this.anim(flip, flipFrames(c.r), { duration: T.flip });
        this.anim(lift, [{ transform: 'translate3d(0,-6px,0) scale(1.03)' }, { transform: `translate3d(0,${S.dy}px,0) scale(${S.s})` }], { duration: T.flip + 200, easing: spring(0.55) });
        this.fade(glow, 0, 300, T.flip * 0.4);
      }
    });
    const edgeAt = edgeLightMs(c.r);
    if (edgeAt !== null) this.core.at(edgeAt, () => { if (ok()) this.slit(c.r); });
    this.core.at(hitAt(c.r), () => { if (ok()) this.hitFx(i, rc, card); });
    this.core.at(hitAt(c.r) + AFTER_HIT[c.r].line, () => { if (ok()) this.showLine(i); });
    this.core.at(T.charge + T.flip, () => { if (ok()) this.afterFlip(i, false); });
  }
  /** The light that flares from the edge of a Gold or Full Art card as it passes edge-on (a vertical slit that widens, then goes). */
  private slit(r: Rarity): void {
    if (this.rm) return;
    const s = this.n.slit;
    s.style.setProperty('--sc', TONE[r]);
    this.anim(s, [{ opacity: 0, transform: 'translate3d(-50%,-50%,0) scaleX(1) scaleY(.9)' }, { opacity: 1, transform: 'translate3d(-50%,-50%,0) scaleX(5) scaleY(1.1)', offset: 0.45 }, { opacity: 0, transform: 'translate3d(-50%,-50%,0) scaleX(26) scaleY(1.25)' }], { duration: 420, easing: EXPO_OUT });
  }
  private sweepCard(card: HTMLElement | null, ms: number, delay = 0, gold = false): void {
    const s = card?.querySelector('.v7-sweep') as HTMLElement | null;
    if (!s || this.rm) return;
    s.classList.toggle('v7-gold', gold);
    this.anim(s, [{ transform: 'translateX(-140%) skewX(-14deg)', opacity: 1 }, { transform: 'translateX(260%) skewX(-14deg)', opacity: 1, offset: 0.98 }, { transform: 'translateX(260%) skewX(-14deg)', opacity: 0 }], { duration: ms, delay, easing: INOUT });
  }
  private hitFx(i: number, rc: HTMLElement, card: HTMLElement): void {
    const c = this.rows[i]!;
    const ri = RI(c.r);
    const L = this.L;
    const lb = $('.rc-lift', rc).getBoundingClientRect();
    // Every burst is born on the edge of the card or outside it, never on the face (the keep-out mask is the guarantee, this is the rule).
    const R = { x: lb.left, y: lb.top, w: lb.width, h: lb.height };
    const x = lb.left + lb.width / 2;
    const fx = this.fx;
    this.snd.sparkle(ri);
    this.buzz(VIBE_V7[c.r]);
    this.setTone(c.r, ri < 3 ? (ri === 0 ? 0.25 : 0.4) : null);
    this.say(announce(c.r, c.card.name, c.group || null, { isNew: c.isNew, copy: c.copy, first: this.info(i).first, demo: this.o.demo }));
    if (ri === 0) fx.burst(x, R.y + R.h + 8, { n: 6, colors: RCOL.C, speed: 160, size: 1.8, g: 80, life: 0.7, jx: R.w * 0.4, angle: Math.PI / 2, spread: 0.6 });
    if (ri === 1) {
      fx.burstRect(R, 14, { colors: RCOL.U, speed: 170, g: 300, size: 2.3, life: 0.9 });
      this.anim(card.querySelector('.v7-beams'), [{ transform: 'rotate(-30deg) scaleY(.6)', opacity: 0 }, { transform: 'rotate(-14deg) scaleY(1)', opacity: 0.9, offset: 0.4 }, { transform: 'rotate(-8deg) scaleY(1)', opacity: 0 }], { duration: 900, easing: EXPO_OUT });
    }
    if (ri === 2) { fx.glintsRing(R, 22, { colors: RCOL.R.concat(['#FF8DB8', '#FFF1A0']), pad: 26 }); this.sweepCard(card, SWEEP.R ?? 760); }
    if (ri === 3) {
      fx.burstRect(R, 36, { colors: RCOL.SR, speed: 380, size: 2.6, g: 200, life: 1.1 });
      this.anim($('.rc-ring', rc), [{ transform: 'scale(.55)', opacity: 0.9 }, { transform: 'scale(1.8)', opacity: 0 }], { duration: 760, easing: EXPO_OUT });
      this.anim($('.rc-aura', rc), [{ opacity: 0.9, transform: 'scale(.8)' }, { opacity: 0, transform: 'scale(1.3)' }], { duration: 900, easing: EXPO_OUT });
      this.sweepCard(card, SWEEP.SR ?? 820, 120);
    }
    if (ri === 4) {
      fx.slow = 1; this.flash(0.8, 420); this.shake(5, 260);
      fx.burstRect(R, 60, { colors: RCOL.UR, speed: 560, size: 3, g: 260, life: 1.3 });
      fx.glintsRing(R, 30, { colors: RCOL.UR, pad: 50, life: 1.4 });
      this.setRays('rays on', L.cy);
      this.anim(this.n.rays, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 0.85, transform: 'none' }], { duration: 700, easing: EXPO_OUT });
      this.anim($('.rc-aura', rc), [{ opacity: 0.9, transform: 'scale(1)' }, { opacity: 0.6, transform: 'scale(1.15)' }], { duration: 600, easing: EXPO_OUT });
      this.anim(this.n.cam, [{ transform: 'translate3d(0,10px,0) scale(1.05)' }, { transform: 'none' }], { duration: 1100, easing: INOUT });
      this.fade(this.n.dim, 0.32, 900);
      this.snd.fanfare(4);
    }
    if (ri === 5) {
      this.flash(1, 560); this.shake(7, 320);
      this.snd.boom(); this.snd.fanfare(5);
      fx.burstRect(R, 56, { colors: RCOL.L, speed: 600, size: 3, g: 200, life: 1.4 });
      this.later(() => this.cannons(), 140);
      this.takeoverIn(c, false);
    }
  }
  /** The confetti cannons of a Full Art: from the two bottom corners, nearly vertical, so the paper stays below and beside the card. */
  private cannons(): void {
    if (this.rm) return;
    const L = this.L;
    this.snd.cannon(); this.buzz(VIBE_V7.cannon);
    for (const sx of [14, L.vw - 14]) this.fx.burst(sx, L.vh - 10, { n: 44, colors: PAPER, speed: 980, angle: -Math.PI / 2 + (sx < L.vw / 2 ? 0.08 : -0.08), spread: 0.22, g: 620, size: 4, type: 'confetti', life: 2.4, drag: 1.2 });
  }
  private setTone(r: Rarity, o: number | null): void {
    this.n.app.style.setProperty('--tone', TONE[r]);
    this.n.tint.style.setProperty('--tc', TONE[r]);
    if (o !== null) this.fade(this.n.tint, o, this.rm ? RM_FADE : 300);
  }
  private say(text: string): void { this.n.live.textContent = text; }
  private info(i: number): LineInfo { return this.o.lineInfo?.(i) ?? { first: null, owned: [], exists: [] }; }

  /* Full Art: the screen takes the card's palette, prismatic rays turn, the name types in */
  private takeoverIn(c: EngineRow, reduced: boolean): void {
    const to = this.n.takeover;
    const nm = this.n.toName;
    to.classList.add('v7-on');
    const world = this.worldIn(c, to);
    to.style.setProperty('--ta', c.pal[0]); to.style.setProperty('--tb', c.pal[1]);
    nm.style.setProperty('--tn', String(Math.max(1, c.card.name.length)));
    nm.innerHTML = `<div class="v7-nm">${[...c.card.name].map((ch) => `<span>${ch === '<' ? '&lt;' : ch === '&' ? '&amp;' : ch}</span>`).join('')}</div><div class="v7-sub">${c.group ? `${c.group} · ` : ''}${LABEL.L}</div>`;
    nm.style.opacity = '1';
    this.n.label.style.opacity = '0';
    const sub = $('.sub', nm);
    if (reduced) {
      this.fade(to, 1, RM_FADE); this.fade(this.n.dim, 0, RM_FADE);
      $$('.nm span', nm).forEach((s) => { s.style.opacity = '1'; });
      this.fade(sub, 0.85, RM_FADE);
      this.dimChrome(0, RM_FADE);
      return;
    }
    if (world) this.worldMotion(to);
    this.fade(to, 1, 650, 0, EASE); this.fade(this.n.dim, 0, 500, 200);
    this.setRays('rays on prism', this.L.cy + takeoverScale(this.L).dy);
    this.anim(this.n.rays, [{ opacity: 0.25, transform: 'scale(.7)' }, { opacity: 0.85, transform: 'none' }], { duration: 900, easing: EXPO_OUT });
    this.dimChrome(0, 400);
    $$('.nm span', nm).forEach((s, k) => {
      this.anim(s, [{ opacity: 0, transform: 'translate3d(0,26px,0) scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 380 + k * 70, easing: spring(0.5) });
      this.later(() => this.snd.type(), 380 + k * 70);
    });
    const n = c.card.name.length;
    this.fade(sub, 0.85, 400, 380 + n * 70 + 120);
  }
  /** C2: the Spotlight world under the takeover, when the photo's world is ready; otherwise the palette takeover alone, as before. */
  private worldIn(c: EngineRow, to: HTMLElement): boolean {
    const url = c.card.img ? worldNow(c.card.img.src) : null;
    to.classList.toggle('v7-world-on', !!url);
    if (!url) return false;
    to.style.setProperty('--wimg', `url(${url})`);
    const [b1, b2] = $$('.w-beam', to);
    if (b1) b1.style.backgroundImage = `url(${beamSprite(BEAM_PINK)})`;
    if (b2) b2.style.backgroundImage = `url(${beamSprite(BEAM_BLUE)})`;
    return true;
  }
  /** The two beams swing, a few frames after the hit so the hit frame stays light. The world itself is the takeover's own background
   *  (painted once, no layer of its own, no drift): measured at CPU 4x, a layer of its own cost 4 to 6 fps on the Full Art moment. */
  private worldMotion(to: HTMLElement): void {
    this.later(() => $$('.w-beam', to).forEach((b, k) => this.anim(b, [{ transform: `rotate(${k ? 24 : -24}deg)` }, { transform: `rotate(${k ? 8 : -8}deg)` }, { transform: `rotate(${k ? 24 : -24}deg)` }], { duration: 4200 + k * 700, iterations: Infinity, easing: 'ease-in-out' })), 60);
  }
  /** The world's endless beams stop once the takeover has faded, so nothing animates behind the summary. */
  private worldOff(): void {
    const to = this.n.takeover;
    $$('.w-beam', to).forEach((x) => x.getAnimations().forEach((a) => a.cancel()));
    to.classList.remove('v7-world-on');
    to.style.removeProperty('--wimg');
  }
  private takeoverOut(): void {
    if (this.n.takeover.classList.contains('v7-world-on')) { const tok = this.G.token; this.later(() => { if (tok === this.G.token) this.worldOff(); }, 440); }
    this.fade(this.n.takeover, 0, 420); this.fade(this.n.toName, 0, 260); this.fade(this.n.rays, 0, 420);
    this.dimChrome(1, 400); this.n.label.style.opacity = '1';
  }

  private afterFlip(i: number, reduced: boolean): void {
    const G = this.G;
    const c = this.rows[i]!;
    const rc = this.rcOf(i);
    const ri = RI(c.r);
    const T = TL[c.r];
    const tok = G.token;
    if (!rc) return;
    const card = rc.querySelector('.v7-front .card') as HTMLElement;
    if (!reduced) $('.back', rc).style.visibility = 'hidden';
    // The rarity line, the ladder and the copy line come after the hit (showLine, scheduled in startCard); under reduced motion they show at once.
    if (reduced) this.showLine(i);
    if (ri === 4 && !reduced) this.sweepCard(card, SWEEP.UR ?? 900, 300, true);
    // Wished: the ribbon slides on the card and a toast says the card left the wishlist (the server already removed it).
    if (c.wished && !this.o.demo) {
      const rb = card.querySelector('.v7-ribbon') as HTMLElement | null;
      if (rb) { if (reduced) this.fade(rb, 1, RM_FADE); else this.anim(rb, [{ opacity: 0, transform: 'translate3d(-60%,0,0)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 120, easing: spring(0.5) }); }
      this.later(() => { if (tok === G.token) this.toast(wishedToast(c.card.name, c.r)); }, reduced ? 0 : 200);
    }
    // New is quieter than the rarity: a small tick chip below Holo (in the line), an ink stamp from Holo, always after the rarity line.
    if (c.isNew && !this.o.demo) {
      const delay = reduced ? 0 : Math.max(0, hitAt(c.r) + AFTER_HIT[c.r].mark - (T.charge + T.flip));
      if (ri < 2) { if (!reduced) this.core.at(delay, () => { if (tok === G.token && G.idx === i) this.snd.tick(); }); }
      else {
        const st = $('.stamp', rc);
        if (reduced) this.fade(st, 1, RM_FADE);
        else {
          this.anim(st, [{ opacity: 0, transform: 'rotate(-14deg) scale(1.5)', easing: 'cubic-bezier(.55,0,.9,.45)' }, { opacity: 1, transform: 'rotate(-10deg) scale(.96)', offset: 0.6, easing: spring(0.45) }, { opacity: 1, transform: 'rotate(-10deg) scale(1)' }], { duration: 340, delay });
          this.core.at(delay + 200, () => {
            if (tok !== G.token || G.idx !== i) return;
            this.snd.thump(); this.buzz(VIBE_V7.stamp);
          });
        }
      }
    }
    const settle = reduced ? RM_FADE : Math.max(0, shownAt(c.r) - T.charge - T.flip);
    this.core.at(settle, () => {
      if (tok !== G.token || G.idx !== i) return;
      G.shown = true; G.shownAt = this.core.t;
      this.setHint(this.n.label.children.length >= 3 ? '' : shownHint(c.r, i, this.rows.length, this.isTouch()));
      if (G.queued) { G.queued = false; this.later(() => { if (G.shown && G.idx === i && tok === G.token) this.advance(); }, T.dwell); }
    });
  }
  /** The words under the card, after the hit: the rarity line (Holo and up: the edition chip, "1 in N cards", the idol ladder, the "first" line), or the edition and New (Standard, Stage); then the copy line and the guarantees. */
  private showLine(i: number): void {
    const G = this.G;
    if (G.idx !== i) return;
    const c = this.rows[i]!;
    const ri = RI(c.r);
    const reduced = this.rm;
    const tags = cardTags(c, this.o.demo);
    const gem = `<svg class="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-${c.r}"/></svg>`;
    const rest = tags.filter((_t, k) => k > 0 || ri < 2);
    const span = (t: { kind: string; text: string }): string => `<span class="v7-tag v7-${t.kind}">${t.kind.startsWith('t-') ? gem : ''}${t.text}</span>`;
    const safe = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    let html = '';
    if (ri >= 2) {
      const line = rarityLine(c.r, c.r === 'L' ? this.o.odds : null) ?? '';
      const info = this.info(i);
      html += `<div class="v7-el v7-el-${c.r}" aria-label="${safe(line)}"><span class="v7-tag v7-t-${c.r} v7-ed">${gem}${LABEL[c.r]}</span><span class="v7-odds1">${line.slice(LABEL[c.r].length + 2)}</span></div>`;
      if (!this.o.demo && info.exists.length) {
        const lad = this.o.ladderHTML?.(info.owned, info.exists, c.r) ?? '';
        html += `<div class="v7-el-lad" aria-label="${safe(ladderLine(c.card.name, info.owned.length, info.exists.length))}">${lad}<span><b>${safe(c.card.name)}</b> · ${info.owned.length} of ${info.exists.length} edition${info.exists.length === 1 ? '' : 's'}</span></div>`;
      }
      if (info.first && !this.o.demo) html += `<div class="v7-el-first">${safe(info.first)}</div>`;
      html += `<div class="v7-el-rest">${rest.map(span).join('')}</div>`;
    } else html = rest.map(span).join('');
    const L = this.L;
    const lab = this.n.label;
    lab.classList.toggle('v7-plate', ri >= 4);
    lab.style.top = ri === 5 ? `${Math.round(L.cy + takeoverScale(L).dy + (L.cardH * takeoverScale(L).s) / 2 + 12)}px` : '';
    lab.innerHTML = html;
    lab.style.opacity = '1';
    $$('.el, .el-lad, .el-first, .el-rest, .tag', lab).forEach((t, k) => (reduced ? this.fade(t, 1, RM_FADE) : this.anim(t, [{ opacity: 0, transform: 'translate3d(0,8px,0)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: k * (ri >= 4 ? 220 : 90), easing: EXPO_OUT })));
  }

  /* ------------------------------------------------------------------ swipe the top card away (or tap) */
  private bindPile(pile: HTMLElement): void {
    const G = this.G;
    let d: { id: number; x0: number; y0: number; t0: number; drag: boolean; lx: number; ly: number; lt: number; vx: number; vy: number } | null = null;
    pile.addEventListener('pointerdown', (e) => {
      if (G.phase !== 'reveal') return;
      d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), drag: false, lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0 };
      try { pile.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    pile.addEventListener('pointermove', (e) => {
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      const t = performance.now();
      if (!d.drag && Math.hypot(dx, dy) > SWIPE.start) {
        if (this.core.busy || !G.shown) this.jump();
        if (!G.shown) { d = null; return; }
        d.drag = true; G.dragCard = this.rcOf(G.idx);
        this.core.stopAnims(G.dragCard);
      }
      if (d.drag) {
        const dt = Math.max(1, t - d.lt);
        d.vx = lerp(d.vx, (e.clientX - d.lx) / dt, 0.4); d.vy = lerp(d.vy, (e.clientY - d.ly) / dt, 0.4); d.lx = e.clientX; d.ly = e.clientY; d.lt = t;
        const rc = G.dragCard;
        if (rc && !this.rm) rc.style.transform = `translate3d(${dx}px,${dy * SWIPE.follow.y}px,0) rotate(${clamp(dx * SWIPE.follow.rot, -SWIPE.follow.rotMax, SWIPE.follow.rotMax)}deg)`;
        if (G.topCard && !this.rm) setLight(G.topCard, clamp(dx / 200, -1, 1), clamp(-dy / 300, -1, 1), 1);
      }
    });
    const up = (e: PointerEvent): void => {
      if (!d || d.id !== e.pointerId) return;
      const dd = d;
      d = null;
      const dx = e.clientX - dd.x0;
      const dy = e.clientY - dd.y0;
      if (dd.drag) {
        const dist = Math.hypot(dx, dy);
        const v = Math.hypot(dd.vx, dd.vy);
        if (isFling(dist, v, this.L.cardW)) this.advance(dd.vx * 1000, dd.vy * 1000, dx, dy);
        else if (G.dragCard) { this.anim(G.dragCard, [{ transform: G.dragCard.style.transform }, { transform: 'none' }], { duration: SWIPE.backMs, easing: spring(0.45) }); G.dragCard = null; }
        return;
      }
      this.tapPile();
    };
    pile.addEventListener('pointerup', up); pile.addEventListener('pointercancel', up);
    pile.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); this.tapPile(); } });
  }
  private tapPile(): void {
    const G = this.G;
    if (G.phase !== 'reveal') return;
    const c = this.rows[G.idx]!;
    if (this.core.busy || !G.shown) {
      // A tap is never lost: the moment ends at once. Below Era the tap also moves on (after the dwell); from Era up the card stays.
      this.jump();
      if (tapAlsoAdvances(c.r)) { if (G.shown) this.later(() => { if (G.shown && G.phase === 'reveal') this.advance(); }, TL[c.r].dwell); else G.queued = true; }
      return;
    }
    const wait = Math.max(0, G.shownAt + TL[c.r].dwell - this.core.t);
    if (wait > 0) { const i = G.idx; this.later(() => { if (G.shown && G.idx === i) this.advance(); }, wait); return; }
    this.advance();
  }
  jump(): void {
    this.core.jump();
    this.fx.slow = 1;
  }
  private advance(vx = 0, vy = 0, _dx = 0, _dy = 0): void {
    const G = this.G;
    if (G.phase !== 'reveal' || !G.shown) return;
    const i = G.idx;
    const c = this.rows[i]!;
    const rc = this.rcOf(i)!;
    const tok = G.token;
    const ri = RI(c.r);
    const doAfter = (): void => {
      G.topCard?.classList.remove('kb-live', 'kb-lit', 'kb-blend');
      G.shown = false; G.phase = 'leaving'; G.dragCard = null; G.topCard = null;
      this.core.cancel();
      this.n.label.innerHTML = '';
      if (ri >= 5) this.takeoverOut();
      this.fade(this.n.tint, 0, 360); this.fade(this.n.dim, 0, 360); if (ri === 4) this.fade(this.n.rays, 0, 420);
      if (ri === 4) this.dimChrome(1, 300);
      if (!vx && !vy) { vx = 1700; vy = -260; }
      // Standard to Era copies that the server turned into shards break; a Gold or Full Art copy NEVER breaks (it leaves whole and its shards arrive); a duplicate that stays in the binder just leaves.
      const fate = this.o.demo ? 'new' : copyFate(c);
      const conv = fate === 'shatter';
      if (conv) this.shatter(rc, c, vx, vy); else this.fling(rc, vx, vy);
      if (fate === 'convert') this.later(() => { if (tok === G.token) { this.bumpPill(); this.addShards(rowValue(c), this.rm, true); } }, this.rm ? 0 : 420);
      this.later(() => { if (tok === G.token) this.landInTray(i); }, conv ? 120 : 240);
      for (let j = i + 1; j < this.rows.length; j++) {
        const r2 = this.rcOf(j);
        if (!r2) continue;
        if (this.rm) { r2.style.transform = stackPose(j - i - 1); continue; }
        this.anim(r2, [{ transform: stackPose(j - i) }, { transform: stackPose(j - i - 1) }], { duration: 480, delay: 40 + (j - i - 1) * 35, easing: spring(0.5) });
      }
      const next = i + 1;
      this.core.at(this.rm ? NEXT_AFTER.reduced : conv ? NEXT_AFTER.shatter : NEXT_AFTER.fling, () => {
        if (tok !== G.token) return;
        if (next < this.rows.length) this.startCard(next); else this.toSummary();
      });
    };
    // A set this card completed shows its panorama over the opening first, then the card leaves.
    if (this.o.pano && !this.o.demo && this.o.pano(i, () => { if (tok === G.token) doAfter(); })) { G.phase = 'pano'; return; }
    doAfter();
  }
  private fling(rc: HTMLElement, vx: number, vy: number): void {
    if (this.rm) { this.fade(rc, 0, RM_FADE); this.later(() => rc.remove(), 220); return; }
    const sp = Math.max(SWIPE.flingMin, Math.hypot(vx, vy));
    const a = Math.atan2(vy, vx);
    const cur = rc.style.transform && rc.style.transform !== 'none' ? rc.style.transform : 'translate3d(0,0,0)';
    const ex = Math.cos(a) * sp * SWIPE.flingTravel;
    const ey = Math.sin(a) * sp * SWIPE.flingTravel;
    const m = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(cur);
    const bx = m ? +m[1]! : 0;
    const by = m ? +m[2]! : 0;
    this.anim(rc, [{ transform: cur, opacity: 1 }, { transform: `translate3d(${bx + ex}px,${by + ey}px,0) rotate(${clamp(vx * 0.014, -40, 40)}deg)`, opacity: 1, offset: 0.85 }, { transform: `translate3d(${bx + ex * 1.15}px,${by + ey * 1.15}px,0) rotate(${clamp(vx * 0.016, -46, 46)}deg)`, opacity: 0 }], { duration: SWIPE.flingMs, easing: 'cubic-bezier(.25,.6,.5,1)' });
    this.snd.whoosh(clamp(sp / 2400, 0.4, 1.5)); this.buzz(VIBE_V7.fling);
    this.later(() => rc.remove(), 440);
  }

  /* a copy turned to shards: the card cracks along its shard lines, breaks, and the shards fly into the counter, which counts up */
  private shatter(rc: HTMLElement, c: EngineRow, vx: number, vy: number): void {
    const front = $('.front', rc);
    const card = front.querySelector('.card') as HTMLElement;
    const r = card.getBoundingClientRect();
    const target = this.n.pill.getBoundingClientRect();
    const tx = target.left + 18;
    const ty = target.top + target.height / 2;
    const value = rowValue(c);
    if (this.rm) { this.fade(rc, 0, RM_FADE); this.later(() => rc.remove(), 220); this.addShards(value, true, c.converted); return; }
    const tris = triangles(rnd);
    const svgHost = el('div', '');
    svgHost.innerHTML = `<svg class="v7-crack" viewBox="0 0 100 100" preserveAspectRatio="none">${tris.map((t) => `<path d="M${t[0]![0]} ${t[0]![1]}L${t[1]![0]} ${t[1]![1]}L${t[2]![0]} ${t[2]![1]}Z"/>`).join('')}</svg>`;
    const svg = svgHost.firstElementChild as SVGElement;
    front.appendChild(svg);
    this.anim(svg, [{ opacity: 0 }, { opacity: 1 }], { duration: 90, easing: 'ease-out' });
    const wf = el('i', 'crack-flash');
    front.appendChild(wf);
    this.anim(wf, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 110, delay: 20, easing: 'ease-in' });
    this.anim($('.rc-lift', rc), [{ transform: 'scale(1.03)' }, { transform: 'scale(.985)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    this.snd.crack(); this.buzz(VIBE_V7.crack);
    const box = this.n.shardsBox;
    const ccx = r.left + r.width / 2;
    const ccy = r.top + r.height / 2;
    const pal: readonly [string, string] = c.r === 'UR' ? ['#FFE7A0', '#9A7016'] : [c.pal[0], c.pal[1]];
    const tok = this.G.token;
    this.later(() => {
      rc.style.visibility = 'hidden';
      this.later(() => rc.remove(), 50);
      const n = tris.length;
      tris.forEach((t, k) => {
        const s = el('i', 'shard');
        const cx0 = (t[0]![0] + t[1]![0] + t[2]![0]) / 3;
        const cy0 = (t[0]![1] + t[1]![1] + t[2]![1]) / 3;
        const px = (cx0 / 100) * r.width;
        const py = (cy0 / 100) * r.height;
        Object.assign(s.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, clipPath: `polygon(${t.map((p) => `${p[0]}% ${p[1]}%`).join(',')})`, transformOrigin: `${px}px ${py}px` });
        s.style.setProperty('--a', pal[0]); s.style.setProperty('--b', pal[1]);
        s.innerHTML = '<b class="v7-sh-w"></b>';
        box.appendChild(s);
        const ddx = r.left + px - ccx;
        const ddy = r.top + py - ccy;
        const dl = Math.hypot(ddx, ddy) || 1;
        const bx = (ddx / dl) * rnd(36, 90) + vx * 0.03;
        const by = (ddy / dl) * rnd(30, 80) + vy * 0.03;
        const fx2 = tx - (r.left + px);
        const fy2 = ty - (r.top + py);
        const r1 = rnd(-50, 50);
        const r2 = r1 + rnd(-200, 200);
        const delay = k * SHARDS_V7.stagger;
        const dur = rnd(SHARDS_V7.durMin, SHARDS_V7.durMax);
        this.anim(s.firstChild as Element, [{ opacity: 0.9 }, { opacity: 0 }], { duration: 300, delay, easing: 'ease-out' });
        this.anim(s, [{ transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 1, easing: 'cubic-bezier(.1,.8,.3,1)' }, { transform: `translate3d(${bx * 1.3}px,${by * 1.3}px,0) rotate(${r1}deg) scale(.45)`, opacity: 1, offset: 0.3, easing: 'cubic-bezier(.6,0,.85,.4)' }, { transform: `translate3d(${fx2}px,${fy2}px,0) rotate(${r2}deg) scale(.06)`, opacity: 0.9 }], { duration: dur, delay });
        this.later(() => { s.remove(); if (tok !== this.G.token) return; this.snd.glass(); this.bumpPill(); if (k === n - 1) this.addShards(value, false, c.converted); else this.stepShards(value / n); }, delay + dur);
      });
      this.fx.burst(ccx, ccy, { n: 14, colors: ['#FFFFFF', pal[0]], speed: 340, size: 2, g: 260, life: 0.6, type: 'glint' });
    }, SHARDS_V7.hideAt);
  }
  private setShardN(v: number): void { this.n.shardN.textContent = String(Math.round(v)); }
  private bumpPill(): void { if (this.rm) return; this.anim(this.n.pill, [{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 300, easing: spring(0.4) }); }
  private stepShards(v: number): void { const G = this.G; G.shardShown = Math.min(G.shards + 999, G.shardShown + v); this.setShardN(Math.floor(G.shardShown)); this.snd.tick(); }
  private addShards(v: number, reduced: boolean, converted: boolean): void {
    const G = this.G;
    G.shards += v; G.shardShown = G.shards;
    this.setShardN(G.shards);
    const p = this.n.pill.getBoundingClientRect();
    const g = el('span', 'toast', arrivalToast(v, converted));
    Object.assign(g.style, { left: `${p.left + p.width / 2}px`, top: `${p.bottom + 8}px`, fontSize: '12px', padding: '5px 10px' });
    this.n.app.appendChild(g);
    this.anim(g, [{ opacity: 0, transform: 'translate(-50%,-6px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.15 }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,4px)' }], { duration: reduced ? 1200 : 1500, easing: 'ease' });
    this.later(() => g.remove(), 1600);
  }
  toast(text: string): void {
    const n = this.n.toast;
    n.textContent = text;
    if (this.rm) { this.fade(n, 1, RM_FADE); this.later(() => this.fade(n, 0, RM_FADE), 2200); return; }
    this.anim(n, [{ opacity: 0, transform: 'translate(-50%,-8px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.85 }, { opacity: 0, transform: 'translate(-50%,0)' }], { duration: 2200 });
  }
  private landInTray(i: number): void {
    const slot = this.n.tray.children[i] as HTMLElement | undefined;
    if (!slot) return;
    const c = this.rows[i]!;
    const chip = c.isNew ? 'NEW' : c.converted ? `+${c.shards}` : c.copy > 1 ? `x${c.copy}` : 'x2';
    slot.innerHTML = `${cardHTML(c.card)}<span class="v7-mini-x ${c.isNew ? 'v7-new' : ''}">${chip}</span>`;
    slot.style.borderColor = 'transparent';
    if (this.rm) { this.fade(slot, 1, RM_FADE); return; }
    this.anim(slot, [{ transform: 'translate3d(0,-18px,0) scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: spring(0.45) });
    if (RI(c.r) >= 2) { const r = slot.getBoundingClientRect(); this.fx.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 6 + RI(c.r) * 2, colors: RCOL[c.r], speed: 140, size: 1.8, g: 0, life: 0.6, type: 'glint' }); }
  }

  /* ------------------------------------------------------------------ the summary: the cards fly into a row, the best is held up */
  /** The rects the cards of the summary fly from: the tray slot of a card already landed, else the pile (or the zone). Reads only. */
  private readSummarySources(): { pileRect: DOMRect | null; zoneRect: DOMRect | null; srcRects: (DOMRect | null)[] } {
    const R = this.R;
    const pileRect = R.pile ? (R.pile as HTMLElement).getBoundingClientRect() : null;
    const zoneRect = R.zone ? (R.zone as HTMLElement).getBoundingClientRect() : null;
    const srcRects = this.rows.map((_, i) => { const s = this.n.tray.children[i] as HTMLElement | undefined; return s?.firstElementChild ? s.getBoundingClientRect() : pileRect ?? zoneRect; });
    return { pileRect, zoneRect, srcRects };
  }
  private sumStart = 0;
  private sumRaf = 0;
  /** The steps of the summary, one per frame (the cards were mounted in one go: 76 ms of style and layout in a single frame at CPU 4x). Reduced motion: all at once. */
  private runSumSteps(steps: (() => void)[], sync: boolean, tok: number): void {
    if (sync) { steps.forEach((st) => st()); return; }
    let i = 0;
    const tick = (): void => {
      this.sumRaf = 0;
      if (this.dead || tok !== this.G.token || this.G.phase !== 'summary') return;
      steps[i++]!();
      if (i < steps.length) this.sumRaf = requestAnimationFrame(tick);
    };
    this.sumRaf = requestAnimationFrame(tick);
  }
  private summaryNodes: { b: HTMLElement; c: EngineRow; k: number; best: boolean; end: string }[] = [];
  private toSummary(): void {
    const G = this.G;
    const L = this.L;
    const tok = G.token;
    const red = this.rm;
    G.phase = 'summary'; G.shown = false;
    this.core.cancel();
    if (G.holding) this.stopHold();
    this.snd.tearStop();
    // Every rect the summary needs is read here, before the first style write below: one layout, never a forced one per write.
    const R = this.R;
    const { srcRects } = this.readSummarySources();
    this.n.label.innerHTML = ''; this.setHint('');
    this.takeoverOut(); this.fade(this.n.tint, 0, 300); this.fade(this.n.dim, 0, 300); this.fade(this.n.rays, 0, 300);
    this.n.ffBtn.hidden = true; this.n.allBtn.hidden = true;
    this.fx.slow = 1;
    // what is still in the pile (Reveal all): its copies count now
    let rest = 0;
    this.rows.forEach((c, i) => { const inTray = !!(this.n.tray.children[i] as HTMLElement | undefined)?.firstElementChild; if (!inTray && !c.isNew && !this.o.demo) rest += rowValue(c); });
    if (rest) { this.bumpPill(); this.addShards(rest, red, this.rows.some((c) => !c.isNew && c.converted)); }
    if (R.pile) { const p = R.pile as HTMLElement; this.fade(p, 0, red ? RM_FADE : 160); this.later(() => p.remove(), 220); R.pile = null; }
    if (R.zone) { const z = R.zone as HTMLElement; this.fade(z, 0, RM_FADE); this.later(() => z.remove(), 220); R.zone = null; G.packLive = false; }
    this.fade(this.n.tray, 0, red ? RM_FADE : 260, red ? 0 : 200);
    const rars = this.rows.map((r) => r.r);
    const { order, bestPos } = summaryOrder(rars);
    const geo = summaryGeom(L, this.rows.length, bestPos, this.o.reserve ?? 0, this.o.more);
    const sum = el('div', 'sum');
    const cone = el('i', 'sum-cone');
    const pool = el('i', 'sum-pool');
    sum.append(cone, pool);
    this.n.scene.appendChild(sum);
    R.sum = sum;
    const announce = (): void => this.o.onSummary({ text: summaryText(this.rows, { multi: false, demo: this.o.demo }), vars: { titleY: geo.titleY, totY: geo.totY, actY: geo.actY, ladder: geo.ladder, progress: geo.progress }, multi: false, best: this.rows[bestIndex(rars) >= 0 ? bestIndex(rars) : 0]!, bestPos });
    this.summaryNodes = [];
    this.sumStart = performance.now();
    // One card per frame (see sumSteps): the cards keep the delay they had, less the frames already spent.
    const mountCard = (k: number): void => {
      const lag = red ? 0 : performance.now() - this.sumStart;
      const ci = order[k]!;
      const c = this.rows[ci]!;
      const p = geo.pos[k]!;
      const b = el('button', 'sc');
      (b as HTMLButtonElement).type = 'button';
      b.setAttribute('aria-label', `${c.card.name}${c.group ? `, ${c.group}` : ''}, ${LABEL[c.r]}${this.o.demo ? '' : c.isNew ? ', new' : ', duplicate'}`);
      b.style.width = `${geo.w}px`; b.style.zIndex = String(p.z);
      if (k === bestPos) b.classList.add('v7-sc-best');
      b.style.setProperty('--sg', GLOW[c.r]);
      const chip = chipText(c);
      b.innerHTML = `<i class="v7-sc-glow"></i>${cardHTML(c.card)}${this.o.demo ? '' : `<span class="v7-chip v7-${chip.cls}">${chip.text.replace(/^(x\d+) (.+)$/, '<span><span class="v7-chip-n">$1 </span>$2</span>')}</span>`}`;
      b.addEventListener('click', () => { if (this.G.phase === 'summary' && !this.o.demo) this.o.onCard(c); });
      sum.appendChild(b);
      const end = `translate3d(${p.x - geo.w / 2}px,${p.y - geo.h / 2}px,0) rotate(${p.rot}deg) scale(${p.s})`;
      this.summaryNodes.push({ b, c, k, best: k === bestPos, end });
      const sr = srcRects[ci];
      if (red || !sr) { b.style.transform = end; b.style.opacity = '0'; this.fade(b, 1, RM_FADE); }
      else {
        const sx = sr.left;
        const sy = sr.top;
        const ss = sr.width / geo.w;
        const mid = `translate3d(${lerp(sx, p.x - geo.w / 2, 0.5)}px,${Math.min(sy, p.y - geo.h / 2) - 40}px,0) rotate(${(k - 2) * -8}deg) scale(${lerp(ss, 1, 0.6)})`;
        const landing = k === bestPos ? this.heldDown(end, geo) : end;
        b.style.transformOrigin = '50% 50%';
        this.anim(b, [{ transform: `translate3d(${sx - (geo.w - sr.width) / 2}px,${sy - (geo.h - sr.height) / 2}px,0) scale(${ss})`, easing: 'cubic-bezier(.3,.2,.4,1)' }, { transform: mid, offset: 0.45, easing: spring(0.55) }, { transform: landing }], { duration: 760, delay: Math.max(0, 140 + k * 70 - lag) });
        this.later(() => this.snd.whoosh(0.35), Math.max(0, 140 + k * 70 - lag));
      }
      const chipN = b.querySelector('.v7-chip') as HTMLElement | null;
      if (chipN) { if (red) this.fade(chipN, 1, RM_FADE); else this.anim(chipN, [{ opacity: 0, transform: 'translateX(-50%) scale(.6)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 380, delay: Math.max(0, 900 + k * 60 - lag), easing: spring(0.45) }); }
      if (red && k === bestPos) this.fade($('.sc-glow', b), 1, RM_FADE);
    };
    this.runSumSteps(summaryMountPlan(order.length, red).map((st) => (st === 'announce' ? announce : () => mountCard(st))), red, tok);
    const t0 = red ? 0 : 140 + order.length * 70 + 700;
    G.sumT0 = t0;
    const bestC = this.rows[order[bestPos]!];
    if (bestC) {
      const p = geo.pos[bestPos]!;
      cone.style.left = `${p.x}px`; cone.style.top = `${Math.max(0, p.y - geo.h * 1.6)}px`; cone.style.height = `${geo.h * 2.4}px`;
      pool.style.left = `${p.x}px`; pool.style.top = `${p.y + (geo.h * p.s) / 2 + geo.lift - 22}px`;
      this.n.app.style.setProperty('--tone', TONE[bestC.r]);
      if (red) { this.fade(cone, 1, RM_FADE); this.fade(pool, 1, RM_FADE); }
      else {
        this.core.at(t0, () => {
          if (tok !== G.token) return;
          const bs = this.summaryNodes.find((s) => s.best);
          if (!bs) return;
          this.anim(bs.b, [{ transform: this.heldDown(bs.end, geo) }, { transform: bs.end }], { duration: 620, easing: spring(0.5) });
          this.anim(cone, [{ opacity: 0, transform: 'scaleY(.6)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: EXPO_OUT });
          this.fade(pool, 1, 600);
          this.anim($('.sc-glow', bs.b), [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: EXPO_OUT });
          this.sweepCard(bs.b.querySelector('.card'), 900, 120);
          const ri = RI(bs.c.r);
          this.snd.sparkle(ri);
          const br = bs.b.getBoundingClientRect();
          this.fx.burst(br.left + br.width / 2, br.top + br.height / 2, { n: 10 + ri * 8, colors: RCOL[bs.c.r], speed: 200 + ri * 50, type: 'glint', size: 2.4, g: 20, life: 1.2, jx: br.width * 0.4, jy: br.height * 0.4 });
          if (ri >= 4) { this.setRays(ri === 5 ? 'rays on prism' : 'rays on', p.y); this.anim(this.n.rays, [{ opacity: 0 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0.18 }], { duration: 1800, easing: EASE }); this.buzz(VIBE_V7.SR); }
          G.heldCard = bs.b.querySelector('.card'); G.heldCard?.classList.add('v7-live');
        });
      }
    }
    this.later(() => { if (tok === G.token) (this.n.app.querySelector('.v7-btn-primary') as HTMLElement | null)?.focus({ preventScroll: true }); }, red ? 260 : t0 + 240);
  }
  private heldDown(end: string, geo: SummaryGeom): string {
    return end.replace(/scale\([^)]+\)/, 'scale(1)').replace(/translate3d\(([-\d.]+)px,([-\d.]+)px/, (_m, a: string, b: string) => `translate3d(${a}px,${+b + geo.lift}px`);
  }
  /** React mounted the words of the summary: they come in. */
  sumTextIn(): void {
    const red = this.rm;
    const t0 = this.G.sumT0;
    // the words mount a few frames after the click: they keep the time they had
    const lag = red ? 0 : Math.max(0, performance.now() - this.sumStart);
    ([['.sum-title', 0], ['.sum-tot', 1], ['.sum-act', 2], ['.sum-extra', 3]] as const).forEach(([s, k]) => {
      const n = this.n.app.querySelector(`.v7-sum-text ${pfx2(s)}`) as HTMLElement | null;
      if (!n) return;
      if (red) this.fade(n, 1, RM_FADE);
      else this.anim(n, [{ opacity: 0, transform: 'translate3d(0,14px,0)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: Math.max(0, (k === 0 ? 200 : t0 - 200 + k * 90) - lag), easing: EXPO_OUT });
    });
  }

  /* ------------------------------------------------------------------ leaving: the cards fly into the binder, then the opening hands over */
  leave(then: Then): void {
    const G = this.G;
    if (G.phase === 'leaving-sum') return;
    const tok = G.token;
    G.phase = 'leaving-sum';
    const red = this.rm;
    const target = (this.n.binder ?? this.n.pill).getBoundingClientRect();
    const tx = target.left + target.width / 2;
    const ty = target.top + target.height / 2;
    const items = this.o.multi ? ((this.R.mcs ?? []) as { b: HTMLElement }[]).map((m) => m.b) : this.summaryNodes.map((s) => s.b);
    ['.sum-extra', '.sum-act', '.sum-tot', '.sum-title'].forEach((s) => { const n = this.n.app.querySelector(`.v7-sum-text ${pfx2(s)}`) as HTMLElement | null; if (n) this.fade(n, 0, RM_FADE); });
    this.n.app.querySelectorAll('.v7-sum-cone,.v7-sum-pool').forEach((n) => this.fade(n, 0, RM_FADE));
    this.fade(this.n.rays, 0, RM_FADE);
    const per = this.o.multi ? 14 : 70;
    if (red) items.forEach((b) => this.fade(b, 0, RM_FADE));
    else items.forEach((b, k) => {
      const r = b.getBoundingClientRect();
      const cur = getComputedStyle(b).transform;
      const dx = tx - (r.left + r.width / 2);
      const dy = ty - (r.top + r.height / 2);
      this.anim(b, [{ transform: cur === 'none' ? 'translate3d(0,0,0)' : cur, opacity: 1 }, { transform: `translate3d(${dx}px,${dy}px,0) scale(.1) rotate(${(k % 5) * 24 - 48}deg)`, opacity: 0.2 }], { duration: 620, delay: k * per, easing: 'cubic-bezier(.5,0,.75,0)' });
    });
    const total = red ? RM_FADE + 20 : 620 + items.length * per;
    this.later(() => { if (tok === G.token) { if (this.n.binder) this.anim(this.n.binder, [{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 380, easing: spring(0.4) }); this.snd.sparkle(1); this.buzz(VIBE_V7.land); } }, total - 40);
    this.later(() => { if (tok === G.token && !this.dead) this.o.onLeave(then); }, total + 60);
  }
  revealAll(): void {
    const G = this.G;
    if (G.phase === 'summary' || G.phase === 'leaving-sum' || G.phase === 'idle' || G.phase === 'pano') return;
    if (this.o.multi) {
      if (G.phase === 'multi') { this.R.torn = (this.R.torn as number[]).map(() => 1); (this.R.mpks as HTMLElement[]).forEach((p) => { $('.mp-flap', p).style.opacity = '0'; }); this.dealGrid(); }
      this.jump();
      return;
    }
    for (const s of Array.from(this.core.sims)) s.end();
    this.toSummary();
  }

  /* ------------------------------------------------------------------ Open 5: five packs torn with one swipe, 25 cards dealt and turned */
  private setupMulti(drop: boolean): void {
    const G = this.G;
    const R = this.R;
    const L = this.L;
    G.phase = 'multi';
    this.n.tray.innerHTML = '';
    const npk = Math.max(2, Math.min(5, this.o.packCount ?? 5));
    const { mpW, spread } = miniPacks(L, npk);
    const wrap = el('div', `mpacks${G.warn ? ' warn' : ''}`);
    wrap.style.setProperty('--mpW', `${mpW}px`); wrap.style.setProperty('--lc', LC[G.warn ?? 'none']); wrap.style.setProperty('--tearY', `${TEAR_V7.lineY}%`);
    wrap.style.setProperty('--mpH', `${miniPackBox(mpW).h}px`);
    const mph: (Pack3DHandle | null)[] = Array.from({ length: npk }, () => null);
    this.mroots = [];
    R.mph = mph;
    for (let k = 0; k < npk; k++) {
      const o = k - (npk - 1) / 2;
      const p = el('div', 'mpk');
      p.dataset.k = String(k);
      p.style.transform = `translate3d(${o * spread}px,${o * o * 6}px,0) rotate(${o * 6}deg)`;
      p.dataset.base = p.style.transform;
      p.innerHTML = miniPackShell();
      wrap.appendChild(p);
      // the printed pack of the single opening, small: the same component, moved only through its handle
      const root = createRoot(p.querySelector<HTMLElement>('.v7-mp-host')!);
      this.mroots.push(root);
      root.render(createElement(Pack3D, { ...miniPackProps({ k, w: mpW, golden: !!this.o.golden, inks: this.o.inks }), ref: (h: Pack3DHandle | null) => { mph[k] = h; if (h) { h.setLightColor(LC[G.warn ?? 'none']); h.pose(0, 0, 0, 1, true); h.light(o * 0.3, 0); } } }));
    }
    if (G.warn) { const hl = el('i', 'halo'); Object.assign(hl.style, { position: 'absolute', left: `${-mpW * 3}px`, top: `${-mpW * 1.4}px`, width: `${mpW * 6}px`, height: `${mpW * 2.8}px` }); hl.style.setProperty('--lc', LC[G.warn]); wrap.prepend(hl); }
    this.n.scene.appendChild(wrap);
    R.mwrap = wrap; R.mpks = $$('.mpk', wrap); R.torn = Array.from({ length: npk }, () => 0);
    // the slots stand still once they have come in: their boxes are read once, so a swipe never forces a layout of five printed packs per move
    R.mrect = null;
    this.later(() => { if (R.mpks && !R.torn[0]) R.mrect = (R.mpks as HTMLElement[]).map((q) => q.getBoundingClientRect()); }, this.rm ? 0 : 900);
    this.setHint(this.o.golden ? '' : `<b>${this.isTouch() ? 'Swipe' : 'Drag'} across the ${npk} packs</b> · or tap`);
    if (G.warn) this.buzz(VIBE_V7.warn);
    if (this.rm) this.fade(wrap, 1, RM_FADE);
    else (R.mpks as HTMLElement[]).forEach((p, k) => this.anim(p, [{ transform: `translate3d(0,${drop ? -L.vh : 60}px,0) scale(.8)`, opacity: drop ? 1 : 0 }, { transform: p.dataset.base!, opacity: 1 }], { duration: 700, delay: k * 60, easing: spring(0.55) }));
    let d: { id: number; x0: number; lx: number; moved: boolean } | null = null;
    const hit = (x: number): void => {
      (R.mpks as HTMLElement[]).forEach((_p, k) => {
        if (R.torn[k]) return;
        const r = this.miniRect(k);
        const mx = r.left + r.width / 2;
        if (d && (d.lx - mx) * (x - mx) <= 0 && d.lx !== x) this.tearMini(k, x > d.lx ? 1 : -1);
      });
    };
    const host = wrap.parentElement!.parentElement!;
    const down = (e: PointerEvent): void => { if (G.phase !== 'multi') { if (G.phase === 'mdeal') this.jump(); return; } d = { id: e.pointerId, x0: e.clientX, lx: e.clientX, moved: false }; };
    const move = (e: PointerEvent): void => { if (!d || d.id !== e.pointerId || G.phase !== 'multi') return; if (Math.abs(e.clientX - d.x0) > 8) d.moved = true; if (d.moved) { hit(e.clientX); d.lx = e.clientX; } };
    const up = (e: PointerEvent): void => {
      if (!d || d.id !== e.pointerId) return;
      const dd = d;
      d = null;
      if (G.phase !== 'multi') return;
      if (!dd.moved || (R.torn as number[]).some((t) => !t)) this.tearAllAuto();
    };
    host.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
    this.offs.push(() => { host.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); });
  }
  /** The box of slot k: the one read after the entrance, else a live read. */
  private miniRect(k: number): DOMRect {
    const c = this.R.mrect as DOMRect[] | null;
    return c?.[k] ?? (this.R.mpks as HTMLElement[])[k]!.getBoundingClientRect();
  }
  private tearAllAuto(): void {
    const tok = this.G.token;
    let n = 0;
    (this.R.torn as number[]).forEach((t, k) => { if (!t) { const j = n++; this.later(() => { if (tok === this.G.token && !this.R.torn[k]) this.tearMini(k, 1); }, j * MULTI_V7.tearStagger); } });
  }
  private tearMini(k: number, dir: 1 | -1): void {
    const R = this.R;
    const G = this.G;
    if (R.torn[k]) return;
    const h = (R.mph as (Pack3DHandle | null)[])[k];
    // the printed pack mounts a moment after the slot: a tear that comes first waits for it (nothing is lost)
    if (!h) { this.later(() => { if (!this.dead && !R.torn[k]) this.tearMini(k, dir); }, 60); return; }
    R.torn[k] = 1;
    this.o.onTear?.();
    const tok = G.token;
    this.snd.rip(0.8 + k * 0.08); this.buzz(VIBE_V7.tearTick);
    // one slide tears the whole film (setTear 1), then the flap flies on the same handle as the pack alone
    h.setTear(1, dir);
    if (this.rm) h.flap(0.75, dir, 0.7);
    else {
      let age = 0;
      const fly = { step: (dt: number): void => { age += dt; h.flap(age, dir, 0.7); if (age > 0.75) fly.end(); }, end: (): void => { this.core.sims.delete(fly); h.flap(0.75, dir, 0.7); } };
      this.core.sims.add(fly);
      this.ramp(900, (q) => h.mouth(q < 0.3 ? q / 0.3 : Math.max(0, 1 - (q - 0.3) / 0.7)));
      const r = this.miniRect(k);
      this.fx.burst(r.left + r.width / 2, r.top + r.height * 0.14, { n: 12, colors: TEARCOL[G.warn === 'L' ? 'UR' : G.warn ?? 'none'], speed: 360, angle: -Math.PI / 2, spread: 0.8, g: 500, size: 2.2, life: 0.9, jx: r.width * 0.3 });
    }
    if ((R.torn as number[]).every((t) => t)) {
      G.phase = 'mdeal';
      this.shake(3.5, 200);
      if (G.warn) { this.setRays(`rays on${G.warn === 'L' ? ' prism' : ''}`, this.L.cy); this.anim(this.n.rays, [{ opacity: 0 }, { opacity: 0.8, offset: 0.3 }, { opacity: 0 }], { duration: 1300, easing: EASE }); }
      this.core.at(this.rm ? RM_FADE : 420, () => { if (tok === G.token) this.dealGrid(); });
    }
  }
  private dealGrid(): void {
    const G = this.G;
    const R = this.R;
    const L = this.L;
    const tok = G.token;
    const red = this.rm;
    G.phase = 'mdeal';
    this.o.onTear?.();
    this.setHint('');
    const npk = (R.mpks as HTMLElement[]).length;
    (R.mpks as HTMLElement[]).forEach((p, k) => { if (red) this.fade(p, 0, RM_FADE); else this.anim(p, [{ transform: p.style.transform, easing: EXPO_IN }, { transform: `${p.dataset.base} translate3d(0,${L.vh * 0.75}px,0) rotate(${(k - (npk - 1) / 2) * 8}deg)` }], { duration: 560, delay: k * 40, fill: 'forwards' }); });
    this.later(() => { if (R.mwrap) { (R.mwrap as HTMLElement).remove(); this.dropMini(); } }, red ? 220 : 800);
    const order = gridOrder(this.rows);
    const geo = gridGeom(L, order.length, this.o.reserve ?? 0, !!this.o.more?.ladder);
    const grid = el('div', 'mgrid');
    grid.style.setProperty('--mcW', `${geo.w}px`);
    this.n.scene.appendChild(grid);
    R.grid = grid;
    const mcs: { b: HTMLElement; c: EngineRow; pos: number; end: string }[] = [];
    R.mcs = mcs;
    const n = order.length;
    order.forEach((o, pos) => {
      const p = geo.pos[pos]!;
      const b = el('button', 'mc');
      (b as HTMLButtonElement).type = 'button';
      b.setAttribute('aria-label', `${o.c.card.name}, ${LABEL[o.c.r]}${this.o.demo ? '' : o.c.isNew ? ', new' : ', duplicate'}`);
      b.style.setProperty('--hc', GLOW[o.c.r]);
      const tag = o.c.isNew ? 'NEW' : o.c.converted ? `+${o.c.shards}` : o.c.copy > 1 ? `x${o.c.copy}` : 'x2';
      b.innerHTML = `<i class="v7-mc-glow"></i><div class="v7-mc-in" style="transform:rotateY(180deg)"><div class="v7-side v7-front">${cardHTML(o.c.card)}</div><div class="v7-side v7-back">${backHTML()}</div></div><span class="v7-mc-tag ${o.c.isNew ? 'v7-new' : 'v7-dup'}">${tag}</span>`;
      const end = `translate3d(${p.x}px,${p.y}px,0)`;
      b.style.zIndex = String(n - pos);
      grid.appendChild(b);
      mcs.push({ b, c: o.c, pos, end });
      if (red) { b.style.transform = end; b.style.opacity = '0'; this.fade(b, 1, RM_FADE); }
      else {
        const sx = L.vw / 2 - geo.w / 2;
        const sy = L.cy - geo.h / 2;
        this.anim(b, [{ transform: `translate3d(${sx}px,${sy}px,0) rotate(${rnd(-25, 25)}deg) scale(.6)`, opacity: 0 }, { transform: `translate3d(${sx}px,${sy}px,0) scale(.7)`, opacity: 1, offset: 0.08 }, { transform: end, opacity: 1 }], { duration: 560, delay: MULTI_V7.dealDelay + pos * MULTI_V7.deal, easing: spring(0.62) });
        if (pos % 3 === 0) this.later(() => this.snd.flip(), MULTI_V7.dealDelay + pos * MULTI_V7.deal);
      }
    });
    const dealt = red ? RM_FADE : MULTI_V7.dealDelay + n * MULTI_V7.deal + MULTI_V7.dealSettle;
    const step = MULTI_V7.turnStep;
    mcs.slice().reverse().forEach((m, j) => { if (m.pos === 0) return; this.core.at(dealt + j * step, () => { if (tok === G.token) this.turnMini(m, red, false); }); });
    const bm = mcs[0]!;
    const bri = RI(bm.c.r);
    const bestAt = dealt + (n - 1) * step + (bri >= 4 ? MULTI_V7.highExtra : 80);
    if (bri >= 4 && !red) {
      this.core.at(bestAt, () => {
        if (tok !== G.token) return;
        mcs.forEach((m) => { if (m !== bm) this.fade(m.b, 0.4, 300); });
        this.fade(bri === 5 ? this.n.dim : this.n.tint, bri === 5 ? 0.6 : 0.5, 400);
        const fr: Keyframe[] = [];
        for (let k = 0; k <= 16; k++) { const a = k === 16 ? 0 : 0.5 + (k / 16) * 2.2; const s = k % 2 ? 1 : -1; fr.push({ transform: k === 16 ? 'scale(1.12)' : `translate3d(${s * a}px,0,0) rotate(${s * a * 0.6}deg) scale(${1 + (k / 16) * 0.12})` }); }
        this.anim($('.mc-in', bm.b), fr, { duration: MULTI_V7.bestCharge });
        this.snd.hum(MULTI_V7.bestChargeWait, bri); this.buzz(bri === 5 ? VIBE_V7.Lcharge : VIBE_V7.URcharge);
      });
      this.core.at(bestAt + MULTI_V7.bestChargeWait, () => {
        if (tok !== G.token) return;
        this.turnMini(bm, false, true);
        this.flash(bri === 5 ? 0.6 : 0.45, 420); this.shake(bri === 5 ? 6 : 4, 240);
        const r = bm.b.getBoundingClientRect();
        this.fx.burst(r.left + r.width / 2, r.top + r.height / 2, { n: bri === 5 ? 90 : 70, colors: RCOL[bm.c.r], speed: 520, size: 2.8, g: 220, life: 1.3 });
        this.setRays(`rays on${bri === 5 ? ' prism' : ''}`, r.top + r.height / 2);
        this.anim(this.n.rays, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 0.9, transform: 'none', offset: 0.3 }, { opacity: 0.2 }], { duration: 1600, easing: EASE });
        if (bri === 5) this.snd.boom();
        this.snd.fanfare(bri); this.snd.sparkle(bri); this.buzz(VIBE_V7[bm.c.r]);
      });
      this.core.at(bestAt + MULTI_V7.summaryAfter.high, () => { if (tok === G.token) this.multiSummary(geo); });
    } else {
      this.core.at(bestAt, () => { if (tok === G.token) this.turnMini(bm, red, true); });
      this.core.at(bestAt + (red ? RM_FADE : MULTI_V7.summaryAfter.plain), () => { if (tok === G.token) this.multiSummary(geo); });
    }
  }
  private turnMini(m: { b: HTMLElement; c: EngineRow; pos: number }, red: boolean, best: boolean): void {
    const inner = $('.mc-in', m.b);
    const ri = RI(m.c.r);
    if (red) { inner.style.transform = 'none'; $('.back', m.b).style.opacity = '0'; return; }
    this.anim(inner, [{ transform: 'rotateY(180deg)' }, { transform: 'none' }], { duration: best ? 620 : 420, easing: spring(best ? 0.5 : 0.62) });
    if (ri >= 2) {
      this.anim($('.mc-glow', m.b), [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 160, easing: EXPO_OUT });
      const r = m.b.getBoundingClientRect();
      this.later(() => this.fx.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 4 + ri * 2, colors: RCOL[m.c.r], speed: 160, size: 1.8, type: 'glint', g: 0, life: 0.7 }), 180);
      this.later(() => this.snd.sparkle(Math.min(ri, 3)), 150);
    } else if (m.pos % 4 === 0) this.snd.tick();
  }
  private multiSummary(geo: ReturnType<typeof gridGeom>): void {
    const G = this.G;
    const R = this.R;
    const L = this.L;
    const tok = G.token;
    const red = this.rm;
    G.phase = 'summary';
    this.core.cancel();
    this.n.ffBtn.hidden = true; this.n.allBtn.hidden = true;
    this.fade(this.n.dim, 0, 300); this.fade(this.n.tint, 0, 300);
    const mcs = R.mcs as { b: HTMLElement; c: EngineRow; pos: number; end: string }[];
    mcs.forEach((m) => { m.b.style.opacity = '1'; const inner = $('.mc-in', m.b); this.core.stopAnims(inner); inner.style.transform = 'none'; $('.back', m.b).style.opacity = red ? '0' : ''; });
    const totY = geo.bottom + 24;
    const actY = totY + (L.vw < 420 ? 80 : 42) + 14;
    const text = summaryText(this.rows, { multi: true, demo: this.o.demo });
    G.sumT0 = 0;
    this.o.onSummary({ text, vars: { titleY: Math.max(L.hudH, geo.titleY), totY, actY, ladder: geo.ladder, progress: false }, multi: true, best: mcs[0]!.c, bestPos: 0 });
    // the copies stream their shards into the counter
    const target = this.n.pill.getBoundingClientRect();
    const tx = target.left + 18;
    const ty = target.top + target.height / 2;
    let wave = 0;
    const dupVal = text.dupValue;
    mcs.forEach((m) => {
      const tag = $('.mc-tag', m.b);
      if (red) this.fade(tag, 1, RM_FADE); else this.anim(tag, [{ opacity: 0, transform: 'translateX(-50%) scale(.5)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 360, delay: 200 + m.pos * 16, easing: spring(0.45) });
      if (!m.c.isNew && !this.o.demo) {
        const r = m.b.getBoundingClientRect();
        const v = rowValue(m.c);
        const j = wave++;
        for (let s = 0; s < 3; s++) this.fx.home(r.left + r.width / 2 + rnd(-10, 10), r.top + r.height / 2 + rnd(-14, 14), tx, ty, { delay: 400 + j * 70 + s * 40, dur: 720, size: 5, color: m.c.r === 'UR' ? '#FFC94D' : m.c.pal[0], onArrive: () => { if (tok !== G.token) return; this.snd.glass(); this.bumpPill(); if (s === 2) { G.shardShown += v; this.setShardN(Math.min(G.shardShown, dupVal)); } } });
      }
    });
    G.shards = dupVal;
    if (red) { G.shardShown = dupVal; this.setShardN(dupVal); }
    else this.later(() => { if (tok === G.token) { G.shardShown = dupVal; this.setShardN(dupVal); } }, 400 + wave * 70 + 80 + 760);
    const bm = mcs[0]!;
    bm.b.style.zIndex = '60';
    if (bestIndex(this.rows.map((r) => r.r)) >= 0) {
      if (red) this.fade($('.mc-glow', bm.b), 1, RM_FADE);
      else { this.anim(bm.b, [{ transform: bm.end }, { transform: `${bm.end} translate3d(0,-6px,0) scale(1.12)` }], { duration: 600, delay: 200, easing: spring(0.5) }); this.sweepCard(bm.b.querySelector('.card'), 900, 300); }
      G.heldCard = bm.b.querySelector('.card');
    }
    this.later(() => { if (tok === G.token) (this.n.app.querySelector('.v7-btn-primary') as HTMLElement | null)?.focus({ preventScroll: true }); }, 400);
  }
}

/** The class of a summary text node, without the root prefix (it is looked up under .v7-sum-text). */
const pfx2 = (s: string): string => s.replace(/\.([\w-]+)/g, '.v7-$1');
