// CARDS-V4 (lot V4-B): the stage of the v4 opening, ported from the approved prototype (docs/chantier/cards-v4, anim/opening.js). The result is known
// first, then shown; every pose is a pure function of time (o4-engine.ts) and every delay comes from lib/cards/opening4-plan.ts. React renders the shell
// once (o4-opening.tsx: the room, the bar, the hints, the summary words); this module adds the pack, the deck, the five cards and their labels, and writes
// only transform and opacity through the engine. Browser only. Built after the faces, the back and the light are decoded (see o4-opening.tsx).
import { CUT, FAN, FLY, FUSE, HIT, HOLD, RM, SUM, T, TH, TONES, fanOrder, flashGate, flashWhite, revealPlan } from '@/lib/cards/opening4-plan';
import { RARITIES } from '@/lib/cards/rules';

import { Ease as E, Engine, OCard, ONode, clamp, kf, spring } from './o4-engine';
import { makeFx } from './o4-fx';

import type { CopyCount, O4Tag } from '@/lib/cards/opening4-plan';
import type { Rarity } from '@/lib/cards/types';
import type { Fx, FxRect } from './o4-fx';
import type { Pose, Timeline } from './o4-engine';

const PI = Math.PI;
/** The gem of each edition, as the prototype draws it in the labels. */
const GEM: Record<Rarity, string> = {
  C: 'M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z',
  U: 'M12 3.5l7.5 8.5-7.5 8.5L4.5 12z',
  R: 'M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z',
  SR: 'M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z',
  UR: 'M3.5 18.5h17l-1.4-10-4.6 4.2L12 5.5l-2.5 7.2-4.6-4.2zM4 20h16v1.5H4z',
  L: 'M10 2l1.9 6.1L18 10l-6.1 1.9L10 18l-1.9-6.1L2 10l6.1-1.9zM18.5 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z',
};
const FLASH: Partial<Record<Rarity, string>> = { UR: 'radial-gradient(90% 60% at 50% 42%,#FFF6DA,#FFDB7A 58%,#F2AE36)' };
const ri = (r: Rarity): number => RARITIES.indexOf(r);
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One card as the stage shows it (show order). */
export interface StageRow {
  r: Rarity;
  /** The face (the real card, static markup) and whether it plays the fusion of two copies. */
  face: string;
  fuse: boolean;
  count: CopyCount | null;
  tags: O4Tag[];
  /** Today's shards line under a duplicate kept in the binder (worthLine4 of opening4-plan.ts), drawn as one more label; '' for none. */
  worth: string;
  /** The tag on the card while it lands ("New", "New copy") and on the summary fan. */
  landTag: string;
  fanTag: string;
  /** The words a screen reader hears once the card is still. */
  say: string;
  pano?: boolean;
}
export type StageCue = 'rip' | 'tear' | 'charge' | 'land' | 'fuse' | 'count' | 'fly' | 'summary' | 'best' | 'all' | 'leave';
export interface StageHooks {
  cue(name: StageCue, r?: Rarity): void;
  /** The summary is on screen (once per opening, also after Reveal all). */
  onSummary(): void;
  /** The cards have left; `then` is what the player chose. */
  onLeave(then: string): void;
  /** A card that completed a panorama was left: show it, then call done. false: nothing to show. */
  pano?(i: number, done: () => void): boolean;
}
export interface StageOpts {
  root: HTMLElement;
  rows: StageRow[];
  back: string;
  title: string;
  golden: boolean;
  /** The colours of the site's pack (o4-opening.tsx packColors4): the kit's gradient in the pack's film, the words in its type. Null: the golden
   *  pack, which is the kit's gold. */
  colors?: { a: string; b: string; c: string; ink: string } | null;
  reduced: boolean;
  kfx: Parameters<typeof makeFx>[1];
  hooks: StageHooks;
  /** The hint over the pack (HTML of today's words). */
  packHint: string;
}
export interface Stage {
  tap(): void;
  revealAll(): void;
  leave(then: string): void;
  setReduced(on: boolean): void;
  destroy(): void;
}

interface Geo { ox: number; oy: number; W: number; H: number; sw: number; sh: number; ty: number; hw: number; hh: number; cx: number; cy: number; low: number; sS: number; sF: number; sT: number; pw: number; ph: number; py: number; slot: number[] }
interface Lab extends ONode { cnt?: HTMLElement | null; cn?: ONode }
interface State { phase: string; i: number; queued: boolean; dir: number; prog: number; lit?: boolean; keys?: boolean; fan?: { best: number; pos: number[] }; fw?: () => number }

