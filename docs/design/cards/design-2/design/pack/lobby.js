// The lobby's "Your packs" block: the waiting stock (up to 5) as a hand of real packs. The next pack stands in front; the others fan
// out behind it in opening order, so the Golden pack is visible while it waits its turn ("3rd in line"). Packs are identical inside:
// the hand only shows the order (today's rule: every 10th pack opened is golden). See DESIGN-PACK.md for the pick-any-pack proposal.
import { createPack } from './pack.js';
import { gemSVG } from './gems.js';

const MASCOT = new URL('../../context/kit/img/mascot.png', import.meta.url).href;
const ordinal = (n) => (n === 1 ? 'next' : n === 2 ? '2nd in line' : n === 3 ? '3rd in line' : `${n}th in line`);

export class Lobby {
  constructor(root, { stock = 5, toGolden = 3, onOpen, onOpen5 } = {}) {
    this.root = root; this.stock = Math.max(0, Math.min(5, stock)); this.toGolden = toGolden; this.onOpen = onOpen; this.onOpen5 = onOpen5;
    this.tilt = { x: 0, y: 0, tx: 0, ty: 0, mouse: false };
    this.build();
    this.alive = true; this.t0 = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }
  destroy() { this.alive = false; this.root.innerHTML = ''; }
  build() {
    const goldenIn = this.toGolden, inHand = goldenIn >= 1 && goldenIn <= this.stock;
    this.root.innerHTML = `
<div class="lb">
  <header class="lb-top"><span class="brand"><img src="${MASCOT}" alt="" width="26" height="26">KPOPCARDS</span>
    <span class="pill"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>${this.stock}/5</span>
    <span class="av" aria-label="Your profile">M</span></header>
  <main class="lb-main">
    <div class="lb-head"><h1>Your packs</h1><p><b>${this.stock} of 5</b> ready · next pack in 4:12</p></div>
    <div class="hand" role="button" tabindex="0" aria-label="Open the next pack${inHand && goldenIn === 1 ? ', a Golden pack' : ''}"></div>
    <div class="dots" aria-hidden="true">${Array.from({ length: 5 }, (_, k) => `<i class="${k < this.stock ? 'on' : ''}${k === goldenIn - 1 && k < this.stock ? ' g' : ''}"></i>`).join('')}</div>
    <p class="lb-golden">${gemSVG('R')}<span><b>Golden pack ${goldenIn === 1 ? 'is next' : `in ${goldenIn}`}</b> · its card 5 is Holo or better</span></p>
    <div class="lb-act"><button type="button" class="pri open">${goldenIn === 1 ? 'Open the golden pack' : 'Open a pack'}</button><button type="button" class="sec open5">Open 5</button></div>
    <div class="lb-chips"><span class="ch"><i class="ring"></i><span><b>4:12</b> next pack</span></span><span class="ch"><span><b>18 packs</b> to a sure Gold</span></span></div>
  </main>
  <nav class="lb-tabs" aria-label="Sections">${['Lobby', 'Collection', 'Missions', 'Ranking', 'Help'].map((t, k) => `<span class="${k ? '' : 'on'}"><i></i>${t}</span>`).join('')}</nav>
</div>`;
    const hand = this.root.querySelector('.hand');
    // round 2 (C1): the Golden pack no longer hides in the fan. The regular packs form the hand (the next one in front); the Golden
    // pack stands apart on the right, whole, with its place in line. When it is next, it is the front pack itself.
    const gk = inHand ? goldenIn - 1 : -1;
    const regs = []; for (let k = 0; k < this.stock; k++) if (k !== gk || gk === 0) regs.push(k);
    const aside = gk > 0;
    const W = Math.round(Math.min(aside ? 124 : 140, innerWidth * (aside ? 0.32 : 0.36))), H = Math.round(W / 0.6);
    const GW = Math.round(W * 0.92), GH = Math.round(GW / 0.6);
    hand.style.height = `${H + 44}px`;
    this.packs = [];
    const step = aside ? 22 : 46, fan = Math.min(regs.length - 1, 4) * step, total = W + fan + (aside ? 18 + GW : 0);
    const x0 = `calc(50% - ${total / 2}px)`;
    for (let j = regs.length - 1; j >= 0; j--) {
      const k = regs[j], golden = k === gk;
      const pk = createPack({ w: W, kind: golden ? 'golden' : 'regular', theme: 'all', lot: 'ABCDE'[k] });
      const x = j * step, y = -j * 6, rot = j * 2.2, sc = 1 - j * 0.03;
      const wrap = document.createElement('div'); wrap.className = `hp${j === 0 ? ' front' : ''}${golden ? ' golden' : ''}`;
      wrap.style.cssText = `width:${W}px;height:${H}px;left:${x0};top:34px;transform:translate3d(${x}px,${y}px,0) rotate(${rot}deg) scale(${sc});z-index:${10 - j}`;
      pk.el.style.left = '0'; pk.el.style.top = '0';
      wrap.appendChild(pk.el);
      if (j === 0) wrap.insertAdjacentHTML('beforeend', `<span class="tag">${golden ? 'Golden \u00B7 next' : 'Next'}</span>`);
      hand.appendChild(wrap);
      this.packs.unshift({ pk, k: j, wrap });
    }
    if (aside) {
      const pk = createPack({ w: GW, kind: 'golden', theme: 'all', lot: 'G' });
      const wrap = document.createElement('div'); wrap.className = 'hp golden aside';
      wrap.style.cssText = `width:${GW}px;height:${GH}px;left:calc(${x0} + ${W + fan + 18}px);top:${34 + H - GH}px;transform:rotate(5deg);z-index:12`;
      pk.el.style.left = '0'; pk.el.style.top = '0';
      wrap.appendChild(pk.el);
      wrap.insertAdjacentHTML('beforeend', `<span class="tag g">Golden \u00B7 ${ordinal(goldenIn)}</span>`);
      hand.appendChild(wrap);
      this.packs.push({ pk, k: 1, wrap });
    }
    const open = () => this.onOpen && this.onOpen({ golden: goldenIn === 1, stock: this.stock });
    hand.addEventListener('click', open);
    hand.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    this.root.querySelector('.open').addEventListener('click', open);
    this.root.querySelector('.open5').addEventListener('click', () => this.onOpen5 && this.onOpen5());
    this.root.querySelector('.lb').addEventListener('pointermove', (e) => {
      const r = hand.getBoundingClientRect();
      this.tilt.mouse = true; this.tilt.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)); this.tilt.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    });
  }
  /** for screenshots: hold the light at lx, ly */
  hold(lx, ly) { this.tilt.mouse = true; this.tilt.tx = lx; this.tilt.ty = ly; this.tilt.x = lx; this.tilt.y = ly; }
  loop(now) {
    if (!this.alive) return;
    const T = this.tilt, rm = document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!T.mouse && !rm) { const t = now / 1000; T.tx = Math.sin(t * 0.5) * 0.5; T.ty = Math.cos(t * 0.37) * 0.25; }
    T.x += (T.tx - T.x) * 0.08; T.y += (T.ty - T.y) * 0.08;
    for (const p of this.packs) {
      const front = p.k === 0;
      p.pk.pose(rm ? 0 : T.x * (front ? 0.7 : 0.35), rm ? 0 : T.y * (front ? 0.7 : 0.35), front ? now - this.t0 : 0, 1, rm || !front);
      p.pk.light(T.x * 1.1 + p.k * 0.12, T.y * 1.1);
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}
