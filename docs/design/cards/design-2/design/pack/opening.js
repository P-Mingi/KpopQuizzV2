// KpopCards DESIGN-2, D2: the pack opening. One pack: the tear by finger, the light flood, the cards in ascending rarity with truthful
// tells, one moment per edition (escalating), the copies, the summary. Open 5: one swipe across five packs, a deal, a turn, a summary.
// It talks to the cards only through the card module contract (cardEl, cardBackEl, setLight, ready).
import { createPack } from './pack.js';
import { Fx } from './fx.js';
import { VIBE } from './audio.js';
import { K, later, runTimers, Seq, A, setSpeed, finishAnims, sim, stepSims, endSims, E, clamp, rnd } from './engine.js';
import { EDITION, ONE_IN, SHARDS, ED_COLOR, ED_RGB, rIdx, gemSVG } from './gems.js';

const RATIO = 0.6472;
/** The light of the mouth: neutral for any pack up to Era, warm when the pack holds a Gold, warm turning prismatic for a Full Art. */
const LIGHT = { base: '255,242,228', golden: '255,248,236', UR: '255,206,118', L: '255,206,118' };
/** ms from the moment a card becomes the top card. shown = it can be swiped; dwell = the wait before a tap moves on. */
export const SPEC = {
  C: { charge: 0, flip: 320, hit: 0.5, shown: 470, dwell: 120 },
  U: { charge: 0, flip: 360, hit: 0.5, shown: 550, dwell: 120 },
  R: { charge: 120, flip: 440, hit: 0.5, shown: 700, dwell: 150 },
  SR: { charge: 420, flip: 560, hit: 0.5, shown: 1240, dwell: 400 },
  UR: { charge: 950, flip: 1000, hit: 0.7, shown: 2700, dwell: 650 },
  L: { charge: 1150, flip: 900, hit: 0.58, shown: 3700, dwell: 900 },
};
const PRISM = ['255,120,180', '255,206,110', '130,255,190', '110,196,255', '190,146,255', '255,255,255'];
const COLS = {
  C: ['235,238,245', '201,206,219'], U: ['75,227,163', '190,255,226'], R: ['124,194,255', '210,236,255', '255,255,255'],
  SR: ['190,146,255', '255,150,214', '235,220,255'], UR: ['255,206,96', '255,236,170', '255,170,60'], L: PRISM,
};
const PAPER = ['#FF6FA8', '#FFD166', '#7CF2B0', '#6EC3FF', '#B892FF', '#FFFFFF', '#FF8E5E'];
const ICON = {
  snd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" fill="currentColor"/><path class="w" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path class="x" d="M15.6 9.6l4.8 4.8M20.4 9.6l-4.8 4.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  ff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5l7 5.5-7 5.5zM12.5 6.5l7 5.5-7 5.5z" fill="currentColor"/></svg>',
  binder: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9 3.5v17M12 8h4M12 11.5h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M7.8 7.6L12 3.5l4.2 4.1M5.5 12.5v6.5h13v-6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ord = (n) => (n === 1 ? 'first' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

export class Opening {
  constructor(root, { M, audio, assetBase, onExit, onEvent } = {}) {
    this.root = root; this.M = M; this.au = audio; this.assetBase = assetBase; this.onExit = onExit || (() => {}); this.onEvent = onEvent || (() => {});
    this.seq = new Seq(); this.tilt = { x: 0, y: 0, tx: 0, ty: 0, src: 'idle' }; this.events = [];
    this.build();
    this.fx = new Fx(this.q('.fxc'));
    this.layout();
    addEventListener('resize', () => { this.layout(); this.fx.resize(); this.opRect = null; });
    this.bindInput();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }
  q(s) { return this.root.querySelector(s); }
  emit(name) { const e = { name, t: Math.round(K.t), wall: Math.round(performance.now()) }; this.events.push(e); this.onEvent(e); }
  get rm() { return (this.op && this.op.classList.contains('rm')) || document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /* ================================================================== DOM */
  build() {
    this.root.innerHTML = `
<div class="op">
  <div class="room"><i class="r-base"></i><i class="r-spot"></i><i class="r-floor"></i><i class="r-tone"></i><i class="r-tone"></i><i class="r-warm"></i><i class="r-dim"></i></div>
  <div class="world"><i class="w-photo"></i><i class="w-shade"></i><i class="w-beam a"></i><i class="w-beam c"></i></div>
  <i class="flash"></i>
  <div class="cam">
    <div class="rays"><i></i></div>
    <div class="beams"><i class="bm l"></i><i class="bm r"></i></div>
    <i class="ring"></i>
    <i class="slit"></i>
    <div class="packzone"></div>
    <div class="pile"></div>
  </div>
  <canvas class="fxc" aria-hidden="true"></canvas>
  <div class="fa-name" aria-hidden="true"><b></b><span></span></div>
  <div class="line"></div>
  <p class="hint"></p>
  <div class="tray"></div>
  <div class="sum"></div>
  <div class="multi"></div>
  <div class="hud">
    <button class="hbtn snd" type="button" aria-label="Sound" aria-pressed="false">${ICON.snd}</button>
    <div class="shards" aria-label="Shards from this opening">${gemSVG('R', 'gem')}<b>0</b><span>shards</span></div>
    <button class="hbtn all" type="button">Reveal all</button>
  </div>
  <button class="hold ffbtn" type="button">${ICON.ff}<span>Hold to speed up</span></button>
  <p class="sr-only" aria-live="polite"></p>
</div>`;
    this.op = this.q('.op');
    this.cam = this.q('.cam'); this.packzone = this.q('.packzone'); this.pileEl = this.q('.pile');
    this.lineEl = this.q('.line'); this.hintEl = this.q('.hint'); this.trayEl = this.q('.tray'); this.sumEl = this.q('.sum'); this.multiEl = this.q('.multi');
    this.flashEl = this.q('.flash'); this.raysEl = this.q('.rays'); this.ringEl = this.q('.ring'); this.slitEl = this.q('.slit');
    this.worldEl = this.q('.world'); this.faName = this.q('.fa-name'); this.shardEl = this.q('.shards'); this.live = this.q('.sr-only');
    this.tones = [...this.root.querySelectorAll('.r-tone')]; this.toneK = 0;
    this.q('.snd').addEventListener('click', (e) => { e.stopPropagation(); this.setSound(!this.au.on); });
    this.q('.all').addEventListener('click', (e) => { e.stopPropagation(); this.revealAll(); });
    const hold = this.q('.ffbtn');
    const on = (e) => { e.stopPropagation(); e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.ff(true); };
    const off = (e) => { e.stopPropagation(); this.ff(false); };
    hold.addEventListener('pointerdown', on); hold.addEventListener('pointerup', off); hold.addEventListener('pointercancel', off); hold.addEventListener('lostpointercapture', off);
    for (const b of this.root.querySelectorAll('.hud, .ffbtn')) b.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  setSound(on) {
    this.au.enable(on); const b = this.q('.snd'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  }
  ff(on) { this.q('.ffbtn').classList.toggle('on', on); setSpeed((on ? 3 : 1)); this.speedFF = on; }
  layout() {
    const vw = this.root.clientWidth || innerWidth, vh = this.root.clientHeight || innerHeight;
    const col = Math.min(vw, 430), cx = vw / 2;
    const cardW = Math.round(Math.min(287, col * 0.74, (vh - 400) * 0.647));
    const cardH = Math.round(cardW / RATIO);
    const packW = Math.round(Math.min(244, col * 0.62, (vh - 380) * 0.6));
    const packH = Math.round(packW / 0.6);
    const cardTop = Math.max(100, Math.round(vh * 0.152));
    const g = { vw, vh, col, cx, cardW, cardH, packW, packH, cardCY: cardTop + cardH / 2, packCY: Math.round(vh * 0.462), lineY: cardTop + cardH + 26 };
    this.g = g;
    const s = this.op.style;
    for (const [k, v] of Object.entries({ vw, vh, col, cx, cardW, cardH, packW, packH, cardCY: g.cardCY, packCY: g.packCY, lineY: g.lineY })) s.setProperty(`--${k}`, `${v}px`);
    s.setProperty('--floorY', `${Math.round(g.packCY + packH / 2 + 30)}px`);
  }

  /* ================================================================== the loop: clock, tilt, pack, live card, particles */
  loop(now) {
    const dt = Math.min(64, now - this.last); this.last = now;
    const sdt = dt * K.speed; K.t += sdt;
    runTimers(); stepSims(sdt / 1000);
    this.updateMasks();
    const T = this.tilt, red = this.rm;
    if (T.src === 'idle' && !red) { const t = performance.now() / 1000; T.tx = Math.sin(t * 0.55) * 0.38; T.ty = Math.cos(t * 0.43) * 0.22; }
    if (red) { T.tx = 0; T.ty = 0; }
    const k = 1 - Math.exp(-dt * 0.007); T.x += (T.tx - T.x) * k; T.y += (T.ty - T.y) * k;
    if (this.pack && this.packLive) {
      const calm = this.phase === 'tearing' || this.phase === 'flood' ? 0.25 : 1;
      this.pack.pose(T.x, T.y, K.t, calm, red);
      if (!red) this.pack.light(T.x * 1.1, T.y * 1.1);
    }
    if (this.multiPacks && !red) for (const [i, p] of this.multiPacks.entries()) { if (!p.done) { p.pk.pose(T.x * 0.6, T.y * 0.6, K.t + i * 700, 1); p.pk.light(T.x, T.y); } }
    const live = this.dragging ? null : this.phase === 'reveal' && this.shown ? this.front(this.cur) : this.phase === 'summary' ? this.heldEl : null;
    if (live && !red) this.M.setLight(live, T.x * 0.9, T.y * 0.9, 1);
    this.fx.tick((dt * K.speed) / 1000, T.x, T.y);
    requestAnimationFrame((t) => this.loop(t));
  }

  /** Particle keep-out (C1 fix 1): the rect of every face on screen, read from the live element (lift, tremble, camera and drag
   *  included), minus a thin frame band; for a Full Art also the column above the card (the typed name, no confetti there). */
  updateMasks() {
    const list = this.maskEls || []; if (!list.length) { this.fx.masks = []; return; }
    const o = this.opRect || (this.opRect = this.op.getBoundingClientRect()); const ms = [];
    const flat = [];
    for (const m of list) { if (m.all) for (const e of this.root.querySelectorAll(m.all)) flat.push({ el: e, inset: m.inset }); else flat.push(m); }
    for (const m of flat) {
      const b = m.rect || (m.el && m.el.isConnected ? m.el.getBoundingClientRect() : null); if (!b || !b.width) continue;
      const ins = b.width * (m.inset ?? 0.03), x = b.left - o.left, y = b.top - o.top;
      ms.push({ x: x + ins - 1, y: y + ins - 1, w: b.width - 2 * ins + 2, h: b.height - 2 * ins + 2, r: 0 });
      if (m.above) ms.push({ x, y: 0, w: b.width, h: y + ins });
    }
    this.fx.masks = ms;
  }
  /** the card's current rect in stage coordinates (for emitting from its edge) */
  cardRect(i) {
    const el = this.rcs[i] && this.rcs[i].querySelector('.rc-lift'); const o = this.opRect || (this.opRect = this.op.getBoundingClientRect());
    const b = el ? el.getBoundingClientRect() : { left: this.g.cx - this.g.cardW / 2 + o.left, top: this.g.cardCY - this.g.cardH / 2 + o.top, width: this.g.cardW, height: this.g.cardH };
    return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height };
  }
  rectOf(el) { const o = this.opRect || (this.opRect = this.op.getBoundingClientRect()); const b = el.getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height }; }

  /* ================================================================== start */
  async start(sc) {
    this.reset();
    this.sc = sc; this.multi = !!sc.multi;
    this.shards = sc.shards ?? 0; this.updateShards(true);
    this.emit('start');
    if (this.multi) return this.startMulti(sc);
    // the reveal order: ascending rarity, draw order kept within a rarity, so the best card is always last
    this.cards = sc.cards.map((c, i) => ({ ...c, draw: i })).sort((a, b) => rIdx(a.rarity) - rIdx(b.rarity) || a.draw - b.draw);
    this.best = this.cards[this.cards.length - 1].rarity;
    this.tell = rIdx(this.best) >= 4;
    this.prewarm();
    this.golden = !!sc.golden;
    this.buildPack();
    this.buildPile();
    this.phase = 'stage';
    await this.M.ready(this.root);
    if (this.dead) return;
    this.arrive(sc.arrive);
    this.prebuildIdle();
    this.emit('stage');
  }
  reset() {
    this.seq.cancel(); endSims(); finishAnims(); K.timers.forEach((e) => (e.dead = true)); K.timers = [];
    this.fx.clear(); this.fx.clearMotes(); this.fx.slow = 1; this.fx.off = this.rm;
    this.packzone.innerHTML = ''; this.pileEl.innerHTML = ''; this.trayEl.innerHTML = ''; this.lineEl.innerHTML = ''; this.sumEl.innerHTML = ''; this.multiEl.innerHTML = '';
    this.sumEl.classList.remove('on'); this.multiEl.classList.remove('on'); this.op.classList.remove('summary', 'is-multi', 'fa');
    this.lineEl.className = 'line'; this.faName.getAnimations({ subtree: true }).forEach((a) => a.cancel()); this.faName.classList.remove('on'); this.worldEl.classList.remove('on'); delete this.worldEl.dataset.num; this.raysEl.className = 'rays';
    for (const t of this.tones) t.style.opacity = '0';
    for (const n of [this.q('.r-warm'), this.q('.r-dim'), this.flashEl, this.worldEl, this.raysEl]) { n.getAnimations().forEach((a) => a.cancel()); n.style.opacity = '0'; }
    this.cam.getAnimations().forEach((a) => a.cancel()); this.cam.style.transform = '';
    this.q('.hud .all').hidden = false; this.q('.ffbtn').hidden = false;
    this.pack = null; this.packLive = false; this.rcs = []; this.cur = -1; this.shown = false; this.buffered = false; this.multiPacks = null; this.heldEl = null; this.done = false;
    this.revealedAll = false; this.events = []; this.maskEls = []; this.fx.masks = []; this.pre = null; this.preReady = null; this.pilePainted = false; this.gen = (this.gen || 0) + 1;
    setSpeed(1);
    this.fx.off = this.rm;
    if (!this.rm) this.fx.motes(Math.round((this.g.vw * this.g.vh) / 16000), ['255,236,214', '220,226,255']);
  }
  /** paint the light sprites and the Full Art world before they are needed, so the hit frame does no canvas work */
  prewarm() {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
    idle(() => { raySprite('white'); raySprite('warm'); raySprite('prism'); beamSprite('255,170,220'); beamSprite('150,215,255'); });
    for (const c of this.cards || []) if (c.rarity === 'L' && c.file) worldImage(new URL(c.file, this.assetBase).href, c.stem);
  }
  hint(bold, rest = '') { this.hintEl.innerHTML = bold || rest ? `${bold ? `<b>${esc(bold)}</b> ` : ''}${esc(rest)}` : ''; }
  say(text) { this.live.textContent = text; }

  /* ================================================================== the pack */
  buildPack() {
    const g = this.g;
    const pk = createPack({ w: g.packW, kind: this.golden ? 'golden' : 'regular', theme: this.sc.theme || 'all', lot: this.sc.lot || 'A', refl: true });
    pk.el.style.left = `${g.cx - pk.W / 2}px`; pk.el.style.top = `${g.packCY - pk.H / 2}px`;
    this.packzone.appendChild(pk.el);
    // three of the cards' own backs wait inside the mouth
    const bw = Math.round(pk.W * 0.84);
    for (let i = 0; i < 3; i++) { const b = this.M.cardBackEl({ w: bw }); b.style.transform = `translate(${(i - 1) * 1.2}px,${-i * 2}px)`; pk.parts.emerge.appendChild(b); }
    this.pack = pk; this.packLive = true;
    pk.setLightColor(this.tell ? LIGHT.UR : this.golden ? LIGHT.golden : LIGHT.base);
  }
  arrive(kind) {
    const pk = this.pack, rm = this.rm;
    if (rm) { A(pk.el, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 }); }
    else if (kind === 'drop') {
      A(pk.el, [{ transform: `translate3d(0,${-this.g.vh * 0.9}px,0) rotate(-9deg)`, offset: 0, easing: E.in }, { transform: 'translate3d(0,0,0) rotate(0deg) scale(1.04,.95)', offset: 0.62, easing: E.s45 }, { transform: 'none', offset: 1 }], { dur: 900 });
      later(560, () => { this.au.land(); this.au.vib(VIBE.land); this.fx.dust(this.g.cx, this.g.packCY + pk.H / 2, 18, { r: pk.W * 0.5 }); });
    } else {
      A(pk.el, [{ opacity: 0, transform: 'translate3d(0,26px,0) scale(.96)' }, { opacity: 1, transform: 'none' }], { dur: 620, ease: E.out });
    }
    if (this.golden) this.hintEl.innerHTML = '<b>Golden pack:</b> card 5 is Holo or better<br>Swipe across the top to open, or tap';
    else this.hint('Swipe across the top', 'to open, or tap');
    if (this.tell) {
      // the tell: light leaks through the two notches and along the seam (truth: this pack holds a Gold or better)
      later(rm ? 0 : 700, () => {
        if (this.phase !== 'stage') return;
        if (rm) pk.leak(0.85);
        else this.leakAnim = A(pk.parts.leak, [{ opacity: 0.3 }, { opacity: 0.95 }, { opacity: 0.3 }], { dur: 2400, iter: Infinity, ease: 'ease-in-out' });
        this.au.vib(VIBE.leak);
        this.hint('Something shines inside', 'swipe the top to open');
        this.emit('tell:leak');
      });
    }
  }

  /* ================================================================== input */
  bindInput() {
    const op = this.op;
    let P = null;
    op.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      // buttons (summary, HUD) keep their own click: the stage must not capture their pointer
      if (e.target.closest && e.target.closest('button, a')) return;
      const r = op.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      P = { id: e.pointerId, x0: x, y0: y, x, y, t0: performance.now(), lt: performance.now(), lx: x, vx: 0, vy: 0, mode: null, edge: x < 20 || x > r.width - 20, holdT: null };
      if (this.phase === 'stage' && !this.rm) P.holdT = setTimeout(() => { if (P && !P.mode) { P.mode = 'hold'; this.holdTear(true); } }, 240);
      if (e.pointerType === 'mouse') this.tilt.src = 'mouse';
      try { op.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    });
    op.addEventListener('pointermove', (e) => {
      const r = op.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (e.pointerType === 'mouse' && !P) { this.tilt.src = 'mouse'; this.tilt.tx = clamp((x / r.width) * 2 - 1, -1, 1); this.tilt.ty = clamp((y / r.height) * 2 - 1, -1, 1); }
      if (!P || P.id !== e.pointerId) return;
      const now = performance.now(), dtm = Math.max(1, now - P.lt);
      P.vx = P.vx * 0.6 + ((x - P.x) / dtm) * 0.4; P.vy = P.vy * 0.6 + ((y - P.y) / dtm) * 0.4; P.x = x; P.y = y; P.lt = now;
      const dx = x - P.x0, dy = y - P.y0;
      if (!P.mode) {
        if (Math.hypot(dx, dy) < 8) return;
        clearTimeout(P.holdT);
        if (P.edge) { P.mode = 'none'; return; }
        if (this.phase === 'stage' || this.phase === 'tearing') {
          if (Math.abs(dx) > 0.9 * Math.abs(dy)) { P.mode = 'tear'; P.dir = dx > 0 ? 1 : -1; P.p0 = this.pack.tear; this.beginTear(P.dir); }
          else if (Math.abs(dy) > 14) P.mode = 'none';
        } else if (this.phase === 'multi-stage') { P.mode = 'multi'; }
        else if (this.phase === 'reveal') {
          if (!this.shown) { this.jump(); }
          if (this.shown) { P.mode = 'card'; this.dragStart(); } else P.mode = 'none';
        } else P.mode = 'none';
      }
      if (P.mode === 'tear') this.moveTear(P.p0 + (P.dir * dx) / (0.82 * this.pack.W), Math.abs(P.vx));
      else if (P.mode === 'card') this.dragMove(dx, dy);
      else if (P.mode === 'multi') this.multiSwipe(x);
    });
    const up = (e) => {
      if (!P || P.id !== e.pointerId) return;
      clearTimeout(P.holdT);
      const p = P; P = null;
      if (p.mode === 'hold') { this.holdTear(false); return; }
      if (p.mode === 'tear') { this.endTear(p.vx * p.dir); return; }
      if (p.mode === 'card') { this.dragEnd(p.x - p.x0, p.y - p.y0, p.vx, p.vy); return; }
      if (p.mode === 'multi') { this.multiSwipeEnd(); return; }
      if (!p.mode && performance.now() - p.t0 < 600) this.tap();
    };
    op.addEventListener('pointerup', up); op.addEventListener('pointercancel', up);
    addEventListener('keydown', (e) => {
      if (e.target && e.target.closest && e.target.closest('#panel')) return;
      if (e.key === 'Enter' || e.key === ' ') { if (e.target && e.target.tagName === 'BUTTON' && !e.target.closest('.op')) return; if (e.target && e.target.tagName === 'BUTTON') return; e.preventDefault(); this.tap(); }
      else if (e.key === 'Escape') this.revealAll();
      else if ((e.key === 'f' || e.key === 'F') && !e.repeat) this.ff(true);
    });
    addEventListener('keyup', (e) => { if (e.key === 'f' || e.key === 'F') this.ff(false); });
    addEventListener('deviceorientation', (e) => { if (e.gamma == null || this.tilt.src === 'mouse') return; this.tilt.src = 'gyro'; this.tilt.tx = clamp(e.gamma / 25, -1, 1); this.tilt.ty = clamp((e.beta - 45) / 25, -1, 1); });
  }
  tap() {
    if (this.phase === 'stage' || this.phase === 'tearing') return this.autoTear();
    if (this.phase === 'multi-stage') return this.multiTearAll();
    if (this.phase === 'flood' || this.phase === 'multi-run') return this.jump();
    if (this.phase === 'reveal') {
      const c = this.cards[this.cur];
      if (!this.shown) { this.jump(); if (rIdx(c.rarity) < 3) this.buffered = true; return; }
      return this.tapAdvance();
    }
  }
  /** a tap during an animation finishes it (every pending step in order, every finite animation, every sim) */
  jump() {
    for (let i = 0; i < 6; i++) { const n = this.seq.finish(); endSims(); finishAnims(); if (!n) break; }
    this.fx.slow = 1;
  }

  /* ================================================================== the tear */
  /** C1 fix 10: every face this opening will show (pile, tray, summary fan) is built when the tear starts, then decoded, out of view */
  fanSizes() { const fw = Math.round(Math.min(118, (this.g.col - 48) / 3.3)); return { fw, bw: Math.round(fw * 1.32) }; }
  /** one card's faces (pile, tray, fan); idempotent */
  prebuildOne(i) {
    if (!this.pre || this.pre.done[i]) return; this.pre.done[i] = true;
    const c = this.cards[i], n = this.cards.length, allSame = this.cards.every((q) => q.rarity === this.cards[0].rarity), { fw, bw } = this.fanSizes();
    this.mountFront(i);
    const t = this.M.cardEl({ ...c }, { w: 36 }), f = this.M.cardEl({ ...c }, { w: i === n - 1 && !allSame ? bw : fw, isNew: c.isNew });
    this.pre.tray[i] = t; this.pre.fan[i] = f; this.preHold.append(t, f);
  }
  /** while the pack waits on the stage: one card per idle slice, so no single frame carries the work */
  prebuildIdle() {
    if (this.multi || !this.cards || this.pre) return;
    this.pre = { tray: [], fan: [], done: [] };
    const hold = document.createElement('div'); hold.className = 'prebuilt'; this.op.appendChild(hold); this.preHold = hold;
    const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 30);
    const gen = this.gen = (this.gen || 0) + 1;
    const step = (i) => idle(() => { if (this.gen !== gen || !this.pre) return; this.prebuildOne(i); if (i + 1 < this.cards.length) step(i + 1); else { this.preReady = Promise.all([this.M.ready(hold), this.M.ready(this.pileEl)]).catch(() => null); this.preReady.then(() => this.gen === gen && this.prepaintPile()); } });
    step(0);
  }
  /** at the tear: whatever the idle slices have not built yet is built now (C1 fix 10) */
  prebuild() {
    if (this.multi || !this.cards) return this.preReady;
    if (!this.pre) this.prebuildIdle();
    for (let i = 0; i < this.cards.length; i++) this.prebuildOne(i);
    if (!this.preReady) this.preReady = Promise.all([this.M.ready(this.preHold), this.M.ready(this.pileEl)]).catch(() => null);
    this.prepaintPile();
    return this.preReady;
  }
  /** the pile's first raster happens for two frames while it waits (opacity .01), not on the handoff frame; it then goes back to 0,
   *  because five faces held at .01 under the moving pack cost about 16 fps for the whole tear at 4x */
  prepaintPile() {
    if (this.pilePainted || this.rm || !this.rcs.length) return; this.pilePainted = true;
    const els = this.rcs.filter((el) => el.style.opacity === '0');
    els.forEach((el) => (el.style.opacity = '0.01'));
    requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((el) => { if (el.style.opacity === '0.01') el.style.opacity = '0'; })));
  }
  beginTear(dir) {
    this.prebuild();
    if (this.phase === 'stage') { this.phase = 'tearing'; this.leakAnim && this.leakAnim.cancel(); this.emit('tear:start'); this.hint('', ''); }
    this.tearDir = this.pack.tear > 0 ? this.pack.dir : dir; this.lastTick = Math.floor(this.pack.tear * 8);
    this.au.tearStart();
  }
  moveTear(p, v = 0.5) {
    if (this.rm) { this.completeTear(); return; }
    const pk = this.pack; const np = Math.max(pk.tear, clamp(p, 0, 1)); // paper does not un-tear
    pk.setTear(np, this.tearDir);
    this.au.tearMove(v);
    const tick = Math.floor(np * 8); if (tick > this.lastTick) { this.lastTick = tick; this.au.vib(VIBE.tearTick); }
    // sparks of light at the tear front
    if (Math.random() < 0.8) { const x = this.g.cx - pk.W / 2 + (this.tearDir > 0 ? np : 1 - np) * pk.W, y = this.g.packCY - pk.H / 2 + pk.H * 0.114; this.fx.sparks(x, y, 2, { cols: ['255,255,255', this.tell ? LIGHT.UR : LIGHT.base], speed: 220, spread: 1.1, g: 700, life: [0.3, 0.55], size: [1, 2] }); }
    if (np >= 0.985) this.completeTear();
  }
  endTear(v) {
    this.au.tearStop();
    const p = this.pack.tear;
    if (p >= 0.985) return;
    if (p >= 0.5 && v >= 0.25) return this.autoTear(160);
    if (p > 0) this.hint('Keep tearing', 'or tap to finish');
  }
  holdTear(on) {
    if (!on) { this.holdRun = null; this.au.tearStop(); if (this.pack.tear > 0 && this.pack.tear < 0.985) this.hint('Keep tearing', 'or tap to finish'); return; }
    if (this.phase === 'stage') this.beginTear(1);
    const run = (this.holdRun = {});
    let last = K.t;
    const step = () => {
      if (this.holdRun !== run || this.phase !== 'tearing') return;
      const dt = (K.t - last) / 1000; last = K.t; const p = this.pack.tear;
      this.moveTear(p + (0.75 + 0.9 * p) * dt, 0.5);
      if (this.phase === 'tearing') requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  autoTear(ms) {
    if (this.phase !== 'stage' && this.phase !== 'tearing') return;
    this.prebuild();
    if (this.rm) { this.beginTear(1); this.completeTear(); return; }
    if (this.phase === 'stage') this.beginTear(1);
    const p0 = this.pack.tear, dur = ms ?? Math.max(160, (1 - p0) * 480);
    this.autoSim = sim((t) => { const k = clamp(t / (dur / 1000), 0, 1); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; if (this.phase === 'tearing') this.moveTear(p0 + (1 - p0) * e, 0.7); }, dur / 1000, () => { if (this.phase === 'tearing') this.completeTear(); });
  }
  completeTear() {
    if (this.phase !== 'tearing' && this.phase !== 'stage') return;
    const pk = this.pack, g = this.g, rm = this.rm, dir = this.tearDir || 1;
    this.phase = 'flood'; this.au.tearStop(); pk.setTear(1, dir); this.emit('tear:done');
    this.hint('', '');
    this.au.pop(this.tell); this.au.vib(this.tell ? VIBE.tearTell : VIBE.tear);
    const mouthY = g.packCY - pk.H / 2 + pk.H * 0.114;
    const lc = this.tell ? LIGHT.UR : this.golden ? LIGHT.golden : LIGHT.base;
    if (rm) {
      A(pk.parts.stripsBox, [{ opacity: 1 }, { opacity: 0 }], { dur: 200 });
      this.seq.at(60, () => this.handoff());
      return;
    }
    // the flap flies with physics
    const v = rnd(0.9, 1.12);
    sim((t) => pk.flap(t, dir, v), 0.72, () => pk.flap(0.72, dir, v));
    // the light floods out of the mouth
    const beamT = (sx, sy) => `translate3d(-50%,-100%,0) translateZ(calc(var(--D) / 2 + 2px)) scale(${sx},${sy})`;
    A(pk.parts.beam, [{ opacity: 0, transform: beamT(0.4, 0.15) }, { opacity: 1, transform: beamT(1, 1), offset: 0.28 }, { opacity: 0, transform: beamT(1.05, 1.08) }], { dur: 1250, ease: E.out });
    A(pk.parts.bloom, [{ opacity: 0.95, transform: 'translate3d(-50%,-50%,0) scale(.25)' }, { opacity: 0, transform: 'translate3d(-50%,-50%,0) scale(1.35)' }], { dur: 950, ease: E.out });
    this.rays(this.tell ? 'warm' : 'white', this.tell ? 0.9 : 0.42, this.tell ? 1500 : 1000, mouthY);
    this.fx.sparks(g.cx, mouthY, this.tell ? 46 : 30, { cols: ['255,255,255', lc], speed: this.tell ? 520 : 420, spread: 1.6, g: 520, life: [0.5, 1.1] });
    this.shake(this.tell ? 5 : 3.5, 220);
    if (this.best === 'L') {
      // the tell turns better, never worse: the warm light ripples into a spectrum (a Full Art is inside)
      this.seq.at(380, () => { this.rays('prism', 0.75, 1400, mouthY); this.fx.glints(g.cx, mouthY - 60, 26, { cols: PRISM, r: 140 }); this.au.sparkle('R'); this.emit('tell:prism'); });
    }
    // the cards rise out of the mouth, then the pile takes over and the pack falls away
    A(pk.parts.emerge, [{ opacity: 1, transform: 'translate3d(0,0,0)' }, { opacity: 1, transform: `translate3d(0,${-pk.H * 0.52}px,0)` }], { dur: 620, delay: 120, ease: E.s62 });
    this.seq.at(480, () => this.handoff());
  }
  rays(kind, peak, dur, y) {
    const r = this.raysEl; r.className = `rays on ${kind}`;
    r.firstElementChild.style.backgroundImage = `url(${raySprite(/prism/.test(kind) ? 'prism' : /white/.test(kind) ? 'white' : 'warm')})`; r.style.top = `${y ?? this.g.cardCY}px`;
    A(r, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: peak, transform: 'translate(-50%,-50%) scale(1)', offset: 0.3 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.1)' }], { dur, ease: E.ease });
  }
  shake(px, ms) {
    if (this.rm) return;
    const f = []; const n = 7; for (let i = 0; i <= n; i++) { const k = 1 - i / n; f.push({ transform: i === n ? 'none' : `translate3d(${(rnd(-1, 1) * px * k).toFixed(1)}px,${(rnd(-1, 1) * px * k).toFixed(1)}px,0)` }); }
    A(this.q('.op > .cam'), f, { dur: ms, comp: 'add' });
  }
  flash(peak, ms) { if (this.rm) return; A(this.flashEl, [{ opacity: peak }, { opacity: 0 }], { dur: ms, ease: 'ease-out' }); }

  /* ================================================================== the pile */
  pileT(d) { return d <= 0 ? 'translate3d(0,0,0)' : `translate3d(${(d * 1.4).toFixed(1)}px,${(d * 8).toFixed(1)}px,0) rotate(${((d % 2 ? 1 : -1) * 0.9 * d).toFixed(2)}deg) scale(${(1 - 0.011 * d).toFixed(3)})`; }
  buildPile() {
    const g = this.g, n = this.cards.length;
    this.rcs = this.cards.map((c, i) => {
      const r = c.rarity, el = document.createElement('div');
      el.className = `rc r-${r}${rIdx(r) >= 2 ? ' foil' : ''}`;
      el.style.cssText = `left:${g.cx - g.cardW / 2}px;top:${g.cardCY - g.cardH / 2}px;width:${g.cardW}px;height:${g.cardH}px;z-index:${n - i};--ec:${ED_COLOR[r]};--er:${ED_RGB[r]}`;
      el.innerHTML = `<i class="rc-glint"><i></i></i><div class="rc-lift"><div class="rc-flip"><i class="rc-edge"></i><div class="rc-face back"></div><div class="rc-face front"></div></div><i class="rc-shine"></i><i class="rc-sweep"><i></i></i></div>`;
      const tell = rIdx(r) >= 3 ? r : null;
      el.querySelector('.back').appendChild(this.M.cardBackEl({ w: g.cardW, tell: null }));
      el.kcTell = tell;
      el.style.transform = this.pileT(i);
      el.style.opacity = '0';
      this.pileEl.appendChild(el);
      return el;
    });
  }
  front(i) { const el = this.rcs[i]; return el && el.querySelector('.front > *'); }
  mountFront(i) {
    const el = this.rcs[i]; if (!el || el.kcFront) return; el.kcFront = true;
    const c = this.cards[i];
    const f = this.M.cardEl({ ...c }, { w: this.g.cardW, live: false, isNew: c.isNew, owned: true });
    el.querySelector('.front').appendChild(f);
    // lit at mount, while the pack waits: the face's first lit raster then never lands on a moment. Measured A/B at 4x, dpr 2: lighting
    // Gold and Full Art at "shown" or after the hit gives one 100 to 183 ms frame there; lighting at mount costs ~7 fps of software
    // compositing during the Full Art moment instead (no long frame), a cost a GPU compositor does not pay
    if (!this.rm) this.M.setLight(f, 0, 0, 1);
    if (!c.isNew && c.file) photoColors(new URL(c.file, this.assetBase).href).then((cols) => (el.kcCols = cols));
  }
  handoff() {
    const pk = this.pack, g = this.g, rm = this.rm;
    if (!pk) return;
    // the pile appears where the rising backs are, then settles at the centre (FLIP)
    const em = pk.parts.emerge.getBoundingClientRect(), op = this.op.getBoundingClientRect();
    const s = em.width / g.cardW, ex = em.left - op.left + em.width / 2 - g.cx, ey = em.top - op.top + (g.cardH * s) / 2 - g.cardCY;
    this.mountFront(0); if (this.rcs[1]) this.mountFront(1);
    this.rcs.forEach((el, i) => {
      el.style.opacity = '1';
      if (rm) { A(el, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 }); return; }
      A(el, [{ transform: `translate3d(${ex.toFixed(1)}px,${ey.toFixed(1)}px,0) scale(${s.toFixed(3)})` }, { transform: this.pileT(i) }], { dur: 640, delay: i * 18, ease: E.s62 });
    });
    pk.parts.emerge.style.visibility = 'hidden';
    if (rm) A(pk.el, [{ opacity: 1 }, { opacity: 0 }], { dur: 200 });
    else A(pk.el, [{ transform: 'none', opacity: 1 }, { transform: `translate3d(${(this.tearDir || 1) * 14}px,${g.vh * 0.5}px,0) rotate(${(this.tearDir || 1) * 9}deg) scale(.88)`, opacity: 0 }], { dur: 640, ease: E.in });
    this.seq.at(rm ? 200 : 300, () => this.stackTells());
    this.seq.at(rm ? 200 : 640, () => { this.packLive = false; pk.el.style.visibility = 'hidden'; });
    this.seq.at(rm ? 220 : 480, () => this.playCard(0));
    this.emit('pile');
  }
  /** the stack tell: every card of Holo or better has a foil edge that peeks out of the pile and catches the light (a lower bound, never more) */
  stackTells() {
    const rm = this.rm; let n = 0;
    this.rcs.forEach((el, i) => {
      if (!el.classList.contains('foil') || i === 0) return;
      n++;
      const gl = el.querySelector('.rc-glint');
      if (rm) { gl.style.opacity = '1'; return; }
      A(gl, [{ opacity: 0 }, { opacity: 1 }], { dur: 300, delay: 120 + i * 90 });
      A(gl.firstElementChild, [{ transform: 'translate3d(-120%,0,0)' }, { transform: 'translate3d(120%,0,0)' }], { dur: 900, delay: 160 + i * 90, ease: E.inout });
      const r = el.getBoundingClientRect(), o = this.op.getBoundingClientRect();
      later(260 + i * 90, () => this.fx.glints(r.left - o.left + r.width * rnd(0.2, 0.8), r.bottom - o.top - 2, 1, { cols: ['255,255,255'], r: 4, size: [7, 11], life: [0.5, 0.7] }));
    });
    if (n) this.emit(`tell:edges:${n}`);
  }

  /* ================================================================== one card, one moment */
  tone(r, o = 0.5, ms = 280) {
    // the room takes the edition's colour: two layers cross-fade (one paint per card, then opacity only)
    const inc = this.tones[this.toneK ^ 1], out = this.tones[this.toneK]; this.toneK ^= 1;
    inc.style.setProperty('--tc', ED_RGB[r]);
    A(inc, [{ opacity: 0 }, { opacity: o }], { dur: this.rm ? 200 : ms }); A(out, [{ opacity: +getComputedStyle(out).opacity || 0 }, { opacity: 0 }], { dur: this.rm ? 200 : ms });
  }
  playCard(i) {
    const c = this.cards[i], r = c.rarity, el = this.rcs[i], S = SPEC[r], rm = this.rm, g = this.g;
    if (!c || !el) return;
    this.phase = 'reveal'; this.cur = i; this.shown = false; this.buffered = false;
    this.mountFront(i); if (this.rcs[i + 1]) this.mountFront(i + 1);
    el.classList.add('top'); this.lineEl.innerHTML = ''; this.lineEl.className = 'line';
    this.maskEls = [{ el: el.querySelector('.rc-lift'), above: r === 'L' }, { all: '.tray .slot', inset: 0 }];
    const gl = el.querySelector('.rc-glint'); gl.getAnimations().forEach((a) => a.cancel()); gl.style.opacity = '0';
    this.hint('', '');
    this.emit(`card:${i}:${r}`);
    const lift = el.querySelector('.rc-lift'), flip = el.querySelector('.rc-flip'), edge = el.querySelector('.rc-edge');
    const back = el.querySelector('.rc-face.back'), frontF = el.querySelector('.rc-face.front');
    const sq = this.seq, ri = rIdx(r);
    const hitAt = S.charge + S.flip * S.hit;
    const tellBack = el.kcTell ? el.querySelector('.back > *') : null;
    if (tellBack && el.kcTell) tellBack.classList.add('tell');

    /* ---- charge (Era and up): the back glows in its edition's colour; this is the exact tell, just before the flip */
    if (r === 'R' && !rm) A(lift, [{ transform: 'none' }, { transform: 'translate3d(0,-6px,0) scale(1.015)' }], { dur: 140, ease: E.out });
    if (ri >= 3) {
      this.tone(r, r === 'SR' ? 0.55 : 0.7, 320);
      this.au.hum(r, S.charge + S.flip * S.hit); this.au.vib(VIBE[`${r}charge`]);
      if (rm) { A(edge, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 }); }
      else if (r === 'SR') {
        A(edge, [{ opacity: 0 }, { opacity: 1 }], { dur: 300, ease: E.out });
        A(lift, [{ transform: 'none' }, { transform: 'translate3d(0,-14px,0) rotate(-1.6deg) scale(1.03)', offset: 0.55 }, { transform: 'translate3d(0,-16px,0) rotate(1.2deg) scale(1.04)' }], { dur: S.charge, ease: E.ease });
      } else {
        // Gold and Full Art: the camera moves in, the room darkens, the back trembles harder and harder
        const push = r === 'L' ? 1.085 : 1.05;
        A(this.cam, [{ transform: 'none' }, { transform: `translate3d(0,${r === 'L' ? 18 : 10}px,0) scale(${push})` }], { dur: S.charge + S.flip * 0.4, ease: E.inout });
        A(this.q('.r-dim'), [{ opacity: 0 }, { opacity: r === 'L' ? 0.86 : 0.5 }], { dur: S.charge * 0.8, ease: E.ease });
        if (r === 'UR') A(this.q('.r-warm'), [{ opacity: 0 }, { opacity: 0.55 }], { dur: S.charge, ease: E.ease });
        A(edge, r === 'UR' ? [{ opacity: 0 }, { opacity: 0.6 }, { opacity: 0.3 }, { opacity: 0.85 }, { opacity: 0.5 }, { opacity: 1 }] : [{ opacity: 0 }, { opacity: 1 }], { dur: S.charge, ease: 'ease-in' });
        const f = []; const N = 26;
        for (let k = 0; k <= N; k++) { const a = (0.4 + (k / N) * (r === 'L' ? 3 : 2.6)) * (k === N ? 0 : 1); f.push({ transform: `translate3d(${(rnd(-1, 1) * a).toFixed(2)}px,${(rnd(-1, 1) * a - 10).toFixed(2)}px,0) rotate(${(rnd(-1, 1) * a * 0.45).toFixed(2)}deg) scale(1.03)` }); }
        A(lift, f, { dur: S.charge, delay: 0 });
        if (r === 'L') { this.raysEl.className = 'rays on prism'; this.raysEl.firstElementChild.style.backgroundImage = `url(${raySprite('prism')})`; this.raysEl.style.top = `${g.cardCY}px`; A(this.raysEl, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.8)' }, { opacity: 0.25, transform: 'translate(-50%,-50%) scale(1)' }], { dur: S.charge }); }
        this.fx.glintsRing(this.cardRect(i), 10, { cols: COLS[r], pad: 40, rise: 50, life: [1, 1.6] });
        sq.at(S.charge * 0.62, () => { this.fx.slow = 0.3; });
        // the Spotlight world is mounted (invisible) during the charge, so its first raster never lands on the hit frame
        if (r === 'L') this.mountWorld(c);
        this.hint('', '');
      }
    }
    /* ---- flip */
    sq.at(S.charge, () => {
      this.au.flick();
      if (rm) {
        frontF.classList.add('rmflip'); A(frontF, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 }); A(back, [{ opacity: 1 }, { opacity: 0 }], { dur: 200 });
        return;
      }
      if (ri >= 4) {
        // slow motion through the edge: quick to 70 deg, slow from 70 to 108 (the card's edge burns with light), then the face with an overshoot
        const k = r === 'UR' ? [0.22, 0.62] : [0.2, 0.5];
        A(flip, [{ transform: 'rotateY(0deg)', easing: 'cubic-bezier(.5,0,1,1)' }, { transform: 'rotateY(70deg)', offset: k[0], easing: 'linear' }, { transform: 'rotateY(108deg)', offset: k[1], easing: E.overshoot }, { transform: 'rotateY(180deg)' }], { dur: S.flip });
        A(lift, [{ transform: 'translate3d(0,-10px,0) scale(1.03)' }, { transform: 'translate3d(0,-6px,0) scale(1.1)', offset: 0.6 }, { transform: 'translate3d(0,-4px,0) scale(1.015)' }], { dur: S.flip, ease: E.s5 });
        later(S.flip * ((k[0] + k[1]) / 2) - 90, () => this.slit(r));
      } else {
        A(flip, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { dur: S.flip, ease: ri <= 1 ? E.s7 : ri === 2 ? E.s62 : E.s55 });
        if (r === 'SR') A(lift, [{ transform: 'translate3d(0,-16px,0) rotate(1.2deg) scale(1.04)' }, { transform: 'translate3d(0,-26px,0) scale(1.1)', offset: 0.5 }, { transform: 'none' }], { dur: S.flip + 260, ease: E.s5 });
        if (r === 'R') A(lift, [{ transform: 'translate3d(0,-6px,0) scale(1.015)' }, { transform: 'none' }], { dur: S.flip, ease: E.s62 });
      }
    });
    /* ---- the hit: the face is seen */
    sq.at(hitAt, () => this.hit(i));
    sq.at(S.shown, () => this.onShown(i));
  }
  slit(r) {
    if (this.rm) return;
    const s = this.slitEl; s.style.setProperty('--sc', ED_RGB[r]);
    A(s, [{ opacity: 0, transform: 'translate3d(-50%,-50%,0) scaleX(1) scaleY(.9)' }, { opacity: 1, transform: 'translate3d(-50%,-50%,0) scaleX(5) scaleY(1.1)', offset: 0.45 }, { opacity: 0, transform: 'translate3d(-50%,-50%,0) scaleX(26) scaleY(1.25)' }], { dur: 420, ease: E.out });
    this.emit('slit');
  }
  hit(i) {
    const c = this.cards[i], r = c.rarity, el = this.rcs[i], rm = this.rm, g = this.g, ri = rIdx(r), sq = this.seq;
    const lift = el.querySelector('.rc-lift'), edge = el.querySelector('.rc-edge');
    this.emit(`hit:${i}:${r}`);
    if (ri < 3) this.tone(r, ri === 0 ? 0.25 : 0.4, 300);
    this.au.sparkle(r); this.au.vib(VIBE[r]);
    const cx = g.cx, cy = g.cardCY, cw = g.cardW, ch = g.cardH, R = this.cardRect(i);
    this.say(`${EDITION[r]}, ${ri + 1} of 6, ${c.name}, ${c.group}${c.isNew ? ', new' : `, copy, you have ${c.copies}`}${c.firstLine ? `, ${c.firstLine}` : ''}`);
    if (!rm) {
      if (r === 'C') this.fx.dust(cx, R.y + R.h + 8, 6, { r: cw * 0.4 });
      if (r === 'U') {
        const b = this.q('.beams'); b.className = 'beams on';
        A(b.querySelector('.l'), [{ opacity: 0, transform: 'rotate(-30deg) scaleY(.6)' }, { opacity: 0.9, transform: 'rotate(-14deg) scaleY(1)', offset: 0.4 }, { opacity: 0, transform: 'rotate(-8deg) scaleY(1)' }], { dur: 900, ease: E.out });
        A(b.querySelector('.r'), [{ opacity: 0, transform: 'rotate(30deg) scaleY(.6)' }, { opacity: 0.9, transform: 'rotate(14deg) scaleY(1)', offset: 0.4 }, { opacity: 0, transform: 'rotate(8deg) scaleY(1)' }], { dur: 900, ease: E.out });
        this.fx.burstRect(R, 14, { cols: COLS.U, speed: 170, g: 300, life: [0.7, 1.2] });
      }
      if (r === 'R') {
        // Holo: one clear flash on the card itself and a sweep of light across the face
        A(el.querySelector('.rc-shine'), [{ opacity: 0.85 }, { opacity: 0 }], { dur: 340, ease: 'ease-out' });
        this.sweep(el, 760);
        this.fx.glintsRing(R, 22, { cols: COLS.R });
      }
      if (r === 'SR') {
        const ring = this.ringEl; ring.style.setProperty('--rc', ED_RGB.SR);
        A(ring, [{ opacity: 0.9, transform: 'translate(-50%,-50%) scale(.55)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.8)' }], { dur: 760, ease: E.out });
        A(edge, [{ opacity: 1 }, { opacity: 0.35 }], { dur: 700, ease: E.out });
        A(el.querySelector('.rc-shine'), [{ opacity: 0.6 }, { opacity: 0 }], { dur: 300 });
        this.sweep(el, 820);
        this.fx.burstRect(R, 36, { cols: COLS.SR, speed: 380, g: 200, life: [0.6, 1.2] });
      }
      if (r === 'UR') {
        this.fx.slow = 1;
        this.flash(0.8, 420); this.shake(5, 260);
        this.rays('gold keep', 0.85, 99999, cy); this.raysEl.getAnimations().forEach((a) => a.cancel()); A(this.raysEl, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.7)' }, { opacity: 0.85, transform: 'translate(-50%,-50%) scale(1)' }], { dur: 700, ease: E.out });
        this.fx.burstRect(R, 60, { cols: COLS.UR, speed: 560, g: 260, life: [0.7, 1.4] });
        this.fx.glintsRing(R, 30, { cols: COLS.UR, pad: 50 });
        this.au.fanfare('UR');
        A(this.cam, [{ transform: 'translate3d(0,10px,0) scale(1.05)' }, { transform: 'none' }], { dur: 1100, ease: E.inout });
        A(this.q('.r-dim'), [{ opacity: 0.5 }, { opacity: 0.32 }], { dur: 900 });
        A(edge, [{ opacity: 1 }, { opacity: 0.45 }], { dur: 900, ease: E.out });
        this.sweep(el, 900, 300);
      }
      if (r === 'L') this.spotlight(i);
    } else {
      if (r === 'UR') { A(this.q('.r-warm'), [{ opacity: 0 }, { opacity: 0.5 }], { dur: 200 }); }
      if (r === 'L') this.spotlight(i);
    }
    // the line under the card, the "first" line, the NEW mark: tiered so the rarity is always louder than New (U1 P4)
    const lineAt = rm ? 0 : r === 'UR' ? 420 : r === 'L' ? 9e9 : 80;
    if (r !== 'L') sq.at(lineAt, () => this.showLine(i));
    if (c.isNew) {
      if (ri <= 1) sq.at(rm ? 0 : 120, () => this.au.tick());
      else if (r !== 'L') sq.at(rm ? 0 : r === 'UR' ? 900 : 200, () => this.stamp(i));
    }
  }
  sweep(el, dur, delay = 0) {
    const s = el.querySelector('.rc-sweep');
    A(s, [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { dur, delay });
    A(s.firstElementChild, [{ transform: 'translate3d(-130%,0,0) rotate(18deg)' }, { transform: 'translate3d(130%,0,0) rotate(18deg)' }], { dur, delay, ease: E.inout });
  }
  /** the rarity line (Holo and up): the edition filled in its colour, its rank, how rare it is; then the "first" line. New sits after it, smaller. */
  showLine(i) {
    const c = this.cards[i], r = c.rarity, ri = rIdx(r), rm = this.rm;
    const pips = Array.from({ length: 6 }, (_, k) => `<i class="${k <= ri ? 'on' : ''}"></i>`).join('');
    const copyTxt = c.isNew ? '' : this.copyFate(c) === 'shatter' ? `+1 copy · x${c.copies} · becomes ${SHARDS[r]} shard${SHARDS[r] > 1 ? 's' : ''}` : `Spare kept · x${c.copies} · worth ${SHARDS[r]} shards`;
    let html;
    if (ri <= 1) {
      html = `<div class="l1"><span class="ed lo" style="--ec:${ED_COLOR[r]}">${gemSVG(r)}${EDITION[r]}</span>${c.isNew ? '<span class="nw">New</span>' : `<span class="cp">${esc(copyTxt)}</span>`}</div>`;
    } else {
      // Holo and up: the edition filled in its colour and how rare it is; then the idol's own six-edition ladder (the gem's place in the
      // ladder is the rank, so no second "of 6" row); then the "first" line when true
      html = `<div class="l1"><span class="ed" style="--ec:${ED_COLOR[r]}">${gemSVG(r)}${EDITION[r]}</span><span class="odds">1 in ${ONE_IN[r]} cards</span></div>
        <div class="l2 lad"></div>
        ${c.isNew ? '' : `<div class="l2 cp">${esc(copyTxt)}</div>`}
        ${c.firstLine ? `<div class="l2 first" style="--ec:${ED_COLOR[r]}">${esc(c.firstLine)}</div>` : ''}`;
    }
    this.lineEl.getAnimations().forEach((a) => a.cancel());
    this.lineEl.innerHTML = html; this.lineEl.className = `line on r-${r}`;
    const lad = this.lineEl.querySelector('.lad'); if (lad) lad.appendChild(this.ladder(c, 16));
    const rows = [...this.lineEl.children];
    rows.forEach((n, k) => A(n, [{ opacity: 0, transform: 'translate3d(0,8px,0)' }, { opacity: 1, transform: 'none' }], { dur: rm ? 200 : 360, delay: rm ? 0 : k * (r === 'UR' || r === 'L' ? 220 : 90), ease: E.out }));
    const nw = this.lineEl.querySelector('.nw'); if (nw && !rm) A(nw, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { dur: 300, delay: 60, ease: E.s45 });
    this.lineEl.dataset.i = String(i);
    this.emit(`line:${i}`);
  }
  /** The collecting line: "Felix · 3 of 6 editions" with the six gems (owned lit, this card's edition ringed). Direction B's ladderEl
   *  when the card module has it (feature-detected), else the same thing drawn here. */
  ladder(c, size = 16) {
    const has = c.has || [c.rarity];
    let el;
    if (typeof this.M.ladderEl === 'function') {
      el = this.M.ladderEl(has, { name: c.name, size, theme: 'dark' });
      const cur = el.querySelector(`.lg-${c.rarity}`); if (cur) cur.classList.add('d2-cur');
    } else {
      el = document.createElement('div'); el.className = 'd2-ladder';
      const n = has.length;
      el.innerHTML = `<span class="g">${['C', 'U', 'R', 'SR', 'UR', 'L'].map((r) => `<i class="${has.includes(r) ? 'on' : 'off'}${r === c.rarity ? ' d2-cur' : ''}" style="--ec:${ED_COLOR[r]}">${gemSVG(r)}</i>`).join('')}</span><span><b>${esc(c.name)}</b> \u00B7 ${n} of 6 editions</span>`;
      el.setAttribute('aria-label', `${c.name}: ${n} of 6 editions`);
    }
    el.classList.add('d2-lad');
    return el;
  }
  /** the NEW stamp, Holo and up: an ink stamp pressed on the corner, quieter than the rarity (a soft thock, no slam) */
  stamp(i) {
    const el = this.rcs[i]; if (!el || el.querySelector('.stamp')) return;
    const s = document.createElement('i'); s.className = 'stamp'; s.textContent = 'New'; el.querySelector('.rc-lift').appendChild(s);
    if (this.rm) { A(s, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 }); return; }
    A(s, [{ opacity: 0, transform: 'rotate(-14deg) scale(1.5)' }, { opacity: 1, transform: 'rotate(-10deg) scale(.96)', offset: 0.6, easing: E.s45 }, { opacity: 1, transform: 'rotate(-10deg) scale(1)' }], { dur: 340, ease: E.press });
    later(200, () => { this.au.thock(); this.au.vib(VIBE.stamp); });
    this.emit(`stamp:${i}`);
  }
  copyFate(c) {
    // Standard and Stage copies become shards; the first spare of Holo and Era is kept; Gold and Full Art copies are never shattered (U1 P5)
    const ri = rIdx(c.rarity);
    if (c.isNew) return 'new';
    if (ri >= 4) return 'keep';
    if (ri >= 2 && c.copies <= 2) return 'keep';
    return 'shatter';
  }
  onShown(i) {
    if (this.cur !== i) return;
    this.shown = true; this.emit(`shown:${i}`);
    this.shownAt = K.t;
    const n = this.cards.length;
    if (this.lineEl.children.length >= 3) this.hint('', ''); else this.hint('Swipe the card away', `${i < n - 1 ? 'for the next one' : 'to see your pull'} · ${i + 1} of ${n}`);
    if (this.buffered) { this.buffered = false; this.tapAdvance(); }
  }
  tapAdvance() {
    const c = this.cards[this.cur]; const S = SPEC[c.rarity];
    const wait = Math.max(0, this.shownAt + S.dwell - K.t);
    const i = this.cur;
    later(wait, () => { if (this.cur === i && this.shown && !this.dragging) this.flingOut(1500, -260); });
  }

  /* ================================================================== swipe away */
  dragStart() { this.dragging = true; this.dragEl = this.rcs[this.cur]; this.dragEl.getAnimations().forEach((a) => a.cancel()); }
  dragMove(dx, dy) {
    if (!this.dragEl) return;
    this.dragEl.style.transform = `translate3d(${dx}px,${dy * 0.55}px,0) rotate(${clamp(dx * 0.06, -22, 22)}deg)`;
    const f = this.front(this.cur); if (f && !this.rm) this.M.setLight(f, clamp(dx / 200, -1, 1), clamp(-dy / 300, -1, 1), 1);
  }
  dragEnd(dx, dy, vx, vy) {
    const el = this.dragEl; this.dragging = false; if (!el) return;
    const d = Math.hypot(dx, dy), v = Math.hypot(vx, vy);
    if (d > 0.28 * this.g.cardW || (v > 0.45 && d > 24)) { this.flingOut(vx * 1000, vy * 1000, dx, dy); return; }
    A(el, [{ transform: el.style.transform }, { transform: 'translate3d(0,0,0)' }], { dur: 460, ease: E.s45 }); el.style.transform = 'translate3d(0,0,0)';
  }
  flingOut(vx, vy, dx = 0, dy = 0) {
    const i = this.cur, el = this.rcs[i], c = this.cards[i]; if (!el || !this.shown) return;
    this.shown = false; this.dragEl = null; this.dragging = false;
    this.emit(`fling:${i}`);
    const fate = this.copyFate(c);
    if (this.worldEl.classList.contains('on')) { const w = this.worldEl; A(w, [{ opacity: +getComputedStyle(w).opacity }, { opacity: 0 }], { dur: 200, ease: 'ease-in' }).finished.then(() => { w.classList.remove('on'); delete w.dataset.num; }, () => {}); this.faName.classList.remove('on'); }
    this.lineEl.getAnimations().forEach((a) => a.cancel());
    A(this.lineEl, [{ opacity: 1 }, { opacity: 0 }], { dur: 160, fill: 'none' }).finished.then(() => { if (this.lineEl.dataset.i === String(i)) this.lineEl.className = 'line'; }, () => {});
    this.hint('', '');
    if (fate === 'shatter') { this.shatter(i, vx, vy); return; }
    const sp = Math.max(1600, Math.hypot(vx, vy)), ang = Math.atan2(vy || -0.15, vx || 1);
    const tx = dx + Math.cos(ang) * sp * 0.42, ty = dy * 0.55 + Math.sin(ang) * sp * 0.42;
    this.au.whoosh(sp / 2400); this.au.vib(VIBE.fling);
    if (this.rm) A(el, [{ opacity: 1 }, { opacity: 0 }], { dur: 200 });
    else A(el, [{ transform: el.style.transform || 'none', opacity: 1 }, { opacity: 1, offset: 0.85 }, { transform: `translate3d(${tx.toFixed(0)}px,${ty.toFixed(0)}px,0) rotate(${clamp(vx * 0.014, -40, 40).toFixed(1)}deg)`, opacity: 0 }], { dur: 420, ease: E.fling });
    this.toTray(i);
    this.next(i, this.rm ? 200 : 240);
  }
  next(i, ms) {
    const n = this.cards.length;
    this.seq.at(ms, () => {
      this.rcs[i].style.visibility = 'hidden';
      if (i + 1 < n) {
        // the pile moves up one place, with a little follow-through
        for (let j = i + 1; j < n; j++) A(this.rcs[j], [{ transform: this.pileT(j - i) }, { transform: this.pileT(j - i - 1) }], { dur: this.rm ? 1 : 480, delay: (j - i - 1) * 35, ease: E.s5 });
        this.playCard(i + 1);
      } else this.toSummary();
    });
  }
  toTray(i) {
    const c = this.cards[i];
    const slot = document.createElement('div'); slot.className = `slot r-${c.rarity}`;
    slot.appendChild((this.pre && this.pre.tray[i]) || this.M.cardEl({ ...c }, { w: 36 }));
    slot.insertAdjacentHTML('beforeend', `<em>${c.isNew ? 'New' : `x${c.copies}`}</em>`);
    this.trayEl.appendChild(slot);
    if (!this.rm) A(slot, [{ opacity: 0, transform: 'translate3d(0,-18px,0) scale(.5)' }, { opacity: 1, transform: 'none' }], { dur: 460, delay: 200, ease: E.s45 });
  }
  /** a copy of Standard or Stage cracks and shatters into shards that fly into the counter */
  shatter(i, vx = 0, vy = 0) {
    const el = this.rcs[i], c = this.cards[i], r = c.rarity, g = this.g, rm = this.rm;
    const gain = SHARDS[r];
    this.au.crack(); this.au.vib(VIBE.crack);
    this.emit(`shatter:${i}`);
    const lift = el.querySelector('.rc-lift');
    const crack = document.createElement('i'); crack.className = 'crack';
    // the cracks run in from the corners and the edges and stop outside the face ellipse (centre 50 % x 34 %, 34 % x 24.5 %)
    crack.innerHTML = `<svg viewBox="0 0 100 155" preserveAspectRatio="none"><path d="M0 0L9 7L15 9L20 17M9 7L4 16M100 0L92 8L86 9L80 18M92 8L97 18M0 155L8 146L14 140L22 128L28 118M14 140L5 132M100 155L91 147L85 139L78 127L72 117M85 139L96 131M0 70L8 72L13 79M100 64L92 67L87 75M40 155L44 146L41 138M62 155L58 147L61 139" fill="none" stroke="rgba(255,255,255,.92)" stroke-width=".8"/></svg>`;
    lift.appendChild(crack);
    if (rm) { A(el, [{ opacity: 1 }, { opacity: 0 }], { dur: 200 }); this.addShards(gain); this.toast(`+${gain} shard${gain > 1 ? 's' : ''}`); this.toTray(i); this.next(i, 220); return; }
    A(crack, [{ opacity: 0 }, { opacity: 1 }], { dur: 90 });
    A(el.querySelector('.rc-shine'), [{ opacity: 0 }, { opacity: 0.85, offset: 0.7 }, { opacity: 0.85 }], { dur: 110 });
    A(lift, [{ transform: 'scale(1)' }, { transform: 'scale(1.03)', offset: 0.35 }, { transform: 'scale(.985)', offset: 0.7 }, { transform: 'scale(1)' }], { dur: 160 });
    later(110, () => {
      el.style.opacity = '0'; this.maskEls = [{ all: '.tray .slot', inset: 0 }];
      const o = this.op.getBoundingClientRect(), b = el.getBoundingClientRect(), t = this.shardEl.getBoundingClientRect();
      const tx = t.left - o.left + 18, ty = t.top - o.top + t.height / 2;
      const pieces = []; const cols = el.kcCols && el.kcCols.length ? [...el.kcCols, '#FFFFFF', ED_COLOR[r]] : [ED_COLOR[r], '#FFFFFF', '#D8DCE6'];
      const cr = { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height };
      for (let k = 0; k < 24; k++) {
        // the pieces come from the card's edge band, not its centre
        const [px, py] = this.fx.edgePoint(cr, -rnd(0, b.width * 0.12));
        const ax = px - (b.left - o.left + b.width / 2), ay = py - (b.top - o.top + b.height / 2), dd = Math.hypot(ax, ay) || 1;
        const push = rnd(36, 90) * 1.3;
        pieces.push({ x: px, y: py, dx: (ax / dd) * push + vx * 0.03, dy: (ay / dd) * push + vy * 0.03, life: rnd(0.76, 0.9), delay: k * 0.014, size: rnd(5, 10), col: cols[k % cols.length], rot: rnd(0, 6) });
      }
      let arrived = 0;
      this.fx.shards(pieces, tx, ty, () => {
        arrived++;
        if (arrived % 3 === 0) this.au.glass();
        A(this.shardEl, [{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { dur: 300, ease: E.s45 });
        if (arrived === pieces.length) { this.addShards(gain); this.toast(`Spare worth +${gain} shard${gain > 1 ? 's' : ''}`); }
      });
    });
    this.toTray(i);
    this.next(i, 420);
  }
  addShards(n) { this.shards += n; this.updateShards(); }
  updateShards(silent) { this.shardEl.querySelector('b').textContent = String(this.shards); this.shardEl.classList.toggle('lit', this.shards > (this.sc?.shards ?? 0)); }
  toast(text) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; this.op.appendChild(t);
    A(t, [{ opacity: 0, transform: 'translate3d(-50%,-6px,0)' }, { opacity: 1, transform: 'translate3d(-50%,0,0)', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { dur: 1600 }).finished.then(() => t.remove(), () => t.remove());
  }

  /* ================================================================== Full Art: the Spotlight */
  async mountWorld(c) {
    // the world beyond the card: the same photo, downscaled once on a tiny canvas and scaled up (a free blur, no filter)
    const w = this.worldEl, ph = w.querySelector('.w-photo');
    if (w.dataset.num === c.num && w.classList.contains('on')) return;
    const bm = w.querySelectorAll('.w-beam'); bm[0].style.backgroundImage = `url(${beamSprite('255,170,220')})`; bm[1].style.backgroundImage = `url(${beamSprite('150,215,255')})`;
    ph.style.backgroundImage = `url(${await worldImage(new URL(c.file, this.assetBase).href, c.stem)})`;
    w.dataset.num = c.num; w.style.opacity = '0.01'; w.classList.add('on');
  }
  async spotlight(i) {
    const c = this.cards[i], g = this.g, rm = this.rm, el = this.rcs[i];
    this.op.classList.add('fa');
    this.emit('spotlight');
    const w = this.worldEl, ph = w.querySelector('.w-photo');
    await this.mountWorld(c);
    if (rm) {
      A(w, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 }); w.classList.add('on');
      this.typeName(c, true);
      return;
    }
    w.classList.add('on');
    this.flash(1, 560); this.shake(7, 320);
    this.au.boom(); this.au.fanfare('L'); this.au.crowd();
    A(w, [{ opacity: 0.01 }, { opacity: 1 }], { dur: 650, ease: E.ease });
    A(ph, [{ transform: 'translate3d(0,-14px,0)' }, { transform: 'translate3d(0,10px,0)' }], { dur: 9000, ease: 'ease-out', fill: 'forwards' });
    // the Spotlight's start-up is spread over a few frames (beams, rays, room, camera), so the hit frame stays light
    later(60, () => { for (const [k, b] of [...w.querySelectorAll('.w-beam')].entries()) A(b, [{ transform: `rotate(${k ? 24 : -24}deg)` }, { transform: `rotate(${k ? 8 : -8}deg)` }, { transform: `rotate(${k ? 24 : -24}deg)` }], { dur: 4200 + k * 700, iter: Infinity, ease: 'ease-in-out' }); });
    later(30, () => {
      this.raysEl.className = 'rays on prism keep'; this.raysEl.firstElementChild.style.backgroundImage = `url(${raySprite('prism')})`; this.raysEl.getAnimations().forEach((a) => a.cancel());
      A(this.raysEl, [{ opacity: 0.25, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0.55, transform: 'translate(-50%,-50%) scale(1.05)' }], { dur: 700, ease: E.out });
    });
    later(90, () => { A(this.q('.r-dim'), [{ opacity: 0.86 }, { opacity: 0.4 }], { dur: 900 }); A(this.cam, [{ transform: 'translate3d(0,18px,0) scale(1.085)' }, { transform: 'none' }], { dur: 1200, ease: E.inout }); });
    A(el.querySelector('.rc-edge'), [{ opacity: 1 }, { opacity: 0.55 }], { dur: 900 });
    this.sweep(el, 1000, 200);
    this.fx.burstRect(this.cardRect(i), 56, { cols: PRISM, speed: 600, g: 240, life: [0.7, 1.4] });
    later(140, () => {
      // concert confetti cannons from both lower corners
      this.au.cannon(); this.au.vib(VIBE.confetti);
      this.fx.confetti(-6, g.vh * 0.96, 44, { cols: PAPER, a: -Math.PI / 2 + 0.08, spread: 0.22, speed: 980 });
      this.fx.confetti(g.vw + 6, g.vh * 0.96, 44, { cols: PAPER, a: -Math.PI / 2 - 0.08, spread: 0.22, speed: 980 });
    });
    this.seq.at(450, () => this.typeName(c, false));
  }
  typeName(c, whole) {
    const n = this.faName, b = n.querySelector('b'), s = n.querySelector('span');
    n.classList.add('on');
    const name = c.name.toUpperCase();
    s.textContent = `${c.group} · Full Art`;
    if (whole) {
      b.textContent = name; A(n, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 });
      this.seq.at(0, () => this.showLine(this.cards.indexOf(c)));
      if (c.isNew) this.seq.at(0, () => this.stamp(this.cards.indexOf(c)));
      return;
    }
    b.innerHTML = [...name].map((ch) => `<i>${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`).join('');
    const letters = [...b.children];
    letters.forEach((l, k) => { l.style.opacity = '0'; later(k * 70, () => { this.au.type(); A(l, [{ opacity: 0, transform: 'translate3d(0,26px,0) scale(.5)' }, { opacity: 1, transform: 'none' }], { dur: 420, ease: E.s5 }); }); });
    A(s, [{ opacity: 0 }, { opacity: 1 }], { dur: 400, delay: letters.length * 70 + 120 });
    const after = letters.length * 70 + 300;
    const i = this.cards.indexOf(c);
    this.seq.at(after, () => this.showLine(i));
    if (c.isNew) this.seq.at(after + 500, () => this.stamp(i));
  }

  /* ================================================================== Reveal all and the summary */
  revealAll() {
    if (this.phase === 'summary' || this.phase === 'multi-sum' || !this.sc) return;
    this.emit('revealall');
    if (this.multi) { this.jump(); if (this.phase === 'multi-stage') this.multiTearAll(true); later(10, () => { this.jump(); this.multiSummary(); }); return; }
    this.revealedAll = true;
    this.au.tearStop();
    // everything still pending runs now; the best card is held up on the summary with its line and a short moment (never hidden)
    this.seq.cancel(); endSims(); finishAnims();
    this.fx.slow = 1;
    if (this.pack) { this.pack.el.style.visibility = 'hidden'; this.packLive = false; }
    this.toSummary(true);
  }
  toSummary(fromAll = false) {
    if (this.phase === 'summary') return;
    this.phase = 'summary'; this.emit('summary');
    const g = this.g, rm = this.rm;
    for (const q of this.fx.p) if (q.t !== 'mote') q.age = Math.max(q.age, q.life - 0.45);
    this.hint('', ''); this.lineEl.className = 'line'; this.lineEl.innerHTML = '';
    this.q('.hud .all').hidden = true; this.q('.ffbtn').hidden = true; this.ff(false);
    this.op.classList.add('summary');
    for (const el of this.rcs) el.style.visibility = 'hidden';
    this.trayEl.innerHTML = '';
    this.faName.getAnimations({ subtree: true }).forEach((a) => a.cancel()); this.faName.classList.remove('on'); this.faName.style.opacity = '';
    if (this.worldEl.classList.contains('on')) A(this.worldEl, [{ opacity: 1 }, { opacity: 0 }], { dur: 200, ease: 'ease-in' }).finished.then(() => this.worldEl.classList.remove('on'));
    A(this.q('.r-dim'), [{ opacity: +getComputedStyle(this.q('.r-dim')).opacity }, { opacity: 0 }], { dur: 400 });
    A(this.q('.r-warm'), [{ opacity: +getComputedStyle(this.q('.r-warm')).opacity }, { opacity: 0 }], { dur: 400 });
    if (!this.raysEl.classList.contains('keep')) this.raysEl.className = 'rays';
    A(this.cam, [{ transform: getComputedStyle(this.cam).transform === 'none' ? 'none' : getComputedStyle(this.cam).transform }, { transform: 'none' }], { dur: 400 });
    const cards = this.cards, n = cards.length;
    const bi = n - 1, best = cards[bi], bR = best.rarity, bri = rIdx(bR);
    const allSame = cards.every((c) => c.rarity === cards[0].rarity);
    const newN = cards.filter((c) => c.isNew).length, kept = cards.filter((c) => this.copyFate(c) === 'keep').length;
    const gained = cards.filter((c) => this.copyFate(c) === 'shatter').reduce((s, c) => s + SHARDS[c.rarity], 0);
    if (fromAll) { this.shards = (this.sc.shards ?? 0) + gained; this.updateShards(); }
    // order: best in the centre, the others keep their reveal order around it
    const others = cards.slice(0, bi); const row = [others[0], others[1], best, others[2], others[3]].filter(Boolean);
    const named = bri >= 2;
    const head = named ? `<h2><span class="ed" style="--ec:${ED_COLOR[bR]}">${gemSVG(bR)}${EDITION[bR]}</span><span class="who">${esc(best.name)}, ${esc(best.group)}</span></h2><p class="sub">${best.firstLine ? `${esc(best.firstLine)} · ` : ''}1 in ${ONE_IN[bR]} cards</p>`
      : `<h2 class="plain">${newN ? `${newN} new card${newN > 1 ? 's' : ''} for your binder` : 'Five cards for your binder'}</h2><p class="sub">Best this time: ${EDITION[bR]}</p>`;
    const chips = named ? [`<span class="tc">${newN} new</span>`] : [`<span class="tc"><b style="--ec:${ED_COLOR[bR]}">${gemSVG(bR)}${EDITION[bR]}</b></span>`, `<span class="tc">${newN} new</span>`];
    if (kept) chips.push(`<span class="tc">${kept} spare kept</span>`);
    if (gained) chips.push(`<span class="tc sh">+${gained} shard${gained > 1 ? 's' : ''}</span>`);
    const prog = this.sc.progress || [];
    const stock = this.sc.stock ?? 3;
    this.sumEl.innerHTML = `
      <div class="s-top">${head}</div>
      <div class="fan"></div>
      <div class="s-mid"></div><div class="s-act"></div>`;
    // the lower half of the summary is built two frames later, and the fan cards one by one (each first paint in its own frame)
    const lower = () => {
      this.sumEl.querySelector('.s-mid').innerHTML = `<div class="tot">${chips.join('')}</div>
        ${prog.length ? `<div class="prog">${prog.map((p) => `<button type="button" class="pc">${esc(p)}</button>`).join('')}</div>` : ''}
        ${bri >= 4 ? `<button type="button" class="sbtn share">${ICON.share}Share this card</button>` : ''}`;
      this.sumEl.querySelector('.s-act').innerHTML = `<button type="button" class="btn pri again">Open another${stock > 0 ? ` (${stock})` : ''}</button><button type="button" class="btn done">Done</button>`;
      if (named) { const d = document.createElement('div'); d.className = 'sub-lad'; d.appendChild(this.ladder(best, 15)); this.sumEl.querySelector('.s-top').appendChild(d); }
      for (const [k, n2] of [...this.sumEl.querySelectorAll('.s-top > .sub-lad, .s-mid > *, .s-act')].entries()) A(n2, [{ opacity: 0, transform: 'translate3d(0,10px,0)' }, { opacity: 1, transform: 'none' }], { dur: rm ? 200 : 460, delay: rm ? 0 : 300 + k * 40, ease: E.out });
      this.sumEl.querySelector('.again').addEventListener('click', () => this.again());
      this.sumEl.querySelector('.done').addEventListener('click', () => this.onExit('done'));
    };
    this.sumEl.classList.add('on');
    A(this.sumEl, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 });
    // the fan: 124 px cards, the best held up at 156 px under a spotlight
    const fan = this.sumEl.querySelector('.fan');
    const { fw, bw } = this.fanSizes();
    const fanY = Math.round(g.vh * 0.39);
    row.forEach((c, k) => {
      const off = k - 2, isBest = c === best && !allSame;
      const w = isBest ? bw : fw, h = Math.round(w / RATIO);
      const gap = Math.min(fw * 0.56, (g.col / 2 - 22 - fw * 0.6) / 2);
      const x = g.cx + off * gap - w / 2, y = fanY - h / 2 + (isBest ? -26 : 6 * off * off);
      const rot = isBest ? 0 : off * 4.5;
      const wrap = document.createElement('div'); wrap.className = `fc${isBest ? ' best' : ''}`;
      wrap.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${isBest ? 10 : 5 - Math.abs(off)};transform:rotate(${rot}deg)`;
      const pi = cards.indexOf(c), pre = this.pre && this.pre.fan[pi];
      const card = pre && Math.round(pre.getBoundingClientRect ? parseFloat(pre.style.width) || w : w) === w ? pre : this.M.cardEl({ ...c }, { w, isNew: c.isNew });
      wrap.appendChild(card);
      const fate = this.copyFate(c);
      wrap.insertAdjacentHTML('beforeend', `<em class="${c.isNew ? 'nw' : 'cp'}">${c.isNew ? 'New' : fate === 'keep' ? `x${c.copies} spare` : `x${c.copies}`}</em>`);
      if (isBest) { wrap.insertAdjacentHTML('afterbegin', '<i class="spot"></i>'); this.heldEl = card; }
      const add = () => {
        fan.appendChild(wrap);
        if (rm) A(wrap, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 });
        else A(wrap, [{ opacity: 0, transform: `translate3d(0,${60 + Math.abs(off) * 10}px,0) rotate(${rot * 2}deg) scale(.8)` }, { opacity: 1, transform: `rotate(${rot}deg)` }], { dur: 700, ease: E.s55 });
        if (isBest && !rm) {
          A(wrap.querySelector('.spot'), [{ opacity: 0, transform: 'translate(-50%,0) scaleY(.6)' }, { opacity: 1, transform: 'translate(-50%,0) scaleY(1)' }], { dur: 700, delay: 590, ease: E.out });
          if (bri >= 2) this.sweep2(card, 900);
        }
      };
      if (rm || k === 0) add(); else later(k * 55, add);
    });
    for (const [k, n2] of [...this.sumEl.querySelectorAll('.s-top > *')].entries()) A(n2, [{ opacity: 0, transform: 'translate3d(0,10px,0)' }, { opacity: 1, transform: 'none' }], { dur: rm ? 200 : 460, delay: rm ? 0 : 120 + k * 70, ease: E.out });
    if (rm) lower(); else later(40, lower);
    this.maskEls = [{ all: '.sum .fan .fc', inset: 0.025 }];
    // Reveal all never hides a Gold or Full Art: its moment plays here, short (1.4 s): flash, rays, burst, the motif
    if (fromAll && bri >= 4) {
      later(rm ? 0 : 500, () => {
        this.au.sparkle(bR); this.au.fanfare(bR); this.au.vib(VIBE[bR]);
        if (rm) return;
        this.flash(0.7, 360);
        this.rays(bR === 'L' ? 'prism' : 'gold', 0.7, 1400, fanY - 26);
        const hc = fan.querySelector('.fc.best') || fan.lastElementChild; const r = hc.getBoundingClientRect(), o = this.op.getBoundingClientRect();
        this.fx.burstRect({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }, 50, { cols: COLS[bR], speed: 480, g: 260 });
        if (bR === 'L') { this.fx.confetti(-6, g.vh * 0.96, 26, { cols: PAPER, a: -Math.PI / 2 + 0.08, spread: 0.22, speed: 940 }); this.fx.confetti(g.vw + 6, g.vh * 0.96, 26, { cols: PAPER, a: -Math.PI / 2 - 0.08, spread: 0.22, speed: 940 }); }
      });
    } else if (bri >= 4 && !rm) {
      this.rays(bR === 'L' ? 'prism' : 'gold', 0.18, 1800, fanY - 26);
    }
    later(rm ? 220 : 820, () => { const b = this.sumEl.querySelector('.again'); if (b) b.focus({ preventScroll: true }); this.emit('summary:ready'); });
    this.say(named ? `${EDITION[bR]}: ${best.name}, ${best.group}. ${newN} new.` : `${newN} new cards.`);
  }
  sweep2(card, dur) {
    const s = document.createElement('i'); s.className = 'sum-sweep'; s.innerHTML = '<i></i>'; card.parentElement.appendChild(s);
    A(s.firstElementChild, [{ transform: 'translate3d(-130%,0,0) rotate(18deg)' }, { transform: 'translate3d(130%,0,0) rotate(18deg)' }], { dur, delay: 760, ease: E.inout });
  }
  again() {
    const stock = this.sc.stock ?? 3;
    this.emit('again');
    if (stock <= 0) { this.onExit('done'); return; }
    const next = { ...this.sc, stock: stock - 1, arrive: 'drop', shards: this.shards, golden: false };
    A(this.sumEl, [{ opacity: 1 }, { opacity: 0 }], { dur: 260 }).finished.then(() => this.start(next));
  }

  /* ================================================================== Open 5 */
  async startMulti(sc) {
    const g = this.g;
    this.op.classList.add('is-multi');
    this.phase = 'multi-stage';
    this.cards = sc.cards.map((c, i) => ({ ...c, draw: i }));
    const mw = Math.round(Math.min(66, (g.col - 64) / 5.2)), mh = Math.round(mw / 0.6);
    this.multiPacks = [];
    for (let i = 0; i < 5; i++) {
      const pk = createPack({ w: mw, kind: 'regular', theme: sc.theme || 'all', lot: 'ABCDE'[i], floor: false });
      const off = i - 2;
      const x = g.cx + off * (mw + 4) - mw / 2, y = g.packCY - mh / 2 + off * off * 6;
      pk.el.style.left = `${x}px`; pk.el.style.top = `${y}px`; pk.el.style.transform = `rotate(${off * 3}deg)`;
      this.multiEl.appendChild(pk.el);
      this.multiPacks.push({ pk, x: x + mw / 2, done: false });
    }
    this.multiEl.classList.add('on');
    await this.M.ready(this.root);
    this.hint('Swipe across the five packs', 'to open them all, or tap');
    this.emit('stage');
  }
  multiSwipe(x) { for (const p of this.multiPacks) if (!p.done && Math.abs(x - p.x) < 20) this.tearMini(p); }
  multiSwipeEnd() { if (this.multiPacks.some((p) => !p.done)) this.multiTearAll(); }
  multiTearAll(instant) {
    if (this.phase !== 'multi-stage') return;
    this.multiPacks.filter((p) => !p.done).forEach((p, k) => (instant ? this.tearMini(p, true) : later(k * 110, () => this.tearMini(p))));
  }
  tearMini(p, instant) {
    if (p.done) return; p.done = true;
    const k = this.multiPacks.indexOf(p);
    this.au.pop(false); this.au.vib(VIBE.tearTick);
    p.pk.setTear(1, 1);
    if (!this.rm && !instant) {
      sim((t) => p.pk.flap(t, 1, 0.7), 0.64, () => p.pk.flap(0.64, 1, 0.7));
      const bt = (sx, sy) => `translate3d(-50%,-100%,0) translateZ(calc(var(--D) / 2 + 2px)) scale(${sx},${sy})`;
      A(p.pk.parts.beam, [{ opacity: 0, transform: bt(0.4, 0.2) }, { opacity: 1, transform: bt(1, 1), offset: 0.3 }, { opacity: 0, transform: bt(1, 1.1) }], { dur: 900, ease: E.out });
      const r = p.pk.el.getBoundingClientRect(), o = this.op.getBoundingClientRect();
      this.fx.sparks(r.left - o.left + r.width / 2, r.top - o.top + r.height * 0.12, 12, { cols: ['255,255,255', LIGHT.base], speed: 260, spread: 1.4 });
    } else p.pk.flap(0.64, 1, 0.7);
    if (this.multiPacks.every((q) => q.done)) { this.phase = 'multi-run'; this.emit('tear:done'); this.seq.at(instant ? 0 : 520, () => this.multiDeal()); }
  }
  multiDeal() {
    const g = this.g, rm = this.rm, n = this.cards.length;
    this.hint('', '');
    for (const p of this.multiPacks) A(p.pk.el, [{ opacity: 1, transform: p.pk.el.style.transform }, { opacity: 0, transform: `${p.pk.el.style.transform} translate3d(0,80px,0) scale(.9)` }], { dur: rm ? 200 : 420, ease: E.in });
    const cols = 5, gap = 8, cw = Math.round(Math.min(62, (g.col - 32 - gap * 4) / 5)), chh = Math.round(cw / RATIO);
    const gridW = cols * cw + (cols - 1) * gap, top = Math.round(g.vh * 0.17);
    this.grid = { cw, chh, top, left: g.cx - gridW / 2, gap };
    this.mcs = this.cards.map((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const el = document.createElement('div'); el.className = `mc r-${c.rarity}`;
      el.style.cssText = `left:${this.grid.left + col * (cw + gap)}px;top:${top + row * (chh + gap)}px;width:${cw}px;height:${chh}px;--ec:${ED_COLOR[c.rarity]};--er:${ED_RGB[c.rarity]}`;
      el.innerHTML = '<div class="mc-flip"><div class="rc-face back"></div><div class="rc-face front"></div></div><i class="mc-glow"></i>';
      el.querySelector('.back').appendChild(this.M.cardBackEl({ w: cw }));
      el.querySelector('.front').appendChild(this.M.cardEl({ ...c }, { w: cw }));
      this.multiEl.appendChild(el);
      const src = this.multiPacks[Math.floor(i / 5)];
      if (rm) A(el, [{ opacity: 0 }, { opacity: 1 }], { dur: 200 });
      else A(el, [{ opacity: 0, transform: `translate3d(${src.x - (this.grid.left + col * (cw + gap) + cw / 2)}px,${g.packCY - (top + row * (chh + gap) + chh / 2)}px,0) scale(.6)` }, { opacity: 1, transform: 'none' }], { dur: 560, delay: i * 26, ease: E.s62 });
      return el;
    });
    // the turn: ascending, so the best turns last; Holo and up glow; a Gold or Full Art gets a short event (under 1.5 s)
    const order = this.cards.map((c, i) => i).sort((a, b) => rIdx(this.cards[a].rarity) - rIdx(this.cards[b].rarity) || a - b);
    const bestI = order[order.length - 1], bR = this.cards[bestI].rarity, big = rIdx(bR) >= 4;
    const gb = { left: this.grid.left + (this.opRect ? this.opRect.left : 0), top: top + (this.opRect ? this.opRect.top : 0), width: gridW, height: 5 * chh + 4 * gap };
    this.maskEls = [{ all: '.multi .mc', inset: 0.02 }];
    const t0 = rm ? 220 : 560 + n * 26 + 120;
    order.forEach((i, k) => {
      if (big && i === bestI) return;
      this.seq.at(t0 + (rm ? 0 : k * 45), () => this.turnMini(i));
    });
    const tb = t0 + (rm ? 0 : order.length * 45 + 160);
    if (big) {
      const el = this.mcs[bestI];
      this.seq.at(tb, () => {
        this.au.hum(bR, 560); this.au.vib(VIBE[`${bR}charge`]);
        for (const m of this.mcs) if (m !== el) A(m, [{ opacity: 1 }, { opacity: 0.4 }], { dur: 300 });
        if (!rm) { const f = []; for (let k = 0; k <= 16; k++) { const a = (0.5 + k / 8) * (k === 16 ? 0 : 1); f.push({ transform: `translate3d(${rnd(-a, a).toFixed(1)}px,${rnd(-a, a).toFixed(1)}px,0) scale(1.12)` }); } A(el, f, { dur: 560 }); }
        A(el.querySelector('.mc-glow'), [{ opacity: 0 }, { opacity: 1 }], { dur: 560 });
      });
      this.seq.at(tb + (rm ? 300 : 560), () => {
        this.turnMini(bestI, true);
        const r = el.getBoundingClientRect(), o = this.op.getBoundingClientRect();
        this.flash(0.7, 320); this.au.sparkle(bR); this.au.fanfare(bR); this.au.vib(VIBE[bR]);
        if (!rm) { this.rays(bR === 'L' ? 'prism' : 'gold', 0.7, 1300, r.top - o.top + r.height / 2); this.fx.burstRect({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }, 70, { cols: COLS[bR], speed: 460, g: 260 }); }
        for (const m of this.mcs) if (m !== el) A(m, [{ opacity: 0.4 }, { opacity: 1 }], { dur: 400, delay: 500 });
      });
    }
    this.seq.at(tb + (big ? (rm ? 600 : 1500) : rm ? 100 : 500), () => this.multiSummary());
  }
  turnMini(i, big) {
    const el = this.mcs[i], c = this.cards[i], ri = rIdx(c.rarity), rm = this.rm;
    const flip = el.querySelector('.mc-flip');
    if (rm) { el.classList.add('turned'); return; }
    A(flip, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { dur: big ? 620 : 420, ease: big ? E.s5 : E.s62 });
    if (ri >= 2) { A(el.querySelector('.mc-glow'), [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: ri >= 3 ? 0.6 : 0.3 }], { dur: 700 }); const r = el.getBoundingClientRect(), o = this.op.getBoundingClientRect(); this.fx.glintsRing({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }, 4 + ri * 2, { cols: COLS[c.rarity], pad: 10, size: [5, 10] }); }
    if (ri >= 2 && !big) this.au.tick();
  }
  multiSummary() {
    if (this.phase === 'multi-sum') return;
    this.phase = 'multi-sum'; this.emit('summary');
    const g = this.g, rm = this.rm, cards = this.cards;
    this.q('.hud .all').hidden = true; this.q('.ffbtn').hidden = true; this.hint('', '');
    for (const p of this.multiPacks || []) p.pk.el.style.visibility = 'hidden';
    const order = cards.map((c, i) => i).sort((a, b) => rIdx(cards[b].rarity) - rIdx(cards[a].rarity) || a - b);
    let top = order.filter((i) => rIdx(cards[i].rarity) >= 3).slice(0, 3); if (!top.length) top = [order[0]];
    const tally = {}; for (const c of cards) tally[c.rarity] = (tally[c.rarity] || 0) + 1;
    const parts = ['L', 'UR', 'SR', 'R'].filter((r) => tally[r]).map((r) => `<b style="--ec:${ED_COLOR[r]}">${gemSVG(r)}${tally[r]} ${EDITION[r]}</b>`);
    const rest = (tally.C || 0) + (tally.U || 0);
    const newN = cards.filter((c) => c.isNew).length, gained = cards.filter((c) => this.copyFate(c) === 'shatter').reduce((s, c) => s + SHARDS[c.rarity], 0);
    const bR = cards[order[0]].rarity;
    this.sumEl.innerHTML = `<div class="s-top"><h2><span class="ed" style="--ec:${ED_COLOR[bR]}">${gemSVG(bR)}${EDITION[bR]}</span><span class="who">${esc(cards[order[0]].name)}, ${esc(cards[order[0]].group)}</span></h2><p class="sub">${cards[order[0]].firstLine ? `${esc(cards[order[0]].firstLine)} · ` : ''}1 in ${ONE_IN[bR]} cards</p></div>
      <div class="toprow"></div><p class="tally">${parts.join('<i>·</i>')}${rest ? `<i>·</i><span>${rest} more</span>` : ''}</p><div class="mgrid"></div>
      <p class="tally t2"><span>${newN} new</span>${gained ? `<i>·</i><span class="sh">+${gained} shards from copies</span>` : ''}<i>·</i><span>5 packs</span></p>
      <div class="s-act"><button type="button" class="btn pri again">Open 5 more</button><button type="button" class="btn done">Done</button></div>`;
    this.sumEl.classList.add('on', 'm');
    if (rIdx(bR) >= 2) { const d = document.createElement('div'); d.className = 'sub-lad'; d.appendChild(this.ladder(cards[order[0]], 15)); this.sumEl.querySelector('.s-top').appendChild(d); }
    const tr = this.sumEl.querySelector('.toprow'), tw = top.length === 1 ? 140 : top.length === 2 ? 118 : Math.round(Math.min(100, (g.col - 48) / 3));
    top.forEach((i) => { const w = document.createElement('div'); w.className = 'tp'; w.appendChild(this.M.cardEl({ ...cards[i] }, { w: tw })); tr.appendChild(w); });
    const mg = this.sumEl.querySelector('.mgrid');
    const restI = order.filter((i) => !top.includes(i));
    const mw = Math.round(Math.min(48, (g.col - 40) / 6.9));
    restI.forEach((i) => { const w = document.createElement('div'); w.className = `mg r-${cards[i].rarity}`; w.appendChild(this.M.cardEl({ ...cards[i] }, { w: mw })); w.insertAdjacentHTML('beforeend', `<em>${cards[i].isNew ? 'New' : `x${cards[i].copies}`}</em>`); mg.appendChild(w); });
    for (const m of this.mcs || []) A(m, [{ opacity: 1 }, { opacity: 0 }], { dur: rm ? 200 : 300 }).finished.then(() => (m.style.visibility = 'hidden'));
    A(this.sumEl, [{ opacity: 0 }, { opacity: 1 }], { dur: rm ? 200 : 360 });
    for (const [k, n2] of [...this.sumEl.querySelectorAll('.s-top > *, .toprow > *, .tally, .mgrid, .s-act')].entries()) A(n2, [{ opacity: 0, transform: 'translate3d(0,12px,0)' }, { opacity: 1, transform: 'none' }], { dur: rm ? 200 : 480, delay: rm ? 0 : 120 + k * 70, ease: E.out });
    this.heldEl = tr.firstElementChild?.firstElementChild || null;
    this.maskEls = [{ all: '.sum .tp', inset: 0.02 }, { all: '.sum .mg', inset: 0.02 }, { all: '.multi .mc', inset: 0.02 }];
    this.sumEl.querySelector('.again').addEventListener('click', () => { this.emit('again'); this.start({ ...this.sc }); });
    this.sumEl.querySelector('.done').addEventListener('click', () => this.onExit('done'));
    later(rm ? 220 : 900, () => this.emit('summary:ready'));
  }
}

/** Light sprites, painted once on a canvas and used as plain images: rays (white, warm, prism) and a stage beam. A rotating plain image
 *  is cheap to composite; a rotating layer under a CSS mask or clip-path is not (measured on the Full Art moment). */
const SPRITES = new Map();
export function raySprite(kind) {
  if (SPRITES.has(kind)) return SPRITES.get(kind);
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const R = N / 2;
  const cols = kind === 'prism' ? ['255,110,170', '255,206,110', '130,255,190', '110,196,255', '190,146,255'] : kind === 'white' ? ['255,244,230'] : ['255,210,128'];
  const rays = kind === 'prism' ? 15 : 18;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, w = (kind === 'prism' ? 0.09 : 0.06) * (0.7 + ((i * 7) % 5) / 8);
    const col = cols[i % cols.length], al = kind === 'white' ? 0.42 : 0.55;
    const g = x.createRadialGradient(R, R, 0, R, R, R);
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.1, `rgba(${col},${al * 0.6})`); g.addColorStop(0.32, `rgba(${col},${al})`); g.addColorStop(0.7, `rgba(${col},${al * 0.25})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.moveTo(R, R); x.arc(R, R, R, a - w / 2, a + w / 2); x.closePath(); x.fill();
  }
  const url = c.toDataURL('image/png'); SPRITES.set(kind, url); return url;
}
export function beamSprite(rgb) {
  const k = `beam:${rgb}`; if (SPRITES.has(k)) return SPRITES.get(k);
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  for (let i = 0; i < 6; i++) {
    const s = 1 - i * 0.14, g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, `rgba(${rgb},${0.09 * s})`); g.addColorStop(0.6, `rgba(${rgb},${0.03 * s})`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.beginPath(); x.moveTo(64 - 3 * s, 0); x.lineTo(64 + 3 * s, 0); x.lineTo(64 + 64 * s, 256); x.lineTo(64 - 64 * s, 256); x.closePath(); x.fill();
  }
  const url = c.toDataURL('image/png'); SPRITES.set(k, url); return url;
}
/** Four colours of a photo (a 2 x 2 average), so a copy's shards are made of the card itself. */
function photoColors(url) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = 2; c.height = 2; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 2, 2); const d = x.getImageData(0, 0, 2, 2).data; const out = []; for (let i = 0; i < 16; i += 4) out.push(`rgb(${d[i]},${d[i + 1]},${d[i + 2]})`); res(out); };
    img.onerror = () => res([]); img.src = url;
  });
}
/** The Full Art world: the card's photo drawn once on a 36 x 56 canvas around its focal point, used as a stretched background. */
const WORLD = new Map();
function worldImage(url, stem) {
  if (WORLD.has(url)) return WORLD.get(url);
  const p = new Promise((res) => {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => {
      // C1 fix 4: the world is the backdrop, never the skin: the left and right 22 % of the photo's top 55 %, mirrored into a
      // small field, desaturated to .7, then scaled up 1.6 x once (a soft, dark stage colour, no face in it)
      const c = document.createElement('canvas'); c.width = 24; c.height = 38; const x = c.getContext('2d');
      const sw = img.width * 0.22, sh = img.height * 0.55;
      try { x.filter = 'saturate(.7)'; } catch { /* no canvas filter: full saturation */ }
      x.drawImage(img, 0, 0, sw, sh, 0, 0, 12, 38);
      x.drawImage(img, img.width - sw, 0, sw, sh, 12, 0, 12, 38);
      const c2 = document.createElement('canvas'); c2.width = 120; c2.height = 190; const x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high';
      x2.translate(60, 95); x2.scale(1.6, 1.6); x2.drawImage(c, -60, -95, 120, 190);
      res(c2.toDataURL('image/png'));
    };
    img.onerror = () => res('');
    img.src = url;
  });
  WORLD.set(url, p); return p;
}