export function createStage(o: StageOpts): Stage {
  const phone = o.root;
  const q = <T extends Element>(s: string): T => phone.querySelector(s) as T;
  const scene = q<HTMLElement>('.scene'), labels = q<HTMLElement>('.labels'), tray = q<HTMLElement>('.tray'), hit = q<HTMLButtonElement>('.hit');
  const sum = q<HTMLElement>('.sum'), skip = q<HTMLButtonElement>('.skip'), live = q<HTMLElement>('.live'), hintPack = q<HTMLElement>('.hint-pack'), hintNext = q<HTMLElement>('.hint-next');
  const rows = o.rows, n = rows.length;
  const Eng = new Engine();
  const spLand = spring(0.62, 3.1), spFan = spring(0.66, 3.4);
  let rm = o.reduced;
  let G = {} as Geo;
  let S: State = { phase: 'load', i: -1, queued: false, dir: 1, prog: 0 };
  let cards: OCard[] = [], twins: (OCard | null)[] = [], labs: Lab[] = [], flashes: number[] = [];
  const slots: HTMLElement[] = [];
  const N = {} as Record<'shadow' | 'halo' | 'main' | 'mouth' | 'top' | 'cut' | 'blade' | 'room' | 'tone' | 'scrim' | 'tray' | 'sum' | 'hintP' | 'hintN' | 'fx', ONode> & { deck: OCard };
  const off: (() => void)[] = [];
  const on = (el: EventTarget, ev: string, f: (e: Event) => void, opt?: AddEventListenerOptions): void => { el.addEventListener(ev, f, opt); off.push(() => el.removeEventListener(ev, f, opt)); };
  const glow: Partial<Record<Rarity, string>> = {};
  const panoSeen = new Set<number>();

  const cue = (name: StageCue, r?: Rarity): void => { try { o.hooks.cue(name, r); } catch { /* a sound never stops the opening */ } };
  const say = (t: string): void => { if (live) live.textContent = t; };

  /* ---------- geometry: read once, and again on a resize, never in the loop ---------- */
  function measure(): void {
    const r = phone.getBoundingClientRect(), W = phone.clientWidth, H = phone.clientHeight;
    const sw = Math.min(60, (W - 64) / 5), sh = sw / 0.6452, top = H - 16 - sh, zone = top - 62;
    const hw = Math.min(300, W * 0.74, (zone - 100) * 0.6452), hh = hw / 0.6452, cy = 62 + (zone - 84) / 2;
    G = { ox: r.left, oy: r.top, W, H, sw, sh, ty: top + sh / 2, hw, hh, cx: W / 2, cy, low: cy + hh * 0.5 + 6, sS: 62 / hw, sF: Math.min(100, W * 0.255) / hw, sT: sw / hw, pw: 0, ph: 0, py: 0, slot: [] };
    G.pw = Math.min(240, W * 0.58, (H - 310) * 0.625); G.ph = G.pw / 0.625; G.py = H * 0.46;
    G.slot = rows.map((_r, i) => W / 2 + (i - 2) * (sw + 8));
  }
  function box(el: HTMLElement, w: number, h: number): void { el.style.width = `${w}px`; el.style.height = `${h}px`; el.style.marginLeft = `${-w / 2}px`; el.style.marginTop = `${-h / 2}px`; }
  function layout(): void {
    measure();
    for (const c of cards.concat(allTwins())) box(c.el, G.hw, G.hh);
    box(N.deck.el, G.hw, G.hh); box(N.top.el, G.pw, G.ph); box(N.main.el, G.pw, G.ph); box(N.cut.el, G.pw * 0.94, 3); box(N.mouth.el, 340, 340); box(N.halo.el, G.pw * 1.9, G.ph * 1.35); box(N.shadow.el, G.pw * 1.3, 60);
    box(N.blade.el, G.hw * 0.3, G.hh * 0.62);
    slots.forEach((s, i) => { s.style.cssText = `left:${G.slot[i]! - G.sw / 2}px;top:${G.ty - G.sh / 2}px;width:${G.sw}px;height:${G.sh}px`; });
    hintPack.style.top = `${G.py - G.ph / 2 - 52}px`; placeHint();
    labels.style.top = `${G.cy + G.hh / 2 + 12}px`;
    hit.style.cssText = `left:${G.cx - G.hw / 2}px;top:${G.cy - G.hh / 2}px;width:${G.hw}px;height:${G.hh}px;display:${hit.dataset.on ? 'block' : 'none'}`;
    fx.resize();
  }
  function rect(x: number, y: number, s: number): FxRect { return { x: G.ox + x - (G.hw * s) / 2, y: G.oy + y - (G.hh * s) / 2, w: G.hw * s, h: G.hh * s }; }
  function hero(): FxRect { return rect(G.cx, G.cy, 1); }

  /* ---------- the still pictures, drawn once ---------- */
  function glowImg(col: string): string { // the light behind a card, blurred once here and never again
    const c = document.createElement('canvas'); c.width = 240; c.height = 322; const x = c.getContext('2d');
    if (!x) return '';
    x.shadowColor = col; x.shadowBlur = 34; x.fillStyle = col; for (let i = 0; i < 2; i++) { x.beginPath(); x.roundRect(47, 47, 146, 228, 8); x.fill(); }
    return c.toDataURL('image/png');
  }
  function radial(a: string, b: string): string { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'); if (!x) return ''; const g = x.createRadialGradient(80, 80, 0, 80, 80, 80); g.addColorStop(0, a); g.addColorStop(0.35, b); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 160, 160); return c.toDataURL('image/png'); }
  function mk(cls: string, html?: string, parent?: HTMLElement): HTMLElement { const d = document.createElement('div'); d.className = cls; d.innerHTML = html ?? ''; (parent ?? scene).appendChild(d); return d; }
  function zig(y: number, k: number, top: boolean): string {
    const p = top ? ['0% 0%', '100% 0%'] : [], w = 100 / k;
    if (top) for (let i = k; i >= 0; i--) p.push(`${(i * w).toFixed(2)}% ${i % 2 ? y + 1.6 : y - 1.2}%`);
    else { for (let i = 0; i <= k; i++) p.push(`${(i * w).toFixed(2)}% ${i % 2 ? y + 1.6 : y - 1.2}%`); p.push('100% 100%', '0% 100%'); }
    return `polygon(${p.join(',')})`;
  }
  function buildStatic(): void {
    N.shadow = new ONode(mk('n shadow', `<img alt="" src="${radial('rgba(70,20,80,.34)', 'rgba(70,20,80,.2)')}">`));
    N.halo = new ONode(mk('n halo', `<img alt="" src="${radial('rgba(255,190,60,.8)', 'rgba(255,190,60,.45)')}">`));
    const face = `<span class="pk-face${o.golden ? ' gold' : ''}"></span>`;
    const main = mk('n pack', `<span class="pk">${face}<span class="pk-crimp b"></span><span class="pk-body"><span class="pk-word">Kpop<b>Cards</b></span><span class="pk-title">${esc(o.title)}</span></span><span class="pk-count">${n} CARDS</span></span>`);
    main.classList.add('opk'); main.setAttribute('role', 'button'); main.tabIndex = 0; main.setAttribute('aria-label', 'Open the pack. Press Enter to rip it.');
    const top = mk('n pack', `<span class="pk">${face}<span class="pk-crimp t"></span></span>`); top.style.pointerEvents = 'none'; top.setAttribute('aria-hidden', 'true');
    if (o.colors) for (const el of [main, top]) { el.style.setProperty('--pk-a', o.colors.a); el.style.setProperty('--pk-b', o.colors.b); el.style.setProperty('--pk-c', o.colors.c); el.style.setProperty('--pk-ink', o.colors.ink); }
    (top.firstChild as HTMLElement).style.clipPath = zig(14, 22, true); (main.firstChild as HTMLElement).style.clipPath = zig(14, 22, false);
    N.main = new ONode(main); N.mouth = new ONode(mk('n mouth', `<img alt="" src="${radial('rgba(255,255,255,1)', 'rgba(255,150,200,.62)')}">`)); N.top = new ONode(top);
    N.cut = new ONode(mk('n cut'));
    N.deck = new OCard(mk('n kc', `<div class="cb"><div class="face">${o.back}</div></div>`), null);
    N.deck.apply = function (this: OCard): void { // the small deck only ever shows its back: the turn wraps every half turn
      const s = this.s, p = this.p;
      if (s.x !== p.x || s.y !== p.y || s.s !== p.s || s.ry !== p.ry || s.rz !== p.rz) { this.el.style.transform = `translate3d(${s.x!.toFixed(2)}px,${s.y!.toFixed(2)}px,0) perspective(1100px) rotate(${s.rz!.toFixed(2)}deg) rotateY(${((((s.ry! + 90) % 180) + 180) % 180 - 90).toFixed(2)}deg) scale(${s.s!.toFixed(4)})`; p.x = s.x!; p.y = s.y!; p.s = s.s!; p.ry = s.ry!; p.rz = s.rz!; }
      if (s.o !== p.o) { this.el.style.opacity = String(s.o); this.el.style.visibility = s.o! > 0.001 ? 'visible' : 'hidden'; p.o = s.o!; }
    };
    N.deck.el.style.zIndex = '20';
    N.blade = new ONode(mk('n blade')); N.blade.el.style.zIndex = '40';
    const flat = (sel: string, ov = 0): ONode => new ONode(q<HTMLElement>(sel), { flat: 1, o: ov });
    N.room = flat('.room'); N.tone = flat('.tone'); N.scrim = flat('.scrim', 1); N.tray = flat('.tray'); N.sum = flat('.sum');
    N.hintP = flat('.hint-pack'); N.hintN = flat('.hint-next'); N.fx = flat('.fx', 1);
    for (let i = 0; i < n; i++) { const s = document.createElement('i'); tray.appendChild(s); slots.push(s); }
  }
  const fx: Fx = makeFx(q<HTMLCanvasElement>('.fx'), o.kfx, q<HTMLElement>('.dim'), false);
  Eng.extra = (dt) => { if (fx.native) { if (fx.busy) { fx.step?.(dt); return true; } return false; } return fx.tick ? fx.tick(dt) : false; };
  function makeCard(id: Rarity, face: string): OCard {
    const el = mk('n kc', `<img class="glow fxl" alt="" src="${glow[id]}"><div class="clip"><div class="face front">${face}</div><div class="face back">${o.back}</div><div class="sweep fxl"></div><div class="white fxl"></div></div><div class="tag fxl"><span></span></div>`);
    const p = {} as Record<'front' | 'back' | 'glow' | 'white' | 'sweep' | 'tag', HTMLElement>;
    const SEL = { front: ':scope>.clip>.front', back: ':scope>.clip>.back', glow: ':scope>.glow', white: ':scope>.clip>.white', sweep: ':scope>.clip>.sweep', tag: ':scope>.tag' } as const;
    for (const k of Object.keys(SEL) as (keyof typeof SEL)[]) p[k] = el.querySelector<HTMLElement>(SEL[k])!;
    if (FLASH[id]) p.white.style.background = FLASH[id]!;
    if (fx.native) { const sp = fx.sweepSprite(id); if (sp) { p.sweep.classList.add('k'); p.sweep.appendChild(sp); } }
    return new OCard(el, p);
  }
  /** The next-card hint keeps the kit's place (card bottom + 56). When the shards line of a kept duplicate wraps the labels onto a second row, that
   *  row takes the hint's place and the hint is not drawn for that card (the tap area keeps its label, "Reveal the next card"). */
  function placeHint(): void {
    const l = S.i >= 0 ? labs[S.i] : undefined;
    hintNext.style.top = `${G.cy + G.hh / 2 + 56}px`;
    hintNext.style.display = l && l.el.offsetHeight > 44 ? 'none' : '';
  }
  function setTag(c: OCard, txt: string, isNew = false): void { const s = c.q!.tag.firstChild as HTMLElement; s.textContent = txt; s.className = isNew ? 'new' : ''; }
  const gem = (id: Rarity): string => `<svg class="gem gc-${id}" viewBox="0 0 24 24" aria-hidden="true"><path d="${GEM[id]}"/></svg>`;
  function tagHTML(id: Rarity, t: O4Tag): string {
    if (t.kind === 'ed') return `<span class="rtag">${gem(id)}${esc(t.text)}</span>`;
    return `<span class="rtag ${t.kind}">${esc(t.text)}</span>`;
  }

  /* ---------- the pack: the result is fixed here, before anything moves ---------- */
  function deal(): void {
    Eng.clear(); fx.stop(); flashes = [];
    S = { phase: 'pack', i: -1, queued: false, dir: 1, prog: 0 };
    cards = rows.map((r) => makeCard(r.r, r.face));
    // the copy already in the binder, one per duplicate that fuses (two duplicates in a pack each have their own)
    twins = rows.map((r) => { if (!r.fuse) return null; const t = makeCard(r.r, r.face); setTag(t, 'Yours'); return t; });
    labs = rows.map((r) => {
      const el = mk('n lab', r.tags.map((t) => tagHTML(r.r, t)).join('') + (r.worth ? `<span class="rtag dup worth">${esc(r.worth)}</span>` : ''), labels);
      el.style.width = '100%'; const l = new ONode(el) as Lab, c = el.querySelector<HTMLElement>('.cnt'); l.cnt = c; if (c) l.cn = new ONode(c, { o: 1 }); return l;
    });
    Eng.nodes = [...cards, ...allTwins(), ...labs, ...labs.flatMap((l) => (l.cn ? [l.cn] : [])), N.deck, N.main, N.mouth, N.top, N.cut, N.halo, N.shadow, N.blade, N.room, N.tone, N.scrim, N.tray, N.sum, N.hintP, N.hintN, N.fx];
    layout(); poseRest(); Eng.paint();
    setHit(false); skip.style.visibility = 'visible'; sum.classList.remove('on'); sum.inert = true; N.main.el.style.pointerEvents = 'auto'; N.main.el.tabIndex = 0;
    // Mingi 2026-12-26: the dark room from the first frame to the summary (the kit lit it at the rip, over a cream page)
    room(true);
  }
  function room(on: boolean): void { phone.classList.toggle('dark', on); }
  function lit(on: boolean): void { S.lit = on && fx.native; }
  function setHit(on: boolean): void { hit.dataset.on = on ? '1' : ''; hit.style.display = on ? 'block' : 'none'; }
  function hide(x: ONode | OCard): void { x.s.o = 0; }

  /** The still pose of every phase: used after a resize and to start clean. */
  function poseRest(): void {
    const ph = S.phase, a = N;
    cards.forEach((c, i) => {
      const s = c.s; s.w = s.g = s.sw = s.rz = 0; s.ry = 0; s.tg = 0;
      if (ph === 'shown' && i === S.i) { s.x = G.cx; s.y = G.cy; s.s = 1; s.o = 1; }
      else if (ph === 'shown' && i < S.i) slotPose(s, i);
      else if (ph === 'summary') { fanPose(s, i); }
      else { s.x = G.cx; s.y = G.cy; s.s = 1; s.o = 0; }
    });
    hideFuse();
    for (const x of [a.top, a.main]) x.s = { x: G.cx, y: G.py, sx: 1, sy: 1, rz: 0, o: ph === 'pack' ? 1 : 0 };
    a.cut.s = { x: G.cx, y: G.py - G.ph * 0.36, sx: 0.001, sy: 1, rz: 0, o: 0 };
    a.halo.s = { x: G.cx, y: G.py, sx: 1, sy: 1, rz: 0, o: ph === 'pack' && rows.some((r) => ri(r.r) >= 4) ? 0.55 : 0 };
    a.shadow.s = { x: G.cx, y: G.py + G.ph / 2 + 8, sx: 1, sy: 1, rz: 0, o: ph === 'pack' ? 1 : 0 };
    hide(a.mouth); hide(a.deck); hide(a.blade);
    a.room.s.o = 1; a.tray.s.o = ph === 'shown' ? 1 : 0; a.sum.s.o = ph === 'summary' ? 1 : 0;
    a.hintP.s.o = ph === 'pack' ? 1 : 0; a.hintN.s.o = ph === 'shown' ? 1 : 0; a.tone.s.o = ph === 'shown' && !fx.native ? T[rows[S.i]!.r].rest : 0; a.scrim.s.o = a.fx.s.o = 1;
    labs.forEach((l, i) => { l.s.x = 0; l.s.y = 0; l.s.sx = l.s.sy = 1; l.s.o = ph === 'shown' && i === S.i ? 1 : 0; });
  }
  function slotPose(s: Pose, i: number): void { s.x = G.slot[i]!; s.y = G.ty; s.s = G.sT; s.o = 1; s.ry = s.rz = 0; }
  function fanPose(s: Pose, i: number): void {
    const f = S.fan!, d = f.pos[i]!, u = Math.min(1, G.W / 390), b = i === f.best, fw = Math.min(1, (G.H - 380) / 300);
    s.x = G.cx + (d < 0 ? -1 : 1) * [0, 76, 116][Math.abs(d)]! * u; s.y = fanY() + Math.abs(d) * Math.abs(d) * 10 + (b ? -14 : 0); s.s = ((b ? 158 : 106) * u * fw) / G.hw; s.rz = d * 7; s.ry = 0; s.o = 1; s.tg = 1; s.w = s.g = 0;
  }
  function fanY(): number { return G.H * 0.45; }

  /* ---------- safety: never more than 3 white flashes in any second (real time) ---------- */
  function flash(): boolean { const g = flashGate(flashes, performance.now()); flashes = g.times; return g.ok; }

  /* ---------- 1. the rip and the fan ---------- */
  function cutTo(p: number): void { S.prog = p; const c = N.cut.s; c.o = p > 0 ? 1 : 0; c.sx = Math.max(0.001, p); c.x = G.cx + S.dir * (p - 1) * G.pw * 0.47; N.top.s.rz = S.dir * p * 1.4; N.top.s.y = G.py - p * 3; }
  function autoRip(): void {
    if (S.phase !== 'pack') return; S.phase = 'cut'; cue('rip');
    if (rm) { fade([N.top, N.main, N.halo, N.shadow, N.hintP], [], () => { startCards(); }); lights(); return; }
    const p0 = S.prog, d = Math.max(40, CUT * (1 - p0));
    Eng.play({ dur: d, live: [N.cut, N.top], fn: (t) => { cutTo(p0 + (1 - p0) * E.ioS(t / d)); }, done: tear });
  }
  /** The room is dark from the first frame (Mingi 2026-12-26): at the rip it only stays so. */
  function lights(): void { N.room.s.o = 1; room(true); }
  function tear(): void {
    S.phase = 'fan'; cue('tear'); N.main.el.style.pointerEvents = 'none'; N.main.el.tabIndex = -1; lights();
    const d = S.dir, py = G.py, mouth = py - G.ph * 0.34, a = cards;
    a.forEach((c, i) => { c.s.ry = 180; c.s.o = 0; c.el.style.zIndex = String(10 + i); c.s.tg = 0; });
    N.top.el.style.zIndex = '18';
    const pop = flashWhite(flash(), 0.9);
    Eng.play({
      dur: FAN, live: [...a, N.top, N.main, N.mouth, N.cut, N.halo, N.shadow],
      fn: (t) => {
        let s = N.top.s; const u = t / 1000;
        s.x = G.cx + d * 330 * u; s.y = py - 3 - 620 * u + 1100 * u * u; s.rz = d * (1.4 + 190 * u); s.o = kf(t, 120, 1, 280, 0);
        N.cut.s.o = kf(t, 0, 1, 70, 0); N.hintP.s.o = kf(t, 0, 1, 90, 0); N.halo.s.o! *= t > 0 ? 0.8 : 1; if (t > 150) N.halo.s.o = 0; N.shadow.s.o = kf(t, 0, 1, 160, 0);
        s = N.main.s; s.sy = kf(t, 0, 1, 50, 0.95, E.outQ, 130, 1.02, E.ioS, 220, 1, E.ioS); s.y = py + kf(t, 110, 0, 420, G.H * 0.62, E.inC); s.rz = -d * kf(t, 110, 0, 420, 9, E.inQ); s.o = kf(t, 260, 1, 400, 0);
        s = N.mouth.s; s.x = G.cx; s.y = mouth; s.o = pop * kf(t, 0, 0, 34, 1, E.lin, 260, 0, E.outQ); s.sx = kf(t, 0, 0.3, 260, 1.25, E.outC); s.sy = s.sx * 0.7;
        for (let i = 0; i < a.length; i++) {
          const c = a[i]!.s, t0 = 40 + i * 62, v = t - t0, h = TH[i % TH.length]!; if (v < 0) { c.o = 0; continue; }
          c.o = 1;
          // thrown big, one on another, then the pile shrinks
          let x = h[0], y: number, sc = kf(v, 0, 0.3, 105, 0.93, E.outC, 210, 0.56, E.ioS), rz = kf(v, 0, h[1] * 3, 120, h[1], E.outC);
          y = kf(v, 0, mouth, 105, G.cy - 10, E.outC);
          // 400 gather and shrink, 480 swing to the left, 590 open, hold, 850 close
          const g = E.ioS(clamp((t - 385) / 95)), sw = kf(t, 470, 0, 590, 1, E.ioS), op = t < 590 ? 0 : t < 850 ? E.back(clamp((t - 590) / 170)) : 1 - E.inQ(clamp((t - 850) / 100)), k = i - 2;
          sc += (G.sF - sc) * g; x *= 1 - g; rz *= 1 - g; y += (G.cy - y) * g;
          const pile = sw * (1 - clamp((t - 590) / 120));
          c.x = G.cx + x - pile * 26 + k * op * Math.min(56, G.W * 0.128); c.y = y - pile * 6 + op * k * k * 5; c.rz = rz - pile * 15 + op * k * 8.5; c.s = sc;
        }
      },
      done: () => { for (const c of cards) { c.s.o = 0; c.s.rz = 0; c.el.style.zIndex = '0'; } startCards(); },
    });
  }
  function startCards(): void {
    room(true); N.halo.s.o = N.shadow.s.o = 0;
    Eng.play({ dur: 160, fn: (t) => { N.tray.s.o = t / 160; } });
    reveal(0);
  }

  /* ---------- 2. a card ---------- */
  function reveal(i: number): void {
    const r = rows[i]!, id = r.r, t0 = T[id], c = cards[i]!, s = c.s, dk = N.deck.s, L0 = labs[i]!, first = i === 0, hk = HIT[id];
    const plan = revealPlan(id, first, r.fuse), A = plan.A, X = plan.X, L = plan.L, D = plan.D;
    S.i = i; S.phase = 'reveal'; setHit(true); if (S.keys) { S.keys = false; hit.focus({ preventScroll: true }); }
    placeHint(); hintNext.innerHTML = i < n - 1 ? '<b>Tap</b> for the next card' : '<b>Tap</b> to see your pull'; hit.setAttribute('aria-label', 'Reveal the next card');
    if (rm) { rmReveal(i); return; }
    const total = plan.total, dir = i % 2 ? -1 : 1, rare = ri(id) >= 3;
    let white = 1;
    N.tone.el.style.setProperty('--tc', TONES[id]); setTag(c, r.fuse ? 'New copy' : r.landTag, !r.fuse && r.landTag === 'New');
    if (r.fuse && L0.cnt && r.count) { L0.cnt.textContent = `x${r.count.before}`; L0.cn!.s.o = 1; }
    let at: Timeline['at'] = [[A, (f) => { if (!f && (rare || id !== 'C')) { cue('charge', id); if (id === 'UR' || id === 'L') lit(true); fx.charge(id, rect(G.cx, G.low, G.sS), t0.ch + (id === 'L' ? 120 : 60), id === 'L' ? { to: hero() } : undefined); } }],
      [X - 30, () => { c.el.style.zIndex = '15'; }],
      [X + t0.F * 0.3, () => { c.el.style.zIndex = '30'; }],
      [L, (f) => { cue('land', id); if (!f) { white = flashWhite(flash(), 1); if (white === 1) fx.impact(id, hero()); fx.burst(id, hero()); } else if (fx.busy || S.lit) fadeFx(90); }]];
    if (r.fuse) at = at.concat(fuseEvents(i, D + HOLD));
    const bl = r.fuse ? fusePose(i) : null;
    Eng.play({
      dur: total, at, live: [c, N.deck, L0, N.tone, ...(r.fuse ? [twins[i]!, N.blade, ...(L0.cn ? [L0.cn] : [])] : [])],
      fn: (t) => {
        // the deck: small and low. First card: the closed fan drops there with a turn. Later: it is already turning in while the last card leaves
        const qq = clamp((t - A) / t0.ch), ch = t0.ch > 100 ? 1 : 0;
        let v: number;
        dk.x = G.cx; dk.rz = 0;
        if (first) { dk.o = 1; dk.y = kf(t, 0, G.cy, A, G.low, E.ioS); dk.s = kf(t, 0, G.sF, A, G.sS, E.ioS); dk.ry = kf(t, 10, 0, A + 10, 360, E.ioS); }
        else { dk.o = kf(t, 30, 0, 80, 1); dk.y = G.low + kf(t, 30, 34, A, 0, E.outC); dk.s = G.sS * kf(t, 30, 0.6, A, 1, E.outC); dk.ry = kf(t, 30, -200, A + 10, 0, E.outQ); }
        if (ch && t > A && t < X) {
          const sq = clamp((t - (X - 80)) / 80), am = (id === 'L' ? 2.6 : id === 'UR' ? 2.3 : 1.3) * qq * qq * (1 - sq);
          dk.x += am * Math.sin(t * 0.115); dk.rz = am * 0.9 * Math.sin(t * 0.083 + 1); dk.s *= (1 + 0.12 * E.ioS(qq)) * (1 - 0.16 * E.ioS(sq)); dk.y += 7 * E.ioS(sq);
        }
        if (t >= X) { v = (t - X) / 90; dk.y += 13 * Math.sin(PI * clamp(v)) + (ch ? 7 * (1 - clamp(v)) : 0); if (ch) dk.s *= 0.94; dk.o = kf(t, X + t0.F * 0.24, 1, X + t0.F * 0.5, 0); }

        // the card
        if (t < X - 45) s.o = 0;
        else if (t < X) { v = (t - (X - 45)) / 45; s.o = 1; s.w = 1; s.g = v; s.x = G.cx; s.y = G.low - 7 * v; s.s = G.sS * (1.02 + 0.08 * v); s.ry = 0; s.rz = 0; }
        else {
          const u = clamp((t - X) / t0.F), ap = G.cy - G.hh * 0.13, z = t - L;
          s.o = 1; s.x = G.cx + dir * 17 * Math.sin(PI * u) * (1 - u * 0.3);
          s.y = u < 0.42 ? G.low - 7 + (ap - G.low + 7) * E.outQ(u / 0.42) : ap + (G.cy + 3 - ap) * E.ioS((u - 0.42) / 0.58);
          s.s = G.sS * 1.1 + (1 + hk - G.sS * 1.1) * Math.pow(Math.sin((u * PI) / 2), 1.3);
          s.ry = -360 * t0.turns * Math.pow(1 - u, 1.45) * dir; s.rz = dir * kf(u, 0, 4, 0.2, 13, E.outQ, 0.55, -10, E.ioS, 1, 0, E.ioS);
          s.w = kf(u, 0, 1, 0.32, 1, E.lin, 0.6, 0.06, E.ioS, 1, 0); s.g = kf(u, 0, 1, 1, 0.45);
          if (z >= 0) {
            const e = Math.exp(-z / 62); s.s = 1 + hk * e * Math.cos(z / 40); s.y = G.cy + 3 * e * Math.cos(z / 46); s.x = G.cx; s.ry = 0; s.rz = 0;
            s.w = white * kf(z, 0, 0.75, 16, 1, E.lin, 45, 1, E.lin, 140, 0, E.outQ); s.g = kf(z, 0, 0.6, 40, 1, E.outQ, 300, 0, E.outQ);
            if (fx.track && fx.busy && z < 260) fx.track(rect(s.x, s.y, s.s)); // the light stays cut out by the card while it settles
            s.sw = clamp((z - t0.swAt) / t0.sw);
            if (z >= t0.tail) { s.s = 1; s.y = G.cy; s.w = s.g = s.sw = 0; }
          } else { s.sw = 0; if (fx.track && fx.busy && id !== 'L') fx.track(behind(u, s, dk)); }
        }
        const lz = t - L - 90; L0.s.o = kf(lz, 0, 0, 70, 1); L0.s.sx = L0.s.sy = lz <= 0 ? 0.8 : lz > 190 ? 1 : 0.8 + 0.2 * E.back(lz / 190); L0.s.y = 0;
        if (!fx.native) N.tone.s.o = t < A ? 0 : t < X ? t0.tone * E.inQ(qq) : t < L ? t0.tone * 0.7 : t0.rest + (t0.tone + 0.15 - t0.rest) * Math.exp(-(t - L) / 140);
        N.hintN.s.o = kf(t, total - 60, 0, total, 1);
        if (bl) bl(t - D - HOLD);
      },
      done: (fast) => { N.deck.s.o = 0; shown(i, fast); },
    });
  }
  /** What is left of the charge shines behind the deck, then behind the card when it faces us. */
  function behind(u: number, s: Pose, dk: Pose): FxRect | null {
    let r: FxRect; if (u < 0.5) { r = rect(dk.x!, dk.y!, dk.s!); r.a = dk.o!; return r; }
    const w = Math.abs(Math.cos((s.ry! * PI) / 180)); r = rect(s.x!, s.y!, s.s!); if (w < 0.6) return null;
    r.x += (r.w * (1 - w * 0.96)) / 2; r.w *= w * 0.96; r.y += r.h * 0.03; r.h *= 0.94; return r;
  }
  function shown(i: number, fast: boolean): void {
    const r = rows[i]!; S.phase = 'shown'; hit.setAttribute('aria-label', i < n - 1 ? 'Send this card down and see the next' : 'See your pull');
    say(`${r.say}. Card ${i + 1} of ${n}.`);
    if (S.queued) { S.queued = false; S.phase = 'dwell'; Eng.play({ dur: fast ? T[r.r].dwell : 1, fn: null, done: () => { S.phase = 'shown'; next(); } }); }
  }

  /* ---------- 3. a copy: two cards become one, the count goes up ---------- */
  function fuseEvents(i: number, f0: number): NonNullable<Timeline['at']> {
    const c = cards[i]!, l = labs[i]!, r = rows[i]!;
    let w = 1;
    S.fw = () => w;
    return [[f0 - 100, (f) => { if (!f && (fx.busy || S.lit)) fadeFx(100); }], [f0, () => { cue('fuse', r.r); twins[i]!.el.style.zIndex = '29'; }],
      [f0 + 400, (f) => { if (f) return; w = flashWhite(flash(), 1); if (w === 1) fx.fuse(rect(G.cx, G.cy, 0.5), 300, r.r, { to: hero(), follow: () => rect(c.s.x!, c.s.y!, c.s.s!) }); }],
      [f0 + 585, (f) => { if (!f && w === 1 && !fx.native) fx.burst('C', hero()); }],
      [f0 + 700, () => { if (l.cnt && r.count) l.cnt.textContent = `x${r.count.after}`; cue('count', r.r); }]];
  }
  function fusePose(i: number): (t: number) => void {
    const c = cards[i]!.s, l = labs[i]!, b = N.blade.s, m = 0.47, offx = G.hw * 0.29;
    const cnt = (v: number): void => { if (l.cn) l.cn.s.sx = l.cn.s.sy = v; };
    return (t) => {
      if (t < 0) { hideFuse(); cnt(1); return; }
      const w = twins[i]!.s, a = kf(t, 0, 0, 140, 1, E.ioC), pull = kf(t, 270, 0, 350, 1, E.outQ), rush = kf(t, 350, 0, 425, 1, E.inC), join = kf(t, 425, 0, 575, 1, E.ioS), flashW = S.fw!();
      const gap = offx * a + 12 * pull * (1 - rush) - (offx - G.hw * 0.13) * rush - G.hw * 0.13 * join;
      if (t < 590) {
        c.s = 1 + (m - 1) * a - 0.02 * join; c.x = G.cx + gap; c.y = G.cy; c.rz = 4 * pull * (1 - rush); c.w = flashW * kf(t, 520, 0, 580, 1, E.inQ); c.tg = kf(t, 110, 0, 170, 1, E.lin, 350, 1, E.lin, 410, 0); c.g = kf(t, 425, 0, 580, 1);
        w.o = kf(t, 50, 0, 100, 1); w.s = m * kf(t, 50, 0.7, 170, 1, E.back) - 0.02 * join; w.x = G.cx - gap; w.y = G.cy; w.rz = -c.rz; w.ry = 0; w.w = c.w; w.tg = c.tg; w.g = c.g;
      } else {
        const pop = t - 590; hideFuse(); c.x = G.cx; c.rz = 0; c.tg = 0; const e = Math.exp(-(pop - 110) / 55);
        c.s = pop < 110 ? 0.45 + 0.6 * E.outQ(pop / 110) : 1 + 0.05 * e * Math.cos((pop - 110) / 40);
        c.w = flashW * kf(pop, 0, 1, 45, 0.95, E.lin, 100, 0.4, E.lin, 180, 0); c.g = kf(pop, 0, 1, 240, 0); c.y = G.cy;
        c.sw = clamp((pop - 100) / 185); if (t >= FUSE) { c.s = 1; c.w = c.g = c.sw = 0; }
      }
      b.x = G.cx; b.y = G.cy; b.o = fx.native && flashW === 1 ? 0 : flashW * kf(t, 415, 0, 430, 1, E.lin, 570, 1, E.lin, 620, 0); b.sy = kf(t, 415, 0.2, 470, 1.05, E.outC); b.sx = kf(t, 415, 0.25, 520, 0.55, E.lin, 610, 2.2, E.inQ);
      l.s.o = kf(t, 0, 1, 60, 0, E.lin, 640, 0, E.lin, 700, 1); const k = t - 700; cnt(k < 0 ? 1 : 1 + 0.34 * Math.sin(PI * clamp(k / 170)));
    };
  }
  function hideFuse(): void { for (const t of allTwins()) t.s.o = t.s.w = t.s.g = t.s.tg = 0; }
  function allTwins(): OCard[] { return twins.filter((t): t is OCard => !!t); }

  /* ---------- 4. the next card: this one flies to its slot while the next one is already coming ---------- */
  function next(): void {
    const i = S.i;
    if (rows[i]!.pano && o.hooks.pano && !panoSeen.has(i)) {
      panoSeen.add(i); S.phase = 'pano';
      if (o.hooks.pano(i, () => { S.phase = 'shown'; next(); })) return;
      S.phase = 'shown';
    }
    if (rm) { rmNext(i); return; }
    leaveLight(); if (i >= n - 1) { summary(); return; }
    flyDown(i); reveal(i + 1);
  }
  function leaveLight(): void { if (fx.busy || S.lit || N.tone.s.o! > 0) fadeFx(75); }
  function fadeFx(ms: number): void { // the hole stays where the card was: the light is gone before the card has really moved
    const o0 = N.tone.s.o!, f0 = N.fx.s.o!, m = ms;
    Eng.play({ dur: ms, live: [N.fx, N.scrim], fn: (t) => { const qq = clamp(1 - t / m); N.fx.s.o = f0 * qq * qq * qq; N.scrim.s.o = f0 * (1 - t / ms); if (!fx.native) N.tone.s.o = o0 * (1 - t / ms); }, at: [[ms * 0.5, () => { lit(false); }]], done: () => { fx.stop(); N.fx.s.o = N.scrim.s.o = 1; } });
  }
  function flyDown(i: number): void {
    const c = cards[i]!, s = c.s, x1 = G.slot[i]!, d = x1 < G.cx - 5 ? -1 : 1, bx = G.cx + d * G.W * 0.4, by = G.cy + G.hh * 0.2, l = labs[i]!; cue('fly', rows[i]!.r); c.el.style.zIndex = '25';
    Eng.play({
      dur: FLY, live: [c, l], fn: (t) => {
        const p = clamp(t / 250), z = t - 250;
        let e = p < 0.5 ? 2.2 * p * p : 1 - 1.8 * Math.pow(1 - p, 2.0); e = clamp(e); const qq = 1 - e;
        s.x = qq * qq * G.cx + 2 * qq * e * bx + e * e * x1; s.y = qq * qq * G.cy + 2 * qq * e * by + e * e * G.ty;
        s.s = 1 + (G.sT - 1) * E.ioS(clamp(t / 235)); s.rz = d * 15 * Math.sin(PI * e) * (1 - 0.3 * e); s.ry = 0; s.w = s.g = s.sw = 0;
        if (z > 0) s.s = G.sT * (1 + 0.13 * Math.sin(PI * clamp(z / 80)));
        if (t >= FLY) slotPose(s, i);
        l.s.o = kf(t, 0, 1, 60, 0); N.hintN.s.o = Math.min(N.hintN.s.o!, l.s.o);
      }, at: [[250, () => { c.el.style.zIndex = '5'; }]],
    });
  }

  /* ---------- 5. the summary: the five spring into the fan, the best one in the middle ---------- */
  function summary(all = false): void {
    S.phase = 'toSum'; S.fan = fanOrder(rows.map((r) => r.r)); S.queued = false; setHit(false); skip.style.visibility = 'hidden';
    const f = S.fan, a = cards, from: Pose[] = a.map((c) => ({ ...c.s })), hid: boolean[] = a.map(() => false), l = labs.map((x) => x.s.o!), best = rows[f.best]!.r, seq: number[] = [], tr = N.tray.s.o!, hn = N.hintN.s.o!;
    let white = 1;
    a.forEach((c, i) => {
      setTag(c, rows[i]!.fanTag, rows[i]!.fanTag === 'New');
      if (from[i]!.o! < 0.05 || i > S.i) { from[i] = { x: G.cx, y: G.low, s: G.sS, ry: 180, rz: 0, o: 0, w: 0, g: 0, sw: 0, tg: 0 }; hid[i] = true; }
      c.el.style.zIndex = String(20 - Math.abs(f.pos[i]!) * 2); c.q!.tag.style.marginLeft = `${-80 + (Math.abs(f.pos[i]!) === 1 ? f.pos[i]! * 62 : 0)}px`; seq.push(i);
    });
    seq.sort((x, y) => Number(y === f.best) - Number(x === f.best) || f.pos[x]! - f.pos[y]!);
    const to: Pose = {}, hitAt = rm ? 0 : 430; hideFuse(); hide(N.blade); cue('summary');
    if (rm) { rmSummary(); return; }
    Eng.play({
      dur: SUM, live: [...a, N.sum],
      at: [[hitAt, (qq) => { if (qq) return; white = all && ri(best) > 1 ? flashWhite(flash(), 0.9) : 0; fanPose(to, f.best); cue('best', best); if (all) fx.burst(best, rect(to.x!, to.y!, to.s!)); }]],
      fn: (t) => {
        N.tray.s.o = tr * kf(t, 0, 1, 120, 0); N.hintN.s.o = hn * kf(t, 0, 1, 80, 0); N.deck.s.o = Math.min(N.deck.s.o!, kf(t, 0, 1, 120, 0)); if (!fx.native) N.tone.s.o = Math.min(N.tone.s.o!, kf(t, 0, 1, 120, 0));
        labs.forEach((x, i) => { x.s.o = l[i]! * kf(t, 0, 1, 70, 0); });
        seq.forEach((i, k) => {
          const s = a[i]!.s, oo = from[i]!, v = t - k * 42, b = i === f.best; fanPose(to, i);
          const p = v <= 0 ? 0 : v >= 660 ? 1 : spFan(v);
          const lin = clamp(v / 300);
          s.x = oo.x! + (to.x! - oo.x!) * p; s.y = oo.y! + (to.y! - oo.y!) * p - 30 * Math.sin(PI * lin) * (hid[i] ? 1 : 0.6); s.s = oo.s! + (to.s! - oo.s!) * p;
          s.rz = oo.rz! + (to.rz! - oo.rz!) * p; s.ry = (oo.ry! % 360) * (1 - E.outC(clamp(v / 330))); s.o = hid[i] ? kf(v, 0, 0, 30, 1) : 1; s.w = oo.w! * (1 - lin); s.g = oo.g! * (1 - lin); s.tg = kf(t, 420 + k * 25, 0, 500 + k * 25, 1); s.sw = 0;
          if (b) { const z = t - hitAt; if (z >= 0) { s.w = Math.max(s.w, white * kf(z, 0, 0.3, 25, 0.9, E.lin, 90, 0.4, E.lin, 170, 0)); s.g = Math.max(s.g, (white ? 1 : 0.7) * kf(z, 0, 0.2, 40, 1, E.lin, 340, 0, E.outQ)); s.sw = clamp((z - 70) / 300); } }
        });
        N.sum.s.o = kf(t, 330, 0, 520, 1);
      },
      done: () => { toSummary(); },
    });
    if (all && (fx.busy || S.lit || N.fx.s.o! < 1)) fadeFx(90);
  }
  function toSummary(): void {
    S.phase = 'summary'; sum.classList.add('on'); sum.inert = false;
    say(sum.querySelector('h2')?.textContent ?? '');
    sum.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
    o.hooks.onSummary();
  }
  function revealAll(): void {
    if (S.phase === 'summary' || S.phase === 'toSum' || S.phase === 'load' || S.phase === 'out' || S.phase === 'pano') return;
    if (S.phase === 'pack' || S.phase === 'cut') { N.main.el.style.pointerEvents = 'none'; N.main.el.tabIndex = -1; }
    const early = S.i < 0; Eng.clear(); cue('all');
    if (early) { const f = [N.top, N.main, N.halo, N.shadow, N.cut, N.mouth, N.hintP], oo = f.map((x) => x.s.o!); lights(); Eng.play({ dur: 110, live: f, fn: (t) => { f.forEach((x, k) => { x.s.o = oo[k]! * (1 - t / 110); }); } }); }
    else N.room.s.o = 1;
    room(true); summary(true);
  }
  function leave(then: string): void {
    if (S.phase !== 'summary') return; S.phase = 'out'; sum.classList.remove('on'); sum.inert = true; cue('leave');
    const a = cards.map((c) => ({ x: c.s.x!, y: c.s.y!, s: c.s.s!, rz: c.s.rz! })), r0 = rm;
    Eng.play({
      dur: 420, live: cards, fn: (t) => {
        cards.forEach((c, i) => { const p = E.inQ(clamp((t - Math.abs(S.fan!.pos[i]!) * 22) / 260)), oo = a[i]!; if (!r0) { c.s.x = oo.x + (G.cx - oo.x) * p; c.s.y = oo.y + (G.H + 60 - oo.y) * p; c.s.s = oo.s * (1 - 0.6 * p); c.s.rz = oo.rz * (1 - p); } c.s.tg = 1 - clamp(t / 80); c.s.o = kf(t, r0 ? 0 : 230, 1, r0 ? 200 : 340, 0); });
        N.sum.s.o = kf(t, 0, 1, 120, 0);
      }, done: () => { o.hooks.onLeave(then); },
    });
  }
  function arrive(): void {
    const m = [N.top, N.main], h = N.halo.s.o!;
    if (rm) { for (const x of m) x.s.o = 0; Eng.play({ dur: RM, fn: (t) => { for (const x of m) x.s.o = t / RM; } }); return; }
    Eng.play({ dur: 520, live: m, fn: (t) => { const p = t >= 520 ? 1 : spLand(t); for (const x of m) { x.s.y = G.py - G.H * 0.5 * (1 - p); x.s.rz = -7 * (1 - p); x.s.o = clamp(t / 60); } N.shadow.s.o = clamp((t - 120) / 160); N.halo.s.o = h * clamp((t - 200) / 200); N.hintP.s.o = clamp((t - 250) / 150); } });
  }

  /* ---------- reduced motion: 200 ms fades only, nothing travels, no light ---------- */
  function fade(out: (ONode | OCard)[], inn: (ONode | OCard)[], done: ((f: boolean) => void) | null): void { const oo = out.map((x) => x.s.o!); Eng.play({ dur: RM, live: [...out, ...inn], fn: (t) => { const p = t / RM; out.forEach((x, k) => { x.s.o = oo[k]! * (1 - p); }); for (const x of inn) x.s.o = p; }, ...(done ? { done } : {}) }); }
  function rmReveal(i: number): void {
    const c = cards[i]!, r = rows[i]!; c.s = { x: G.cx, y: G.cy, s: 1, ry: 0, rz: 0, o: 0, w: 0, g: 0, sw: 0, tg: 0 }; labs[i]!.s.sx = labs[i]!.s.sy = 1; labs[i]!.s.y = 0; if (labs[i]!.cnt && r.count) labs[i]!.cnt!.textContent = `x${r.count.after}`;
    N.hintN.s.o = 0; fade([], [c, labs[i]!, N.hintN], (f) => { shown(i, f); });
  }
  function rmNext(i: number): void {
    if (i >= n - 1) { summary(); return; } S.phase = 'reveal';
    const c = cards[i]!; fade([c, labs[i]!], [], () => { slotPose(c.s, i); c.s.o = 0; }); reveal(i + 1);
    Eng.play({ dur: RM * 2, fn: (t) => { if (t >= RM) { slotPose(c.s, i); c.s.o = (t - RM) / RM; } } });
  }
  function rmSummary(): void {
    const oo = cards.map((c) => c.s.o!), out: (ONode | OCard)[] = [N.tray, N.hintN, ...labs]; hide(N.deck);
    fade(out, [], null);
    Eng.play({ dur: RM * 2, fn: (t) => { cards.forEach((c, i) => { if (t < RM) c.s.o = oo[i]! * (1 - t / RM); else { fanPose(c.s, i); c.s.o = (t - RM) / RM; } }); N.sum.s.o = clamp((t - RM) / RM); }, done: () => { toSummary(); } });
  }

  /* ---------- input: a tap is never lost ---------- */
  function tap(): void {
    switch (S.phase) {
      case 'pack': autoRip(); break;
      case 'cut': Eng.skip(30); break;
      case 'fan': Eng.skip(70); break;
      case 'reveal': S.queued = true; Eng.skip(100); break;
      case 'shown': next(); break;
      case 'toSum': Eng.skip(90); break;
      default: break; // dwell: the tap that jumped is already going to act
    }
  }
  let drag: { x: number; id: number } | null = null;
  function bind(): void {
    const pk = N.main.el;
    on(phone, 'pointerdown', (ev) => {
      const e = ev as PointerEvent;
      if ((e.target as Element).closest('button:not(.hit),a,select,.sum')) return;
      if (e.button) return;
      if (S.phase === 'pack') { if (!pk.contains(e.target as Node)) return; drag = { x: e.clientX, id: e.pointerId }; try { pk.setPointerCapture(e.pointerId); } catch { /* ok */ } return; }
      tap();
    });
    on(phone, 'pointermove', (ev) => {
      const e = ev as PointerEvent;
      if (!drag || S.phase !== 'pack' || rm) return; const dx = e.clientX - drag.x; if (Math.abs(dx) < 5) return;
      S.dir = dx < 0 ? -1 : 1; cutTo(Math.min(1, Math.abs(dx) / (G.pw * 0.75))); if (!Eng.raf) Eng.play({ dur: 1 });
      if (S.prog >= 0.7) { drag = null; S.phase = 'cut'; cue('rip'); cutTo(1); tear(); }
    });
    const up = (): void => { if (!drag) return; drag = null; if (S.phase === 'pack') autoRip(); };
    on(phone, 'pointerup', up); on(phone, 'pointercancel', up);
    on(pk, 'keydown', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) { S.keys = true; tap(); } } });
    on(hit, 'keydown', (ev) => { const e = ev as KeyboardEvent; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) tap(); } });
    on(hit, 'click', (ev) => { if ((ev as MouseEvent).detail === 0) tap(); }); // screen readers send a click with no pointer
    on(pk, 'click', (ev) => { if ((ev as MouseEvent).detail === 0 && S.phase === 'pack') tap(); });
    on(skip, 'click', revealAll);
    let rs: ReturnType<typeof setTimeout> | undefined;
    on(window, 'resize', () => {
      clearTimeout(rs); rs = setTimeout(() => {
        if (S.phase === 'load' || (phone.clientWidth === G.W && phone.clientHeight === G.H && S.phase !== 'pack')) { const r = phone.getBoundingClientRect(); G.ox = r.left; G.oy = r.top; if (!fx.busy) fx.resize(); return; }
        if (S.phase !== 'pack' && S.phase !== 'summary' && S.phase !== 'shown' && S.phase !== 'pano') { S.queued = false; Eng.flush(); }
        fx.stop(); lit(false); layout(); poseRest(); if (S.phase === 'summary') for (const l of labs) hide(l); Eng.wake();
      }, 120);
    });
    off.push(() => clearTimeout(rs));
  }

  /* ---------- start ---------- */
  for (const id of RARITIES) glow[id] = glowImg(id === 'C' ? '#FFFFFF' : TONES[id]);
  buildStatic(); fx.resize(); bind(); deal();
  hintPack.innerHTML = o.packHint;
  // one hidden frame of every face so the first throw does not pay for the upload
  for (const c of cards) { c.el.style.visibility = 'visible'; c.el.style.opacity = '0.004'; }
  let raf0 = requestAnimationFrame(() => { raf0 = requestAnimationFrame(() => { raf0 = 0; for (const c of cards) if (c.s.o === 0) c.p.o = -1; arrive(); phone.dataset.ready = '1'; }); });
  const api = { get S() { return S; }, get G() { return G; }, get cards() { return cards; }, fx, Eng, T, tap, revealAll, flashes: () => flashes };
  (phone as unknown as { __o4?: unknown }).__o4 = api;

  return {
    tap, revealAll, leave,
    setReduced(v: boolean) { rm = v; },
    destroy() {
      if (raf0) cancelAnimationFrame(raf0);
      for (const f of off) f(); off.length = 0;
      Eng.destroy();
      try { fx.stop(); (fx.destroy ?? fx.stop).call(fx); } catch { /* the light is gone already */ }
      for (const c of [...cards, ...allTwins()]) c.el.remove();
      for (const l of labs) l.el.remove();
      for (const x of [N.shadow, N.halo, N.main, N.mouth, N.top, N.cut, N.blade]) x?.el.remove();
      N.deck?.el.remove();
      for (const s of slots) s.remove();
      delete (phone as unknown as { __o4?: unknown }).__o4;
    },
  };
}
