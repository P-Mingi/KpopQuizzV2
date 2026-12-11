// KpopCards DESIGN-2, the FINAL card module (F): direction B "Collector Foil" with direction A's Holo and Era.
// One ES module, no framework, no network: fonts are local files next to this module, every texture is generated here
// (canvas noise and dot films, SVG patterns, CSS gradients, the Era two-ink bake). Written from scratch for this project;
// the Holo and Era are ported from direction A (our own work, designer D1-A) into this module's light model.
//
// The ladder is a ladder of print materials, each catching light in its own way:
//   Standard  matte art paper, printed info strip          (B: no foil, a satin sheen)
//   Stage     spun steel frame, stage-light rays            (B: radial brushed highlight that turns with the light)
//   Holo      Light Ocean film on a chrome board            (A: silver board, halftone lightstick dots, rainbow band, hot spot)
//   Era       pearl lenticular era poster                   (A: two-ink violet poster with the photo year, flips to colour)
//   Gold      engraved gold                                 (B: gold frame with a guilloche braid, black enamel plate)
//   Full Art  borderless prism stage                        (B, with A's aura rings, spotlight beam and prism flares)
//
// Motion: setLight writes three numbers (--lx, --ly, --lo) on the card's moving layers only; every moving layer reads them only
// inside a transform or an opacity. Cards built without `live` never move and carry no will-change and no blend mode.

export const DIRECTION = { id: 'F', name: 'Collector Foil, final' };

const RARITIES = ['C', 'U', 'R', 'SR', 'UR', 'L'];
const LABEL = { C: 'Standard', U: 'Stage', R: 'Holo', SR: 'Era', UR: 'Gold', L: 'Full Art' };
const EDITION = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
const RARITY_OF_EDITION = { std: 'C', stage: 'U', holo: 'R', era: 'SR', gold: 'UR', full: 'L' };
const RATE = { C: '60%', U: '24%', R: '10%', SR: '4.5%', UR: '1.2%', L: '0.3%' };
const GROUP_DEBUT = { BLACKPINK: 2016, aespa: 2020, 'Stray Kids': 2018, 'LE SSERAFIM': 2022, ATEEZ: 2018, ITZY: 2019, '(G)I-DLE': 2018, TWICE: 2015, IVE: 2021 };
// The product's gem shapes (circle, diamond, 4-point star, 5-point star, crown, double sparkle), kept as the scan device.
const GEM = {
  C: '<circle cx="12" cy="12" r="6.5"/>',
  U: '<path d="M12 3.5l7.5 8.5-7.5 8.5L4.5 12z"/>',
  R: '<path d="M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z"/>',
  SR: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>',
  UR: '<path d="M3.5 18.5h17l-1.4-10-4.6 4.2L12 5.5l-2.5 7.2-4.6-4.2zM4 20h16v1.5H4z"/>',
  L: '<path d="M10 2l1.9 6.1L18 10l-6.1 1.9L10 18l-1.9-6.1L2 10l6.1-1.9zM18.5 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
};

// Round 2 (C1 fix 10, owner decision pending): an original Gold mark, a faceted ingot, offered beside the crown. Pick it with
// opts.gemSet = 'new' (cardEl, ladderEl). The crown stays the default until the owner decides.
const GEM_NEW = { ...GEM, UR: '<path d="M7.3 6.2h9.4l2.9 4.9H4.4z"/><path d="M3.9 12.4h16.2l1.9 6.2H2z"/>' };
const gemSet = (set) => (set === 'new' ? GEM_NEW : GEM);

/* ------------------------------------------------------------------ assets */
let assetBase = new URL('../../../context/', import.meta.url);
export function setAssetBase(url) { assetBase = new URL(url, location.href); }
const photoUrl = (card) => (card.src ? card.src : new URL(card.file || `assets/cards/${card.stem}-2x.webp`, assetBase).href);
const MASCOT = new URL('./mascot.png', import.meta.url).href;
const FONT = (f) => new URL(`./fonts/${f}`, import.meta.url).href;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rarityOf = (card) => card.rarity || RARITY_OF_EDITION[card.edition] || 'C';
function focal(card) {
  const m = /-(\d{1,3})-(\d{1,3})$/.exec(card.stem || '');
  return m ? [clamp(+m[1], 0, 100), clamp(+m[2], 0, 100)] : [50, 30];
}
function reduced() {
  return document.documentElement.classList.contains('rm') || !!document.querySelector('.rm .kb, .kb.rm') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/* ------------------------------------------------------------------ generated textures (drawn once per page) */
let TEX = null;
function canvasTile(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); paint(g, size);
  return c.toDataURL('image/png');
}
// seeded random so every page load draws the same textures
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

function makeTextures() {
  // 1. paper grain (Standard): soft fibre noise, 128 px tile shown at 64 css px
  const grain = canvasTile(128, (g, n) => {
    const r = rng(7), d = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = r(); const k = i * 4;
      const dark = v < 0.5; d.data[k] = d.data[k + 1] = d.data[k + 2] = dark ? 60 : 255;
      d.data[k + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 34);
    }
    g.putImageData(d, 0, 0);
    // a few longer fibres
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = r() * n, y = r() * n, a = r() * Math.PI, l = 4 + r() * 10;
      g.strokeStyle = `rgba(${r() < 0.5 ? '90,80,60' : '255,255,255'},${0.08 + r() * 0.1})`; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  // 2. metal glitter (Gold): sparse bright specks, 96 px tile shown at 48 css px
  const glitter = canvasTile(96, (g, n) => {
    const r = rng(23);
    for (let i = 0; i < 150; i++) {
      const x = r() * n, y = r() * n, s = r();
      g.fillStyle = s > 0.85 ? 'rgba(255,252,236,.95)' : s > 0.5 ? 'rgba(255,240,200,.55)' : 'rgba(90,60,10,.35)';
      g.fillRect(x, y, s > 0.9 ? 1.6 : 1, s > 0.9 ? 1.6 : 1);
    }
  });
  // 3. guilloche braid (Gold): 6 sine strands that follow the frame band of a rounded rectangle
  const guil = (stroke, w, dx) => {
    // round 2 (C1 fix 4): the band is 8.5 units on the sides and the top, 6.6 at the bottom
    const W = 100, H = 154.5, inset = 4.25, rad = 3.6, A = 2.0, lambda = 5.4;
    const pts = sampleRoundRect(inset, inset, W - 2 * inset, H - inset - 3.3, rad, 0.45);
    let paths = '';
    for (let k = 0; k < 6; k++) {
      const ph = (k * Math.PI) / 3;
      let d = '';
      pts.forEach((p, j) => {
        const o = A * Math.sin((2 * Math.PI * p.s) / lambda + ph);
        const x = p.x + p.nx * o + dx, y = p.y + p.ny * o + dx;
        d += `${j ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
      });
      paths += `<path d="${d}Z"/>`;
    }
    // two plain rules: the outer and the inner edge of the band
    const r1 = `<rect x="${0.9 + dx}" y="${0.9 + dx}" width="${W - 1.8}" height="${H - 1.8}" rx="3.9"/><rect x="${7.6 + dx}" y="${7.6 + dx}" width="${W - 15.2}" height="${H - 13.3}" rx="1.2"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 154.5" preserveAspectRatio="none"><g fill="none" stroke="${stroke}" stroke-width="${w}">${paths}${r1}</g></svg>`;
  };
  // 4. card back lattice
  const lattice = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><path d="M10 0L20 10L10 20L0 10Z" fill="none" stroke="rgba(255,255,255,.07)" stroke-width=".6"/><circle cx="10" cy="10" r="1.1" fill="rgba(255,255,255,.10)"/></svg>`;
  const ringSvg = (hole, m = 0) => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 154.5" preserveAspectRatio="none"><path fill="#000" fill-rule="evenodd" d="M${m} ${m}H${100 - m}V${154.5 - m}H${m}Z ${hole}"/></svg>`);
  const f = (v) => +v.toFixed(2);
  // Stage: the chamfered window, at the mint rim's outer edge
  const sU = (() => { const x0 = 4.85, y0 = 4.85, x1 = 95.15, y1 = 149.65, t = 7.3, b = 4.3; return `M${f(x0 + t)} ${y0}H${f(x1 - t)}L${x1} ${f(y0 + t)}V${f(y1 - b)}L${f(x1 - b)} ${y1}H${f(x0 + b)}L${x0} ${f(y1 - b)}V${f(y0 + t)}Z`; })();
  // Gold: the window with its four notched corners
  const sUR = (() => { const x0 = 8.5, y0 = 8.5, x1 = 91.5, y1 = 147.9, n = 3.4; return `M${f(x0 + n)} ${y0}H${f(x1 - n)}A${n} ${n} 0 0 0 ${x1} ${f(y0 + n)}V${f(y1 - n)}A${n} ${n} 0 0 0 ${f(x1 - n)} ${y1}H${f(x0 + n)}A${n} ${n} 0 0 0 ${x0} ${f(y1 - n)}V${f(y0 + n)}A${n} ${n} 0 0 0 ${f(x0 + n)} ${y0}Z`; })();
  TEX = {
    ringU: ringSvg(sU), ringUR: ringSvg(sUR),
    grain: `url("${grain}")`,
    glitter: `url("${glitter}")`,
    guilDark: svgUrl(guil('rgba(74,46,6,.62)', 0.16, 0)),
    guilLight: svgUrl(guil('rgba(255,248,214,.85)', 0.14, -0.18)),
    lattice: svgUrl(lattice),
  };
}
// points along a rounded rectangle at a fixed step, with the inward normal and the distance along the path
function sampleRoundRect(x, y, w, h, r, step) {
  const segs = [];
  const line = (x0, y0, x1, y1, nx, ny) => segs.push({ len: Math.hypot(x1 - x0, y1 - y0), at: (t) => ({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx, ny }) });
  const arc = (cx, cy, a0) => segs.push({ len: (Math.PI / 2) * r, at: (t) => { const a = a0 + (t * Math.PI) / 2; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: -Math.cos(a), ny: -Math.sin(a) }; } });
  line(x + r, y, x + w - r, y, 0, 1); arc(x + w - r, y + r, -Math.PI / 2);
  line(x + w, y + r, x + w, y + h - r, -1, 0); arc(x + w - r, y + h - r, 0);
  line(x + w - r, y + h, x + r, y + h, 0, -1); arc(x + r, y + h - r, Math.PI / 2);
  line(x, y + h - r, x, y + r, 1, 0); arc(x + r, y + r, Math.PI);
  const total = segs.reduce((a, s) => a + s.len, 0);
  const n = Math.round(total / step), out = [];
  for (let i = 0; i < n; i++) {
    let s = (i / n) * total, k = 0;
    while (s > segs[k].len && k < segs.length - 1) { s -= segs[k].len; k++; }
    const p = segs[k].at(s / segs[k].len); p.s = (i / n) * total; out.push(p);
  }
  return out;
}

/* ------------------------------------------------------------------ SVG defs shared by every card (gradients, the Era duotone) */
function ensureDefs() {
  if (document.getElementById('kb-defs')) return;
  const d = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  d.id = 'kb-defs'; d.setAttribute('aria-hidden', 'true'); d.setAttribute('width', '0'); d.setAttribute('height', '0');
  d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = `<defs>
    <linearGradient id="kb-gg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3C4"/><stop offset=".5" stop-color="#F2C24E"/><stop offset="1" stop-color="#B07A12"/></linearGradient>
    <linearGradient id="kb-gg-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF8CB8"/><stop offset=".3" stop-color="#FFD37A"/><stop offset=".55" stop-color="#9CF7B6"/><stop offset=".78" stop-color="#8FD8FF"/><stop offset="1" stop-color="#C9A6FF"/></linearGradient>
 <linearGradient id="kb-gg-gold-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8B21C"/><stop offset="1" stop-color="#9A6500"/></linearGradient>
    <linearGradient id="kb-gg-prism-d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E8457A"/><stop offset=".35" stop-color="#D98A00"/><stop offset=".6" stop-color="#12A877"/><stop offset=".8" stop-color="#2F80ED"/><stop offset="1" stop-color="#9B59D9"/></linearGradient>
    <linearGradient id="kb-gg-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8FFE2"/><stop offset=".55" stop-color="#4BE3A3"/><stop offset="1" stop-color="#1E9E6C"/></linearGradient>
  </defs>`;
  document.body.prepend(d);
}

function ensureDefsLater() { if (document.body && !document.getElementById('kb-defs')) ensureDefs(); }
/* ------------------------------------------------------------------ the stylesheet */
function css(T) {
  return `
@property --lx{syntax:"<number>";inherits:false;initial-value:0}
@property --ly{syntax:"<number>";inherits:false;initial-value:0}
@property --lo{syntax:"<number>";inherits:false;initial-value:0}
@font-face{font-family:"KB Archivo";src:url("${FONT('archivo-latin-wdth.woff2')}") format("woff2");font-weight:100 900;font-stretch:62% 125%;font-display:block}
@font-face{font-family:"KB Mono";src:url("${FONT('martian-mono-latin-wdth.woff2')}") format("woff2");font-weight:100 800;font-stretch:75% 112.5%;font-display:block}
@font-face{font-family:"KB Sans";src:url("${FONT('dm-sans-latin-opsz.woff2')}") format("woff2");font-weight:100 1000;font-display:block}

.kb{--fx:50%;--fy:30%;position:relative;display:block;flex:none;container-type:inline-size;color:#fff;
  font-synthesis:none;-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;text-align:left;line-height:1}
.kb *,.kb *::before,.kb *::after{box-sizing:border-box}
.kb i,.kb b,.kb em,.kb span{font-style:normal}
.kb-tilt{position:absolute;inset:0;border-radius:4.8cqi;box-shadow:0 .35cqi .7cqi rgba(0,0,0,.32),0 3cqi 7cqi -2cqi rgba(0,0,0,.5)}
.kb-live .kb-tilt{will-change:transform}
.kb-face{position:absolute;inset:0;border-radius:inherit;overflow:hidden;isolation:isolate;background:#0D0B12}
.kb-l{position:absolute;inset:0;pointer-events:none;display:block}
.kb-win{position:absolute;overflow:hidden;background:#1a1720}
.kb-ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:var(--fx) var(--fy);transform:scale(var(--zs,1));transform-origin:var(--fx) var(--fy);display:block;max-width:none}

/* moving layers: they exist on every card but only a live (or lit) card moves them */
.kb-glare{inset:-60%;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.5),rgba(255,255,255,.14) 9%,rgba(255,255,255,0) 24%);opacity:0;z-index:40}
.kb-lit .kb-glare{transform:translate3d(calc(var(--lx) * 34cqi),calc(var(--ly) * 52cqi),0);opacity:calc(var(--lo) * var(--gmax,.5))}
.kb-live .kb-glare,.kb-live .kb-mv{will-change:transform,opacity}

/* the light band: a static container masked to a pattern (dots, etched lines, rings) and, over it, one oversized gradient that carries
   a soft band of colour and slides with the light. The pattern stays put, the band moves: the pattern lights up where the band crosses it. */
.kb-band{overflow:hidden}
.kb-sw{position:absolute;inset:-70%;transform:translate3d(var(--b0x,0cqi),var(--b0y,0cqi),0)}
.kb-lit .kb-sw{transform:translate3d(calc(var(--b0x,0cqi) + var(--lx) * var(--bmx,62cqi)),calc(var(--b0y,0cqi) + var(--ly) * var(--bmy,70cqi)),0)}
.kb-live .kb-sw{will-change:transform}
.kb-ring{overflow:hidden;-webkit-mask:var(--ring) 0 0/100% 100% no-repeat;mask:var(--ring) 0 0/100% 100% no-repeat}

/* ---------------- the type block: one place on every edition (name, then gem + edition word, then the meta line) */
.kb-txt{position:absolute;left:11cqi;right:8.5cqi;bottom:0;height:0;z-index:30;pointer-events:none}
.kb-name{position:absolute;left:0;right:0;bottom:calc(14cqi + max(14px,7cqi) + 1.6cqi);display:block;font-family:"KB Archivo";font-weight:850;font-stretch:72%;
  font-size:max(13px,var(--nf,11cqi));line-height:.92;letter-spacing:.004em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:clip;padding-top:.06em}
.kb-ed{position:absolute;left:0;right:0;bottom:14cqi;height:max(14px,7cqi);display:flex;align-items:center;gap:1.7cqi;font-family:"KB Archivo";font-weight:800;font-stretch:100%;
  font-size:max(10.5px,5cqi);letter-spacing:.13em;text-transform:uppercase;white-space:nowrap}
.kb-gem{width:max(14px,7cqi);height:max(14px,7cqi);flex:none;fill:currentColor;overflow:visible}
.kb-ed > span{overflow:hidden;text-overflow:clip;min-width:0}
.kb-ed em{flex:none;font-family:"KB Mono";font-weight:600;font-stretch:85%;font-size:max(9px,3.9cqi);letter-spacing:.02em;line-height:1;padding:.9cqi 1.9cqi .8cqi;border-radius:99px;background:#fff;color:#130F1E;margin-left:.4cqi}
.kb-meta{position:absolute;left:0;right:0;bottom:7.6cqi;display:flex;justify-content:space-between;align-items:baseline;gap:2cqi;font-family:"KB Mono";font-weight:500;font-stretch:85%;
  font-size:max(9.5px,3.9cqi);line-height:1.15;letter-spacing:.035em;text-transform:uppercase;white-space:nowrap}
.kb-meta span:first-child{overflow:hidden;text-overflow:clip;min-width:0}
.kb-meta .kb-no{flex:none;font-variant-numeric:tabular-nums}
.kb-meta .kb-no-s{display:none}
.kb-miss{display:none}


/* =================================================================== STANDARD: matte art paper */
.ed-std .kb-face{background:#E8E1D3}
.std-paper{background:${T.grain} 0 0/64px 64px,radial-gradient(130% 90% at 24% 8%,#F4EFE6 0%,#EAE3D5 55%,#DED5C4 100%)}
.std-win{left:4.6cqi;right:4.6cqi;top:4.6cqi;bottom:35cqi;border-radius:1.2cqi;box-shadow:0 0 0 .32cqi rgba(30,24,36,.55),0 0 0 .9cqi rgba(255,255,255,.55)}
.std-print{top:auto;left:4.6cqi;right:4.6cqi;bottom:4.6cqi;height:30.4cqi;background:linear-gradient(180deg,rgba(0,0,0,.035),rgba(0,0,0,0) 30%)}
.std-sheen{inset:-50%;background:linear-gradient(104deg,rgba(255,255,255,0) 44%,rgba(255,255,255,.2) 50%,rgba(255,255,255,0) 56%);opacity:0;z-index:35}
.kb-lit.ed-std .std-sheen{transform:translate3d(calc(var(--lx) * 42cqi),0,0);opacity:calc(.25 + var(--lo) * .75)}
.ed-std{--gmax:.22}
.ed-std .kb-name{color:#1B1722}
.ed-std .kb-ed{color:#403A4C}
.ed-std .kb-gem{color:#666D7E;stroke:#3a3542;stroke-width:.6}
.ed-std .kb-meta{color:#5A5466}

/* =================================================================== STAGE: spun steel and stage-light rays */
.ed-stage .kb-face{background:#9AA3A8}
.stg-steel{background:
  repeating-conic-gradient(from 0deg at 50% -38%,rgba(255,255,255,.16) 0deg .28deg,rgba(0,0,0,.10) .28deg .56deg),
  linear-gradient(97deg,#6F797F 0%,#BCC5CA 15%,#7E888E 30%,#C3CBD0 48%,#87919A 64%,#C7CFD3 82%,#6C767C 100%)}
.stg-rays{left:-40%;top:-40%;width:180%;height:180%;transform-origin:50% 2.2%;
  background:conic-gradient(from 0deg at 50% 2.2%,rgba(255,255,255,0) 0deg 147deg,rgba(255,255,255,.9) 150deg,rgba(255,255,255,0) 153deg,rgba(255,255,255,0) 157deg,
  rgba(200,255,232,.85) 160deg,rgba(255,255,255,0) 163deg,rgba(255,255,255,0) 167deg,rgba(255,255,255,.7) 169.5deg,rgba(255,255,255,0) 172deg,rgba(255,255,255,0) 188deg,
  rgba(255,255,255,.7) 190.5deg,rgba(255,255,255,0) 193deg,rgba(255,255,255,0) 197deg,rgba(200,255,232,.85) 200deg,rgba(255,255,255,0) 203deg,rgba(255,255,255,0) 207deg,
  rgba(255,255,255,.9) 210deg,rgba(255,255,255,0) 213deg,rgba(255,255,255,0) 360deg)}
.kb-lit .stg-rays{transform:rotate(calc(var(--lx) * -13deg));opacity:calc(.7 + var(--lo) * .3)}
.stg-streak{inset:-50%;background:linear-gradient(100deg,rgba(255,255,255,0) 44%,rgba(255,255,255,.35) 48.5%,rgba(255,255,255,.95) 50%,rgba(255,255,255,.35) 51.5%,rgba(255,255,255,0) 56%);opacity:0}
.kb-lit .stg-streak{transform:translate3d(calc(var(--lx) * 50cqi),0,0);opacity:calc(var(--lo) * .95)}
.stg-rim{left:4.85cqi;right:4.85cqi;top:4.85cqi;bottom:4.85cqi;background:linear-gradient(180deg,#C8FFE9,#4BE3A3 40%,#1C9C6B 70%,#7DF3C4);
  clip-path:polygon(7.3cqi 0,calc(100% - 7.3cqi) 0,100% 7.3cqi,100% calc(100% - 4.3cqi),calc(100% - 4.3cqi) 100%,4.3cqi 100%,0 calc(100% - 4.3cqi),0 7.3cqi)}
.stg-win{left:5.5cqi;right:5.5cqi;top:5.5cqi;bottom:5.5cqi;clip-path:polygon(7cqi 0,calc(100% - 7cqi) 0,100% 7cqi,100% calc(100% - 4cqi),calc(100% - 4cqi) 100%,4cqi 100%,0 calc(100% - 4cqi),0 7cqi)}
.stg-plate{top:auto;left:-2cqi;right:-2cqi;bottom:-12cqi;height:47cqi;transform:skewY(4.2deg);transform-origin:0 0;
  background:linear-gradient(180deg,rgba(9,16,15,.80),rgba(7,12,12,.93) 30%,rgba(6,10,10,.96));border-top:.6cqi solid #4BE3A3;box-shadow:0 -1.4cqi 3cqi rgba(75,227,163,.22)}
.ed-stage{--gmax:.3;--ring:${T.ringU}}
.ed-stage .kb-name{color:#fff}
.ed-stage .kb-ed{color:#4BE3A3}
.ed-stage .kb-gem{fill:url(#kb-gg-steel)}
.ed-stage .kb-meta{color:#B9C6C9}

/* =================================================================== HOLO (from direction A): Light Ocean film on a chrome board
   The owner's pick, kept as A drew it: a brushed silver board, the photo in a 4.6 cqi window at x1.26, the Light Ocean dot film
   (lightstick dots on arcs, a halftone that thins round the face) over an iridescent base, a rainbow band and a hot spot, a soft
   rainbow wash on the photo, silver sparkle and a mirror streak on the board, and a navy plate. */
.ed-holo .kb-face{background:linear-gradient(128deg,#F5F8FC 0%,#B9C5D6 18%,#EEF2F8 34%,#93A3BA 52%,#E4EAF3 70%,#A9B7CB 86%,#F2F5FA 100%)}
.ho-brush{background:repeating-linear-gradient(0deg,rgba(255,255,255,.22) 0 .22cqi,rgba(60,80,110,.06) .22cqi .5cqi,transparent .5cqi .8cqi)}
.ho-win,.ho-in{inset:4.6cqi;border-radius:2.4cqi}
.ho-win{box-shadow:0 0 0 .3cqi rgba(70,90,120,.35)}
.ho-rb{position:absolute;inset:-70%;background:repeating-linear-gradient(112deg,#FF6FB1 0%,#FFB067 3.2%,#FFF07A 6.4%,#8CF5A4 9.6%,#5ED8FF 12.8%,#8D8CFF 16%,#E07BFF 19.2%,#FF6FB1 22.4%);
  transform:translate(calc(var(--lx) * 22% - 4%),calc(var(--ly) * 14% - 3%))}
.ho-film .ho-rb{-webkit-mask-image:linear-gradient(112deg,transparent 33%,#000 42%,#000 50%,transparent 59%);mask-image:linear-gradient(112deg,transparent 33%,#000 42%,#000 50%,transparent 59%);opacity:calc(.78 + var(--lo) * .22)}
.ho-wash .ho-rb{-webkit-mask-image:linear-gradient(112deg,transparent 35%,#000 43%,#000 49%,transparent 57%);mask-image:linear-gradient(112deg,transparent 35%,#000 43%,#000 49%,transparent 57%);opacity:calc(.2 + var(--lo) * .24)}
.ho-filmbase{background:linear-gradient(150deg,rgba(255,190,225,.30) 0%,rgba(255,240,190,.22) 22%,rgba(190,255,220,.24) 44%,rgba(180,220,255,.30) 66%,rgba(220,195,255,.28) 88%)}
/* the one blend layer, on a live (focused) Holo only: the film dodges the print under it, so the dots burn bright on dark hair and
   background. Grid cards and opts.blend === false keep plain alpha (the fallback). */
.kb-blend .ho-film{mix-blend-mode:color-dodge}
.ho-hot{position:absolute;inset:-50%;background:radial-gradient(circle at 50% 50%,#fff 0,rgba(255,255,255,.95) 5%,rgba(255,240,250,.7) 9%,rgba(255,170,220,.42) 13%,rgba(255,236,140,.36) 16%,rgba(140,240,190,.3) 19%,rgba(120,200,255,.26) 22%,rgba(180,150,255,.16) 25%,transparent 30%);
  transform:translate(calc(var(--lx) * 26% - 9%),calc(var(--ly) * 26% - 12%));opacity:calc(.22 + var(--lo) * .78)}
/* the chrome board: silver sparkle only (the rainbow rim is the Full Art's), one mirror streak runs round the frame (on the board,
   under the window, so it needs no ring mask; the board dots are baked on the ring only) */
.ho-fdbase{background:rgba(255,255,255,.42)}
.ho-fdots .ho-hot{opacity:calc(.3 + var(--lo) * .7)}
.ho-streak{position:absolute;inset:-60%;background:linear-gradient(112deg,transparent 43%,rgba(255,255,255,.9) 48.6%,rgba(255,255,255,.9) 49.4%,transparent 55%);transform:translate(calc(var(--lx) * 34% + 6%),calc(var(--ly) * 14%))}
.ho-navy{top:auto;left:4.6cqi;right:4.6cqi;bottom:4.6cqi;height:32cqi;border-radius:0 0 2.4cqi 2.4cqi;background:linear-gradient(180deg,rgba(9,16,36,.86),rgba(6,10,24,.94) 40%,rgba(5,8,20,.97))}
.ho-navy::before{content:"";position:absolute;left:0;right:0;top:0;height:.3cqi;background:linear-gradient(90deg,rgba(220,232,250,.2),rgba(235,243,255,.85) 50%,rgba(220,232,250,.2))}
.ed-holo{--gmax:.55}
.ed-holo .kb-name{color:#fff}
.ed-holo .kb-ed{color:#86C8FF}
.ed-holo .kb-meta{color:rgba(226,236,250,.78)}

/* =================================================================== ERA (from direction A): pearl lenticular, a two-ink era poster
   The owner's pick, kept as A drew it: the photo baked once in two inks (night violet to pearl), the photo year huge in pearl foil,
   lenticular ridges over the whole card, and a tilt to the right that splits the poster into stripes, then flips it to colour. */
.ed-era .kb-face{background:#140A2E}
.er-win{inset:0}
.er-duo.er-css{filter:grayscale(1) sepia(.5) hue-rotate(220deg) saturate(2.4) contrast(1.05) brightness(.95)}
.er-alt1{opacity:clamp(0,calc(min((var(--lx) + .02) * 7, (.52 - var(--lx)) * 7)),1);
  -webkit-mask-image:repeating-linear-gradient(90deg,#000 0 .8cqi,transparent .8cqi 1.6cqi);mask-image:repeating-linear-gradient(90deg,#000 0 .8cqi,transparent .8cqi 1.6cqi)}
.er-alt2{opacity:clamp(0,calc((var(--lx) - .3) * 5),1)}
.er-ridge{background:repeating-linear-gradient(90deg,rgba(255,255,255,.085) 0 .28cqi,rgba(255,255,255,0) .28cqi .7cqi,rgba(0,0,0,.11) .7cqi 1.05cqi,rgba(0,0,0,0) 1.05cqi 1.4cqi)}
.er-lcol{-webkit-mask-image:repeating-linear-gradient(90deg,#000 0 .45cqi,rgba(0,0,0,.25) .45cqi 1.6cqi);mask-image:repeating-linear-gradient(90deg,#000 0 .45cqi,rgba(0,0,0,.25) .45cqi 1.6cqi)}
.er-lc{position:absolute;inset:-10% -100%;background:linear-gradient(90deg,transparent 40%,rgba(246,236,255,0) 42%,rgba(246,236,255,.5) 47%,rgba(255,255,255,.75) 50%,rgba(246,236,255,.5) 53%,transparent 60%);
  transform:translate(calc(var(--lx) * 30%),0);opacity:calc(.35 + var(--lo) * .65)}
.er-vio{top:auto;height:44cqi;background:linear-gradient(0deg,rgba(17,7,40,.96) 0,rgba(17,7,40,.93) 29cqi,rgba(17,7,40,.55) 36cqi,rgba(17,7,40,0) 44cqi)}
.er-year{position:absolute;right:6cqi;bottom:37cqi;pointer-events:none;font-family:"KB Archivo";font-weight:900;font-stretch:62%;font-size:37cqi;line-height:.8;letter-spacing:-.035em;
  background:linear-gradient(170deg,#FFFFFF 0%,#EADBFF 28%,#D3F2EC 52%,#FFD9EC 76%,#F1E5FF 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
  -webkit-text-stroke:.25cqi rgba(255,255,255,.5);opacity:clamp(0,calc(1 - (var(--lx) - .05) * 3.4),1)}
.er-pearl{border-radius:inherit;padding:1cqi;background:linear-gradient(160deg,#FFFFFF,#E3D2FF 30%,#CFEFEA 55%,#FFD6EA 78%,#EFE3FF);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);opacity:.85}
.ed-era{--gmax:.45}
.ed-era .kb-name{color:#fff}
.ed-era .kb-ed{color:#CDB0FF}
.ed-era .kb-meta{color:rgba(238,228,255,.8)}

/* =================================================================== GOLD: engraved gold */
.ed-gold .kb-face{background:#C89A3A}
.gld-metal{background:linear-gradient(132deg,#7A5512 0%,#E6C16A 13%,#FFF0C0 22%,#C4953A 36%,#F4D689 50%,#9A6D1C 64%,#F0D186 79%,#7E5914 100%)}
.gld-grain{background:${T.glitter} 0 0/48px 48px;opacity:.55}
.gld-guil{background:${T.guilDark} 0 0/100% 100%}
.gld-guil-l{background:${T.guilLight} 0 0/100% 100%}
.gld-guil-l{opacity:.1}
.kb-lit .gld-guil-l{opacity:calc(.1 + .9 * max(var(--lx), -1 * var(--lx)))}
.gld-glit{inset:-20%;background:${T.glitter} 0 0/40px 40px;opacity:.22}
.kb-lit .gld-glit{transform:translate3d(calc(var(--lx) * -14cqi),calc(var(--ly) * -8cqi),0);opacity:calc(.18 + var(--lo) * .62)}
.gld-sweep{inset:-50%;background:linear-gradient(118deg,rgba(255,250,225,0) 42%,rgba(255,244,200,.35) 47.5%,rgba(255,255,248,1) 50%,rgba(255,244,200,.35) 52.5%,rgba(255,250,225,0) 58%);opacity:.22;transform:translate3d(-4cqi,0,0)}
.kb-lit .gld-sweep{transform:translate3d(calc(var(--lx) * 60cqi - 4cqi),calc(var(--ly) * 20cqi),0);opacity:calc(.22 + var(--lo) * .78)}
.gld-bevel,.gld-win{-webkit-mask:var(--notch);mask:var(--notch)}
.gld-bevel{left:7.6cqi;right:7.6cqi;top:7.6cqi;bottom:5.7cqi;--nr:4.3cqi;background:linear-gradient(140deg,#FFF6D6 0%,#6E4B0E 22%,#FFE7A6 45%,#5B3D0A 70%,#FFF1C4 100%)}
.gld-win{left:8.5cqi;right:8.5cqi;top:8.5cqi;bottom:6.6cqi;--nr:3.4cqi}
.gld-bevel,.gld-win,.gld-plate{--notch:radial-gradient(circle at 0 0,transparent var(--nr),#000 calc(var(--nr) + .15cqi)) 0 0/51% 51% no-repeat,
  radial-gradient(circle at 100% 0,transparent var(--nr),#000 calc(var(--nr) + .15cqi)) 100% 0/51% 51% no-repeat,
  radial-gradient(circle at 0 100%,transparent var(--nr),#000 calc(var(--nr) + .15cqi)) 0 100%/51% 51% no-repeat,
  radial-gradient(circle at 100% 100%,transparent var(--nr),#000 calc(var(--nr) + .15cqi)) 100% 100%/51% 51% no-repeat}
.gld-ph{filter:sepia(.24) saturate(1.12) contrast(1.05) brightness(1.03)}
.gld-plate{top:auto;left:0;right:0;bottom:0;height:31.5cqi;--nr:2.6cqi;-webkit-mask:var(--notch);mask:var(--notch);
  background:linear-gradient(180deg,#1B150B 0%,#0E0B06 40%,#080604 100%);box-shadow:inset 0 .5cqi 0 #E9C66E,inset 0 .85cqi 0 rgba(0,0,0,.6)}
.gld-plate::after{content:"";position:absolute;left:1.6cqi;right:1.6cqi;top:1.9cqi;height:0;border-top:.22cqi solid rgba(233,198,110,.45);border-radius:.6cqi}
.ed-gold{--gmax:.4;--ring:${T.ringUR}}
.ed-gold .kb-name{background:linear-gradient(180deg,#FFF5D0 0%,#F6D27A 46%,#D49A2C 70%,#F7D98E 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 .25cqi 0 rgba(0,0,0,.85))}
.ed-gold .kb-ed{color:#F3C95E}
.ed-gold .kb-name{font-size:max(13px,min(var(--nf,11cqi),11.4cqi))}
.ed-gold .kb-gem{fill:url(#kb-gg-gold)}
.kb-gl{display:none}
.kb-lit .kb-gl{display:block}
.ed-gold .kb-name.kb-gl{right:auto;width:22cqi;background:none;filter:none;color:transparent;overflow:hidden;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 35%,#000 65%,transparent);mask-image:linear-gradient(90deg,transparent,#000 35%,#000 65%,transparent);
  transform:translate3d(calc((var(--lx) * .5 + .5) * 56cqi - 8cqi),0,0)}
.kb-gln{display:block;white-space:nowrap;color:#FFFCEB;-webkit-text-fill-color:#FFFCEB;text-shadow:0 0 1.4cqi rgba(255,236,170,.9);
  transform:translate3d(calc(((var(--lx) * .5 + .5) * 56cqi - 8cqi) * -1),0,0)}
.ed-gold .kb-meta{color:#E3D1A2;bottom:9.6cqi}

/* =================================================================== FULL ART: borderless prism stage */
.ed-full .kb-face{background:#0A0712}
.ed-full .kb-tilt{box-shadow:0 0 0 .2cqi rgba(255,255,255,.12),0 0 3px rgba(255,120,190,.5),0 3cqi 7cqi -2cqi rgba(0,0,0,.55)}
.fa-rimw{inset:0;border-radius:inherit;overflow:hidden}
.fa-rim{inset:-30%;background:conic-gradient(from 20deg,#FF4F8B,#FF9F45,#FFE45C,#6BF59A,#44D4FF,#6E7DFF,#C46BFF,#FF4F8B)}
.kb-live .fa-rim{animation:kb-spin 8s linear infinite;will-change:transform}
@keyframes kb-spin{to{transform:rotate(360deg)}}
.fa-in{inset:max(1.5px,1.6cqi);border-radius:3.7cqi;overflow:hidden;isolation:isolate;background:#0A0712}
.fa-edge{inset:0;border-radius:inherit;box-shadow:inset 0 0 0 .28cqi rgba(255,255,255,.8),inset 0 0 0 .7cqi rgba(255,255,255,.12);z-index:36}
.fa-ph{inset:-3.5cqi}
.kb-lit .fa-ph{transform:translate3d(calc(var(--lx) * -2.6cqi),calc(var(--ly) * -2.4cqi),0)}
.fa-ph .kb-ph{transform:scale(1.05);filter:contrast(1.05) saturate(1.08)}
.fa-push{inset:0}
.fa-dim{inset:0;background:radial-gradient(ellipse 58% 46% at var(--fx) calc(var(--fy) + 8%),rgba(10,6,22,0) 44%,rgba(10,6,22,.38) 78%,rgba(10,6,22,.55) 100%),
  linear-gradient(180deg,rgba(10,6,22,.35),rgba(10,6,22,0) 22%)}
.fa-bevel{inset:0;border-radius:inherit;box-shadow:inset 2.6cqi 0 3.4cqi -1.4cqi rgba(255,92,160,.55),inset -2.6cqi 0 3.4cqi -1.4cqi rgba(70,200,255,.55),
  inset 0 2.6cqi 3.4cqi -1.4cqi rgba(255,222,90,.5),inset 0 -2.6cqi 3.4cqi -1.4cqi rgba(160,110,255,.55)}
.fa-aura,.fa-beam,.fa-flarew{overflow:hidden}
/* aura: fine rings round the idol, visible at rest, lit by a spectrum that turns with the light; mask = rings + aura band + face + neck (baked) */
.fa-cone{position:absolute;width:244cqi;height:244cqi;border-radius:50%;
  background:conic-gradient(from 0deg,#FF6FB1,#FFB067,#FFF07A,#8CF5A4,#5ED8FF,#8D8CFF,#E07BFF,#FF6FB1,#FFB067,#FFF07A,#8CF5A4,#5ED8FF,#8D8CFF,#E07BFF,#FF6FB1);opacity:.62}
.kb-lit .fa-cone{transform:rotate(calc(var(--lx) * 70deg + var(--ly) * 30deg));opacity:calc(.62 + var(--lo) * .38)}
.fa-aura .kb-sw{opacity:0}
.kb-lit .fa-aura .kb-sw{opacity:calc(var(--lo) * .85)}
/* the spotlight: a beam from a lamp above the card; its two edges split into a spectrum; masked off the face and neck, fading out
   below the hair line */
.fa-spot{position:absolute;width:0;height:0;transform-origin:0 0}
.kb-lit .fa-spot{transform:rotate(calc(var(--lx) * -9deg))}
.fa-spot i{position:absolute;left:-110cqi;top:0;width:220cqi;height:150cqi;opacity:.85;
  background:conic-gradient(from 160deg at 50% 0,
    rgba(120,80,255,0) 0deg,rgba(130,90,255,.62) .8deg,rgba(80,170,255,.62) 1.7deg,rgba(90,240,170,.6) 2.6deg,rgba(255,236,110,.6) 3.5deg,rgba(255,150,90,.6) 4.4deg,rgba(255,90,150,.48) 5.2deg,
    rgba(255,246,228,.26) 6.2deg,rgba(255,246,228,.16) 20deg,rgba(255,246,228,.26) 33.8deg,
    rgba(255,90,150,.48) 34.8deg,rgba(255,150,90,.6) 35.6deg,rgba(255,236,110,.6) 36.5deg,rgba(90,240,170,.6) 37.4deg,rgba(80,170,255,.62) 38.3deg,rgba(130,90,255,.62) 39.2deg,rgba(120,80,255,0) 40deg,
    transparent 40.5deg,transparent 360deg)}
.kb-lit .fa-spot i{opacity:calc(.75 + var(--lo) * .25)}
/* prism flares: a glass prism held at the lens throws spectra at the card's edges; the front plane, so they slide the most */
.fa-flares{inset:0;opacity:.85}
.kb-lit .fa-flares{transform:translate3d(calc(var(--lx) * 4cqi),calc(var(--ly) * 3cqi),0);opacity:calc(.8 + var(--lo) * .2)}
.fa-flare{position:absolute;border-radius:50%;
  background:linear-gradient(90deg,transparent 0,rgba(255,80,150,0) 10%,rgba(255,80,150,.6) 22%,rgba(255,170,80,.65) 34%,rgba(255,240,120,.65) 45%,rgba(120,245,160,.6) 56%,rgba(80,190,255,.6) 68%,rgba(150,110,255,.55) 80%,transparent 92%);
  -webkit-mask-image:radial-gradient(closest-side,#000 30%,transparent);mask-image:radial-gradient(closest-side,#000 30%,transparent)}
.fa-flare.f1{left:-24cqi;top:12cqi;width:56cqi;height:13cqi;transform:rotate(-62deg)}
.fa-flare.f2{right:-22cqi;top:66cqi;width:52cqi;height:10cqi;transform:rotate(-58deg);opacity:.85}
.fa-flare.f3{right:-6cqi;top:-3cqi;width:30cqi;height:6cqi;transform:rotate(28deg);opacity:.75}
.ed-full{--b0x:-14cqi;--b0y:-6cqi;--gmax:.5}
.fa-frame{inset:6.4cqi 5.2cqi 5.2cqi;border-radius:2.4cqi;border:.34cqi solid rgba(255,244,252,.78);box-shadow:0 0 1.2cqi rgba(255,170,220,.4),inset 0 0 1.2cqi rgba(255,170,220,.25);
}
.kb-lit .fa-frame{transform:translate3d(calc(var(--lx) * 2.6cqi),calc(var(--ly) * 2.4cqi),0)}
.fa-scrim{inset:0;background:linear-gradient(180deg,rgba(8,5,16,0) 54%,rgba(8,5,16,.55) 68%,rgba(8,5,16,.9) 82%,rgba(6,4,12,.96) 100%)}
.fa-glass{top:auto;left:7.4cqi;right:6cqi;bottom:5.2cqi;height:30.5cqi;border-radius:2.4cqi;background:linear-gradient(160deg,rgba(255,255,255,.12),rgba(255,255,255,.03) 40%,rgba(255,255,255,.06));
  box-shadow:inset 0 0 0 .25cqi rgba(255,255,255,.22),inset 0 .35cqi 0 rgba(255,255,255,.18)}
.kb-lit .fa-glass,.kb-lit.ed-full .kb-txt{transform:translate3d(calc(var(--lx) * 1.5cqi),calc(var(--ly) * 1.4cqi),0)}
.ed-full .kb-txt{left:9.4cqi;bottom:-1.6cqi}
.ed-full .kb-name{font-stretch:64%;font-weight:900;font-size:max(13px,calc(var(--nf,11cqi) * 1.14));color:#fff}
.ed-full .kb-ed > span{background:linear-gradient(90deg,#FF9CC4,#FFD884 30%,#A6F8C0 55%,#9ADCFF 78%,#D0B0FF);-webkit-background-clip:text;background-clip:text;color:transparent}
.ed-full .kb-gem{fill:url(#kb-gg-prism)}
.ed-full .kb-meta{color:#E2D9F0}

/* =================================================================== missing ghost: frame and plate in colour, the photo dimmed */
.kb-ghost .kb-ph{filter:grayscale(1) brightness(.75)!important}
.kb-ghost .er-alt,.kb-ghost .ho-hot{display:none}
.kb-ghost .ho-film,.kb-ghost .ho-wash{opacity:.4}
.kb-ghost .kb-meta{display:none}
.kb-ghost .kb-miss{display:block;position:absolute;left:0;bottom:7.4cqi;font-family:"KB Mono";font-weight:600;font-stretch:85%;font-size:max(9px,3.9cqi);letter-spacing:.12em;text-transform:uppercase;
  padding:.8cqi 1.8cqi;border-radius:99px;background:rgba(10,8,16,.78);color:#fff;border:.25cqi solid rgba(255,255,255,.4)}
.ed-std.kb-ghost .kb-miss{background:#1B1722;color:#F4EFE6;border-color:#1B1722}
.kb-ghost .kb-win::after,.kb-ghost .fa-ph::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.07) 0 1.2cqi,rgba(255,255,255,0) 1.2cqi 3cqi)}

/* =================================================================== the card back */
.kb-back .kb-face{background:#100C22}
.bk-base{background:${T.lattice} 0 0/7cqi 7cqi,radial-gradient(90% 60% at 50% 42%,#2A1E5C 0%,#171134 55%,#0D0A1E 100%)}
.bk-rays{background:repeating-conic-gradient(from 0deg at 50% 42%,rgba(255,255,255,.035) 0 3deg,rgba(255,255,255,0) 3deg 6deg);
  -webkit-mask-image:radial-gradient(circle at 50% 42%,#000 20%,transparent 62%);mask-image:radial-gradient(circle at 50% 42%,#000 20%,transparent 62%)}
.bk-frame{inset:4.4cqi;border-radius:2.8cqi;border:.4cqi solid rgba(226,214,255,.5);box-shadow:inset 0 0 0 1.3cqi rgba(16,12,34,.0),inset 0 0 0 1.6cqi rgba(226,214,255,.18)}
.bk-corner{inset:auto;width:9cqi;height:9cqi;border:.4cqi solid rgba(255,92,152,.5)}
.bk-c1{left:7.2cqi;top:7.2cqi;border-right:0;border-bottom:0;border-radius:1.6cqi 0 0 0}
.bk-c2{right:7.2cqi;top:7.2cqi;border-left:0;border-bottom:0;border-radius:0 1.6cqi 0 0}
.bk-c3{left:7.2cqi;bottom:7.2cqi;border-right:0;border-top:0;border-radius:0 0 0 1.6cqi}
.bk-c4{right:7.2cqi;bottom:7.2cqi;border-left:0;border-top:0;border-radius:0 0 1.6cqi 0}
.bk-seal{left:50%;top:42%;width:62cqi;height:62cqi;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle at 50% 50%,#2E2266 0%,#1C1544 62%,#120D2C 100%);box-shadow:0 0 0 .5cqi rgba(226,214,255,.55),0 0 0 2.2cqi rgba(18,13,44,.9),0 0 0 2.6cqi rgba(226,214,255,.25),0 2cqi 6cqi rgba(0,0,0,.5)}
.bk-ring{inset:0;width:100%;height:100%;overflow:visible}
.bk-ring text{font-family:"KB Mono";font-weight:400;font-stretch:90%;font-size:6.2px;letter-spacing:1.3px;fill:rgba(232,224,255,.5);text-transform:uppercase}
.bk-mascot{left:50%;top:50%;width:58%;height:58%;transform:translate(-50%,-52%);object-fit:contain;filter:drop-shadow(0 1cqi 1.6cqi rgba(0,0,0,.45))}
.bk-word{left:0;right:0;bottom:17cqi;text-align:center;font-family:"KB Archivo";font-weight:880;font-stretch:118%;font-size:7.6cqi;letter-spacing:.16em;color:#F4EEFF}
.bk-word i{color:#FF5C98}
.bk-set{left:0;right:0;bottom:11.6cqi;text-align:center;font-family:"KB Mono";font-weight:500;font-stretch:90%;font-size:max(7px,3.1cqi);letter-spacing:.34em;color:rgba(226,214,255,.62);text-transform:uppercase}
.bk-sheen{inset:-50%;background:linear-gradient(112deg,rgba(255,255,255,0) 44%,rgba(255,255,255,.10) 50%,rgba(255,255,255,0) 56%)}
.kb-lit .bk-sheen{transform:translate3d(calc(var(--lx) * 40cqi),0,0)}
.bk-tell{inset:0;border-radius:inherit;opacity:0}
.kb-back[data-tell] .bk-tell{opacity:1}
.kb-back[data-tell="R"] .bk-tell{box-shadow:inset 0 0 0 .8cqi #7CC8FF,inset 0 0 5cqi rgba(93,178,255,.55)}
.kb-back[data-tell="SR"] .bk-tell{box-shadow:inset 0 0 0 .8cqi #CDA8FF,inset 0 0 5cqi rgba(190,146,255,.6)}
.kb-back[data-tell="UR"] .bk-tell{box-shadow:inset 0 0 0 .9cqi #F6D27A,inset 0 0 6cqi rgba(255,201,77,.6)}
.kb-back[data-tell="L"] .bk-tell{inset:0;padding:.9cqi;background:conic-gradient(from 20deg,#FF4F8B,#FF9F45,#FFE45C,#6BF59A,#44D4FF,#6E7DFF,#C46BFF,#FF4F8B);
  -webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.kb-back[data-tell] .kb-tilt{box-shadow:0 0 3px var(--tellc,transparent),0 3cqi 7cqi -2cqi rgba(0,0,0,.5)}
.kb-back[data-tell="R"]{--tellc:rgba(93,178,255,.8)}.kb-back[data-tell="SR"]{--tellc:rgba(190,146,255,.8)}.kb-back[data-tell="UR"]{--tellc:rgba(255,201,77,.85)}.kb-back[data-tell="L"]{--tellc:rgba(255,118,182,.85)}
.bk-glint{inset:-50%;opacity:0;background:linear-gradient(112deg,rgba(255,255,255,0) 46%,var(--glc,rgba(255,255,255,.6)) 50%,rgba(255,255,255,0) 54%)}
.kb-live.kb-back[data-tell] .bk-glint{animation:kb-glint 2.6s cubic-bezier(.4,0,.2,1) infinite}
@keyframes kb-glint{0%{opacity:0;transform:translate3d(-45cqi,0,0)}12%{opacity:1}55%{opacity:1;transform:translate3d(45cqi,0,0)}56%,100%{opacity:0;transform:translate3d(45cqi,0,0)}}
@container (max-width:149px){
  .bk-ring,.bk-set{display:none}
  .bk-word{font-size:max(7px,8cqi);letter-spacing:.08em;bottom:12cqi;font-stretch:90%}
  .bk-seal{width:70cqi;height:70cqi}
  .bk-corner{display:none}
}

/* =================================================================== the ladder strip (one idol's six editions) */
.kb-ladder{display:inline-flex;align-items:center;gap:10px;font-family:"KB Sans";font-weight:600;font-size:13px;line-height:1.2;color:#E9E3F5;letter-spacing:.01em}
.kb-ladder b{font-weight:800;color:#fff}
.kb-lg-gems{display:inline-flex;align-items:center;gap:calc(var(--lg) * .28);padding:calc(var(--lg) * .3) calc(var(--lg) * .5);border-radius:99px;
  background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.13)}
.kb-lg-gem{width:var(--lg);height:var(--lg);flex:none;overflow:visible}
.kb-lg-gem.off{fill:none;stroke:rgba(255,255,255,.42);stroke-width:1.6;stroke-linejoin:round}
.kb-lg-gem.on{filter:drop-shadow(0 0 calc(var(--lg) * .18) rgba(255,255,255,.25))}
.kb-lg-gem.on.lg-C{fill:#C9CEDB}.kb-lg-gem.on.lg-U{fill:url(#kb-gg-steel)}.kb-lg-gem.on.lg-R{fill:#86C8FF}
.kb-lg-gem.on.lg-SR{fill:#CDB0FF}.kb-lg-gem.on.lg-UR{fill:url(#kb-gg-gold)}.kb-lg-gem.on.lg-L{fill:url(#kb-gg-prism)}
.kb-ladder-light{color:#3A3546}
.kb-ladder-light b{color:#1B1722}
.kb-ladder-light .kb-lg-gems{background:#F3F0EA;box-shadow:inset 0 0 0 1px #E4DED4}
.kb-ladder-light .kb-lg-gem.off{stroke:rgba(40,32,52,.38)}
.kb-ladder-light .kb-lg-gem.on{filter:none}
.kb-ladder-light .kb-lg-gem.on.lg-C{fill:#6E7586}.kb-ladder-light .kb-lg-gem.on.lg-U{fill:#12A877}.kb-ladder-light .kb-lg-gem.on.lg-R{fill:#2F80ED}
.kb-ladder-light .kb-lg-gem.on.lg-SR{fill:#9B59D9}.kb-ladder-light .kb-lg-gem.on.lg-UR{fill:url(#kb-gg-gold-d)}.kb-ladder-light .kb-lg-gem.on.lg-L{fill:url(#kb-gg-prism-d)}

/* =================================================================== small sizes */
@container (max-width:286px){
  .kb-meta .kb-no-l{display:none}
  .kb-meta .kb-no-s{display:inline}
  .kb-meta{font-stretch:75%;letter-spacing:.01em}
  .std-win{bottom:42cqi}
  .std-print{height:37.4cqi}
  .stg-plate{height:54cqi}
  .gld-plate{height:37cqi}
  .fa-glass{height:39cqi}
  .ho-navy{height:36cqi}
  .er-year{bottom:42cqi}
  /* coherence: F's name is the module's name (13.2 cqi for a short name, A's was 10.4), so from 150 to 286 px its top sits 2 cqi
     higher than A's; the violet plate holds its ink 3 cqi higher to keep the name at 4.5:1 on a light photo */
  .er-vio{background:linear-gradient(0deg,rgba(17,7,40,.96) 0,rgba(17,7,40,.93) 32cqi,rgba(17,7,40,.6) 39cqi,rgba(17,7,40,0) 47cqi)}
  .kb-ed{bottom:calc(8.6cqi + 12px)}
  .kb-name{bottom:calc(8.6cqi + 12px + max(14px,7cqi) + 1.4cqi)}
  .ed-gold .kb-meta{bottom:7.8cqi}
  .gld-plate::after{display:none}
}
@container (min-width:150px) and (max-width:200px){
  .kb-meta .kb-no{display:none}
}
@container (max-width:149px){
  .kb-tilt{box-shadow:0 1px 1.5px rgba(0,0,0,.3),0 2px 4px -1px rgba(0,0,0,.28)}
  .ed-full .kb-tilt{box-shadow:0 0 0 1px rgba(255,255,255,.1),0 0 3px rgba(255,120,190,.55),0 2px 4px -1px rgba(0,0,0,.3)}
  .kb-txt{left:10.5cqi;right:6cqi}
  .kb-name{font-size:max(11px,11.6cqi)!important;letter-spacing:0;bottom:calc(6.5cqi + max(14px,14.7cqi) + .8cqi)}
  .kb-ed{bottom:6.5cqi;height:max(14px,14.7cqi);font-size:max(9.5px,10cqi);gap:max(2px,2.4cqi);letter-spacing:.07em}
  .kb-gem{width:max(14px,14.7cqi);height:max(14px,14.7cqi)}
  .kb-meta,.kb-ed em{display:none}
  .kb-ghost .kb-miss{bottom:calc(6.5cqi + max(14px,14.7cqi) + max(11px,11.6cqi) + 2.6cqi);font-size:max(8px,8cqi);padding:1px 4px;letter-spacing:.08em}
  .std-win{bottom:38cqi;left:5cqi;right:5cqi;top:5cqi}
  .std-print{height:33cqi}
  .stg-plate{height:50cqi}
  .gld-plate{height:31cqi}
  .fa-glass{display:none}
  /* round 2: at binder size the Full Art must out-read Gold and Holo, even blurred */
  .fa-cone{opacity:.85}
  .fa-spot i{opacity:1}
  .fa-flares{opacity:1}
  .fa-bevel{box-shadow:inset 3.4cqi 0 4cqi -1.4cqi rgba(255,92,160,.75),inset -3.4cqi 0 4cqi -1.4cqi rgba(70,200,255,.75),
    inset 0 3.4cqi 4cqi -1.4cqi rgba(255,222,90,.7),inset 0 -3.4cqi 4cqi -1.4cqi rgba(160,110,255,.75)}
  .fa-frame{inset:6cqi;border-width:max(1px,.6cqi)}
  .fa-in{inset:max(2.5px,2.5cqi)}
  /* A's binder Holo and Era: the dots fall under a pixel, so the frozen band and wash carry the colour; no ridges or light column */
  .ho-navy{height:36.5cqi}
  .ho-wash .ho-rb{opacity:.42}
  .ho-film .ho-rb{opacity:1}
  .er-year{bottom:44cqi;font-size:34cqi}
  .er-vio{background:linear-gradient(0deg,rgba(17,7,40,.96) 0,rgba(17,7,40,.93) 29cqi,rgba(17,7,40,.55) 36cqi,rgba(17,7,40,0) 44cqi)}
  .er-ridge,.er-lcol{display:none}
  /* the Full Art's inner card is inset 2.5 cqi here: its type block moves back so the gem lines up with the other five */
  .ed-full .kb-txt{left:calc(10.5cqi - max(2.5px,2.5cqi));bottom:calc(-1 * max(2.5px,2.5cqi))}
  .er-pearl{padding:max(1px,1.1cqi)}
}
@container (max-width:80px){
  .kb-ed > span{display:none}
  .kb-name{font-size:max(9px,14.5cqi)!important;bottom:calc(5cqi + max(15px,24cqi) + .6cqi)}
  .kb-ed{bottom:5cqi;height:max(15px,24cqi)}
  .kb-gem{width:max(15px,24cqi);height:max(15px,24cqi);padding:max(1.5px,2.3cqi);border-radius:50%;background:rgba(10,8,18,.86);box-shadow:0 0 0 .5px rgba(255,255,255,.25)}
  .ed-std .kb-gem{color:#C9CEDB;stroke:none}
  .kb-txt{left:10cqi}
  .std-win{bottom:44cqi}
  .std-print{height:39.4cqi}
  .gld-plate{height:40cqi}
  .stg-plate{height:58cqi}
  .fa-frame{display:none}
  .kb-ghost .kb-miss{display:none}
  .ho-navy{height:43cqi}
  .ed-full .kb-txt{left:calc(10cqi - max(2.5px,2.5cqi))}
  .er-vio{height:56cqi;background:linear-gradient(0deg,rgba(17,7,40,.96) 0,rgba(17,7,40,.94) 44cqi,rgba(17,7,40,0) 56cqi)}
  .er-year{bottom:54cqi;font-size:28cqi}
}
@container (max-width:50px){
  .kb-name{display:none}
  .kb-ed{bottom:4.5cqi;height:max(13px,36cqi)}
  .kb-gem{width:max(13px,36cqi);height:max(13px,36cqi);padding:1.5px;stroke:#000;stroke-width:1px;paint-order:stroke}
  .kb-txt{left:6cqi}
  .std-win{bottom:36cqi}
  .ho-navy{height:40cqi}
  .er-year{display:none}
  .ed-full .kb-txt{left:calc(6cqi - max(2.5px,2.5cqi))}
}

/* reduced motion: every card is its still rest look */
html.rm .kb .kb-tilt,html.rm .kb *{animation:none!important}
@media (prefers-reduced-motion:reduce){.kb *{animation:none!important}}
`;
}

function ensureStyle() {
  ensureDefsLater();
  if (document.getElementById('kb-style')) return;
  if (!TEX) makeTextures();
  const s = document.createElement('style');
  s.id = 'kb-style';
  s.textContent = css(TEX);
  document.head.append(s);
  ensureDefs();
}

/* ------------------------------------------------------------------ face-safe masks
   The focal point in the file name is the eye line. A generic portrait model (in % of the photo) places the face skin, the neck and the
   head with its hair around it; each edition maps that model through its own window (object-fit cover at the focal point, then the
   edition's zoom around the focal point) so foil never lands on skin, whatever the crop. */
const PHOTO_ASPECT = 640 / 989;
// photo box of each edition, in card units (card = 100 x 154.5), and the zoom applied around the focal point
const WIN = {
  C: { x: 4.6, y: 4.6, w: 90.8, h: 114.9, z: 1 },
  U: { x: 5, y: 5, w: 90, h: 144.5, z: 1.13 },
  UR: { x: 8.5, y: 8.5, w: 83, h: 139.4, z: 1.12 },
  L: { x: -1.9, y: -1.9, w: 103.8, h: 158.3, z: 1.05 },
};
const MODEL = {
  // round 2 (C1 fixes 1 and 2): face and neck grown, then grown again until the 8-light check passed (no lit dot, ring or flare
  // within 4 % of the card width of skin, on six photos). The focal points in the file names are not exact (Felix's face sits about
  // 8 % left of his 50/30), so at face height the clear zone spans the whole width; foil lives above the head, in the corners and
  // on the shoulders. A face box per photo (proposal) would let the foil come back to the hair beside the cheeks.
  face: { dx: 0, dy: -1, rx: 54, ry: 34, k: 90 },
  // the jaw line is wide and short, the neck a narrow column: the shoulders stay free for foil
  jaw: { dx: 0, dy: 20, rx: 44, ry: 18, k: 85 },
  neck: { dx: 0, dy: 33, rx: 29, ry: 23, k: 85 },
  head: { dx: 0, dy: -5, rx: 33, ry: 29, k: 84 },
  aura: { dx: 0, dy: 10, rx: 44, ry: 38, k: 58 },
};
function ellipseIn(r, fx, fy, m, target) {
  const wb = WIN[r];
  let dw, dh;
  if (wb.w / wb.h > PHOTO_ASPECT) { dw = wb.w; dh = wb.w / PHOTO_ASPECT; } else { dh = wb.h; dw = wb.h * PHOTO_ASPECT; }
  const ox = (wb.w - dw) * fx / 100, oy = (wb.h - dh) * fy / 100;
  const Ox = wb.w * fx / 100, Oy = wb.h * fy / 100;
  const px = ox + ((fx + m.dx) / 100) * dw, py = oy + ((fy + m.dy) / 100) * dh;
  const cx = wb.x + Ox + (px - Ox) * wb.z, cy = wb.y + Oy + (py - Oy) * wb.z;
  const rx = (m.rx / 100) * dw * wb.z, ry = (m.ry / 100) * dh * wb.z;
  const t = target || wb;
  const f = (v) => v.toFixed(2);
  return `radial-gradient(${f((rx / t.w) * 100)}% ${f((ry / t.h) * 100)}% at ${f(((cx - t.x) / t.w) * 100)}% ${f(((cy - t.y) / t.h) * 100)}%,transparent ${m.k}%,#000 100%)`;
}
// a point of the photo (in % of the photo) mapped into a target box of the card, in % of that box
function pointIn(r, fx, fy, px, py, target) {
  const wb = WIN[r];
  let dw, dh;
  if (wb.w / wb.h > PHOTO_ASPECT) { dw = wb.w; dh = wb.w / PHOTO_ASPECT; } else { dh = wb.h; dw = wb.h * PHOTO_ASPECT; }
  const ox = (wb.w - dw) * fx / 100, oy = (wb.h - dh) * fy / 100, Ox = wb.w * fx / 100, Oy = wb.h * fy / 100;
  const cx = wb.x + Ox + (ox + (px / 100) * dw - Ox) * wb.z, cy = wb.y + Oy + (oy + (py / 100) * dh - Oy) * wb.z;
  const t = target || wb;
  return [((cx - t.x) / t.w) * 100, ((cy - t.y) / t.h) * 100];
}
const FA_IN = { x: 1.6, y: 1.6, w: 96.8, h: 151.3 };
// the Full Art light layers, every mask baked (no var() in an image): rings + aura band + face + neck; the beam's fade + face + neck;
// the flares' face + neck in the card's inner box
function fullArtLights(fx, fy) {
  const f = (v) => v.toFixed(2);
  const face = `${ellipseIn('L', fx, fy, MODEL.face)},${ellipseIn('L', fx, fy, MODEL.jaw)},${ellipseIn('L', fx, fy, MODEL.neck)}`;
  const [rx, ry] = pointIn('L', fx, fy, fx, fy + 1);
  const rings = `repeating-radial-gradient(ellipse 100% 92% at ${f(rx)}% ${f(ry)}%,#000 0,#000 max(.6px,.34cqi),transparent max(1.2px,.66cqi),transparent max(2.4px,2.05cqi))`;
  const [ax, ay] = pointIn('L', fx, fy, fx, fy + 2);
  const aura = `radial-gradient(ellipse 66% 52% at ${f(ax)}% ${f(ay)}%,transparent 0 40%,rgba(0,0,0,.8) 52%,#000 66%,rgba(0,0,0,.8) 86%,rgba(0,0,0,.45) 100%)`;
  const [, hy] = pointIn('L', fx, fy, fx, fy);
  const fade = `linear-gradient(180deg,#000 0,#000 ${f(Math.max(4, hy - 16))}%,transparent ${f(hy + 4)}%)`;
  const faceIn = `${ellipseIn('L', fx, fy, MODEL.face, FA_IN)},${ellipseIn('L', fx, fy, MODEL.jaw, FA_IN)},${ellipseIn('L', fx, fy, MODEL.neck, FA_IN)}`;
  const m = (v) => `-webkit-mask:${v};mask:${v};-webkit-mask-composite:source-in;mask-composite:intersect`;
  return {
    aura: `<div class="kb-l fa-aura" style="${m(`${rings},${aura},${face}`)}"><i class="fa-cone kb-mv" style="left:calc(${f(rx)}% - 122cqi);top:calc(${f(ry)}% - 122cqi)"></i><i class="kb-sw kb-mv" style="background:${BANDG.L}"></i></div>`,
    beam: `<div class="kb-l fa-beam" style="${m(`${fade},${face}`)}"><span class="fa-spot kb-mv" style="left:${f(rx)}%;top:-40%"><i></i></span></div>`,
    // the flares keep the face mask: without it, flare 2 reaches the jaw of an off-centre face (Felix) under some lights
    flares: `<div class="kb-l fa-flarew" style="${m(faceIn)}"><div class="kb-l fa-flares kb-mv"><i class="fa-flare f1"></i><i class="fa-flare f2"></i><i class="fa-flare f3"></i></div></div>`,
  };
}
/* ------------------------------------------------------------------ Holo and Era textures (ported from direction A, same seeds, so the
   same pattern the owner approved). Drawn once per card size (and face) on a canvas, cached; the Era ink bake once per photo. */
const TEXA = new Map();
const memo = (key, f) => { if (!TEXA.has(key)) TEXA.set(key, f()); return TEXA.get(key); };
const dprOf = () => Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
// A's generator (a 32-bit mix), kept so the dots and the print grain land exactly where A drew them
function rngA(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pending = new Set();
const track = (p) => { pending.add(p); p.finally(() => pending.delete(p)); return p; };

// "Light Ocean", the Holo film: rows of lightstick dots on arcs, a crowd seen from the stage. Near rows (bottom) big and wide apart,
// far rows (top) small and dense, every other row offset, 6 % missing, 5 % raised. face [x, y, rx, ry] (fractions of the canvas):
// the dots shrink to nothing as they near that ellipse, a halftone parting round the idol (the owner approved where it lands).
// cut (css px): { r } keeps the dots inside a rounded rectangle of radius r (the photo window), { hole } keeps them on the frame ring
// only (outside a rectangle inset by hole). Baking the clip into the bitmap replaces A's clip and ring containers: two fewer
// render passes per frame on the live card, the same pixels.
function oceanURL(w, h, face = null, cut = null) {
  const key = `ocean:${Math.round(w)}x${Math.round(h)}:${dprOf()}` + (face ? `:${face.map((v) => v.toFixed(3)).join(',')}` : '') + (cut ? `:${JSON.stringify(cut)}` : '');
  return memo(key, () => {
    const d = dprOf(); const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const u = W / 100; const cx = W * 0.5, cy = H + W * 0.52; const rnd = rngA(1080);
    const rMin = cy - H, rMax = Math.hypot(cx + 4 * u, cy);
    const F = face ? { x: face[0] * W, y: face[1] * H, rx: face[2] * W, ry: face[3] * H } : null;
    g.fillStyle = '#fff';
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
        if (F) { const e = Math.hypot((x - F.x) / F.rx, (y - F.y) / F.ry); k = e <= 1 ? 0 : e >= 1.55 ? 1 : ((e - 1) / 0.55) ** 1.4; }
        if (k < 0.08) continue;
        g.beginPath(); g.arc(x, y, (big ? rad * 1.5 : rad) * k, 0, 6.2832); g.fill();
      }
      r += sp * 0.9; row++;
    }
    // the cut is erased after the dots are drawn (a clip while drawing changes their antialiasing)
    if (cut) {
      g.globalCompositeOperation = 'destination-out'; g.beginPath();
      if (cut.r) { g.rect(0, 0, W, H); g.roundRect(0, 0, W, H, cut.r * d); g.fill('evenodd'); }
      if (cut.hole) { const k = cut.hole * d; g.rect(k, k, W - 2 * k, H - 2 * k); g.fill(); }
      g.globalCompositeOperation = 'source-over';
    }
    return `url('${c.toDataURL('image/png')}')`;
  });
}
// a rounded rectangle as an SVG mask image (the Holo window's shape), sized in css px
const roundRectSvg = (w, h, r) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" preserveAspectRatio="none"><rect width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${r.toFixed(2)}" fill="#000"/></svg>`)}`;
// The Holo wash's face-safe zone (A's rule): clean inside 72 % of an ellipse of 29 x 26.5 % (times the zoom) round the focal point.
const safeWash = (fx, fy, kx, ky) => `radial-gradient(ellipse ${(29 * kx).toFixed(2)}% ${(26.5 * ky).toFixed(2)}% at ${fx.toFixed(2)}% ${(fy + 1).toFixed(2)}%,transparent 0 72%,rgba(0,0,0,.6) 84%,#000 100%)`;

// The Era rest picture: the photo printed in two inks (night violet to pearl white) with a fine print grain, baked once per photo
// on a canvas (needs the photo same-origin or served with CORS; otherwise the CSS filter look stays).
const DUO = new Map();
function duotone(src) {
  if (DUO.has(src)) return DUO.get(src);
  const p = new Promise((resolve) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
    img.onload = () => {
      try {
        const W = img.naturalWidth, H = img.naturalHeight; const c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0); const im = g.getImageData(0, 0, W, H); const px = im.data; const rnd = rngA(1090);
        const S = [[14, 6, 36], [62, 28, 138], [138, 92, 220], [234, 222, 255]]; // ink ramp: night, violet, lilac, pearl
        for (let i = 0; i < px.length; i += 4) {
          let t = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
          t = Math.pow(t, 1.3); t = t * t * (3 - 2 * t) * 0.7 + t * 0.3; // a print curve: deeper shadows, highlights held below paper white
          t = clamp(t + (rnd() - 0.5) * 0.035, 0, 1);
          const f = t * 3; const k = Math.min(2, Math.floor(f)); const m = f - k; const a = S[k], b = S[k + 1];
          px[i] = a[0] + (b[0] - a[0]) * m; px[i + 1] = a[1] + (b[1] - a[1]) * m; px[i + 2] = a[2] + (b[2] - a[2]) * m;
        }
        g.putImageData(im, 0, 0);
        c.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/webp', 0.9);
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
  DUO.set(src, p); track(p);
  return p;
}
// The year on the Era poster: the year the photo was taken. In the product it is the year of cards_photos.event_date; without one,
// the group's debut year. Here: photo_year (photos.json), then event_date, then debutYear, then the debut table. null: no year drawn.
function eraYear(card) {
  const y = (v) => { if (v instanceof Date) return v.getFullYear(); const m = /^\s*(\d{4})/.exec(String(v ?? '')); return m ? +m[1] : null; };
  return y(card.photo_year) ?? y(card.event_date) ?? (card.debutYear === null ? null : (y(card.debutYear) ?? GROUP_DEBUT[card.group] ?? null));
}

/* ------------------------------------------------------------------ builders */
function nameSize(name) { const l = String(name).length; return l <= 5 ? 13.2 : l <= 7 ? 12.2 : l <= 9 ? 10.8 : l <= 11 ? 9.4 : 8.4; }
const gemSvg = (r, set) => `<svg class="kb-gem" viewBox="0 0 24 24" aria-hidden="true">${gemSet(set)[r]}</svg>`;
// the Full Art's sliding spectrum band (inside the aura's baked mask; never a var() in an image value)
const BANDG = {
  L: 'linear-gradient(122deg,rgba(255,79,139,0) 39%,#FF4F8B 42.5%,#FF9F45 45%,#FFE45C 47.5%,#6BF59A 50%,#44D4FF 52.5%,#6E7DFF 55%,#C46BFF 57.5%,rgba(196,107,255,0) 61%)',
};
const photo = (src, cls = '', z = 1) => `<img class="kb-ph ${cls}" src="${esc(src)}" alt="" draggable="false" decoding="async" style="--zs:${z}">`;

function textBlock(card, r, set) {
  const year = card.debutYear === null ? null : (card.debutYear ?? GROUP_DEBUT[card.group] ?? null);
  const meta = `${card.group ?? 'Soloist'}${year ? ` · ${year}` : ''}`;
  const num = String(card.num || '');
  const rate = r === 'L' ? `<em>${esc(card.rate || RATE.L)}</em>` : '';
  return `<div class="kb-txt">
    <b class="kb-name">${esc(card.name)}</b>${r === 'UR' ? `<span class="kb-name kb-gl kb-mv" aria-hidden="true"><span class="kb-gln kb-mv">${esc(card.name)}</span></span>` : ''}
    <div class="kb-ed">${gemSvg(r, set)}<span>${LABEL[r]}</span>${rate}</div>
    <div class="kb-meta"><span>${esc(meta)}</span><span class="kb-no kb-no-l">${esc(num)}</span><span class="kb-no kb-no-s">${esc(num.slice(4))}</span></div>
    <i class="kb-miss">Missing</i>
  </div>`;
}

function faceHTML(card, r, fx, fy, set, w, h) {
  const src = photoUrl(card);
  const txt = textBlock(card, r, set);
  const glare = '<i class="kb-l kb-glare kb-mv"></i>';
  switch (r) {
    case 'C':
      return `<i class="kb-l std-paper"></i><i class="kb-l std-print"></i>
        <div class="kb-win std-win">${photo(src, '', 1)}</div>${txt}<i class="kb-l std-sheen kb-mv"></i>${glare}`;
    case 'U':
      return `<i class="kb-l stg-steel"></i><i class="kb-l stg-rim"></i>
        <div class="kb-win stg-win">${photo(src, '', 1.13)}<i class="kb-l stg-plate"></i></div>${txt}
        <div class="kb-l kb-ring"><i class="kb-l stg-rays kb-mv"></i><i class="kb-l stg-streak kb-mv"></i></div>${glare}`;
    case 'R': {
      // A's window: 4.6 cqi in from every edge (90.8 x 145.3 cqi), the photo at x1.26 (1.26 x 1.035 across, as the window is taller)
      const kx = 1.26 * 1.035, ky = 1.26, ww = w * 0.908, wh = h - w * 0.092, rad = w * 0.024;
      const film = oceanURL(ww, wh, [fx / 100, (fy + 1) / 100, 0.21 * kx, 0.195 * ky], { r: rad }), board = oceanURL(w, h, null, { hole: w * 0.046 });
      const win = `url('${roundRectSvg(ww, wh, rad)}') 0 0/100% 100% no-repeat`;
      const mk = (v, x = '') => `-webkit-mask:${v};mask:${v};${x}`;
      // A's stacking, flattened for speed: no moving layer sits inside a rounded clip or a nested mask (each cost a render pass per frame)
      return `<i class="kb-l ho-brush"></i><i class="ho-streak kb-mv"></i>
        <div class="kb-win ho-win">${photo(src, '', 1.26)}</div>
        <div class="kb-l ho-in"><div class="kb-l ho-wash" style="${mk(`${win},${safeWash(fx, fy, kx, ky)}`, '-webkit-mask-composite:source-in;mask-composite:intersect')}"><i class="ho-rb kb-mv"></i></div>
          <div class="kb-l ho-film" style="${mk(`${film} 0 0/100% 100% no-repeat`)}"><i class="kb-l ho-filmbase"></i><i class="ho-rb kb-mv"></i><i class="ho-hot kb-mv"></i></div></div>
        <div class="kb-l ho-fdots" style="${mk(`${board} 0 0/100% 100% no-repeat`)}"><i class="kb-l ho-fdbase"></i><i class="ho-hot kb-mv"></i></div>
        <i class="kb-l ho-navy"></i>${txt}${glare}`;
    }
    case 'SR': {
      const year = eraYear(card);
      return `<div class="kb-win er-win"><img class="kb-ph er-duo er-css" src="${esc(src)}" alt="" draggable="false" decoding="async" style="--zs:1.092">
          <div class="kb-l er-alt er-alt1 kb-mv">${photo(src, '', 1.05)}</div><div class="kb-l er-alt er-alt2 kb-mv">${photo(src, '', 1.05)}</div></div>
        <i class="kb-l er-ridge"></i><div class="kb-l er-lcol"><i class="er-lc kb-mv"></i></div><i class="kb-l er-vio"></i>
        ${year ? `<span class="er-year kb-mv" aria-hidden="true">${year}</span>` : ''}<i class="kb-l er-pearl"></i>${txt}${glare}`;
    }
    case 'UR':
      return `<i class="kb-l gld-metal"></i><i class="kb-l gld-grain"></i><i class="kb-l gld-guil"></i><i class="kb-l gld-bevel"></i>
        <div class="kb-win gld-win">${photo(src, 'gld-ph', 1.12)}<i class="kb-l gld-plate"></i></div>${txt}
        <div class="kb-l kb-ring"><i class="kb-l gld-guil-l kb-mv"></i><i class="kb-l gld-glit kb-mv"></i><i class="kb-l gld-sweep kb-mv"></i></div>${glare}`;
    case 'L':
    default: {
      const fl = fullArtLights(fx, fy);
      return `<div class="kb-l fa-rimw"><i class="kb-l fa-rim"></i></div>
        <div class="kb-l fa-in">
          <div class="kb-l fa-ph kb-mv"><div class="kb-l fa-push">${photo(src, '', 1.05)}<i class="kb-l fa-dim"></i></div>${fl.aura}${fl.beam}</div>
          <span class="kb-l fa-bevel"></span><i class="kb-l fa-frame kb-mv" style="${(() => { const m = ellipseIn('L', fx, fy, MODEL.head, { x: 6.8, y: 8, w: 86.4, h: 139.7 }); return `-webkit-mask-image:${m};mask-image:${m}`; })()}"></i>${fl.flares}
          <i class="kb-l fa-scrim"></i><i class="kb-l fa-glass kb-mv"></i>${txt.replace('class="kb-txt"', 'class="kb-txt kb-mv"')}${glare}<i class="kb-l fa-edge"></i>
        </div>`;
    }
  }
}

/**
 * The face of a card, exactly w px wide and round(w / 0.6472) px high.
 * opts: { w (36..420), live (tilt + motion), owned (false: the missing ghost), isNew (no stamp here), blend (live Holo only: the one
 * plus-lighter foil layer, the measured exception; false gives the alpha fallback), gemSet ('new': the original Gold ingot in place
 * of the crown; default: the product's gems) }
 */
export function cardEl(card, opts = {}) {
  ensureStyle();
  const w = clamp(Math.round(opts.w ?? 287), 36, 420), h = Math.round(w / 0.6472);
  const r = RARITIES.includes(card.rarity) ? card.rarity : rarityOf(card);
  const [fx, fy] = focal(card);
  const el = document.createElement('div');
  const live = !!opts.live, ghost = opts.owned === false;
  el.className = `kb kb-card r-${r} ed-${EDITION[r]}${live ? ' kb-live kb-lit' : ''}${live && r === 'R' && opts.blend !== false ? ' kb-blend' : ''}${ghost ? ' kb-ghost' : ''}`;
  el.style.cssText = `width:${w}px;height:${h}px;--fx:${fx}%;--fy:${fy}%;--nf:${nameSize(card.name)}cqi`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${card.name}${card.group ? `, ${card.group}` : ''}, ${LABEL[r]} edition${ghost ? ', missing' : ''}`);
  if (opts.isNew) el.dataset.new = 'true';
  el.dataset.rarity = r;
  el.innerHTML = `<div class="kb-tilt"><div class="kb-face">${faceHTML(card, r, fx, fy, opts.gemSet, w, h)}</div></div>`;
  if (r === 'SR') {
    const duo = el.querySelector('.er-duo');
    duotone(photoUrl(card)).then((u) => { if (u) { duo.src = u; duo.classList.remove('er-css'); } });
  }
  el.kbSize = { w, h };
  if (live) el.kbCleanup = attachTilt(el);
  return el;
}

/**
 * The ladder strip: one idol's six editions as six small gems, owned lit and missing hollow, with "3 of 6 editions".
 * owned: edition codes ('C','U','R','SR','UR','L') or edition names ('std','stage','holo','era','gold','full').
 * opts: { size (gem px, default 18, 14 minimum), name (adds "Felix · "), label (replaces the count text), theme ('dark' | 'light'),
 *         gemSet ('new'), compact (gems only, the text goes to aria-label) }
 */
export function ladderEl(owned = [], opts = {}) {
  ensureStyle();
  const have = new Set((owned || []).map((c) => RARITY_OF_EDITION[c] || c));
  const n = RARITIES.filter((r) => have.has(r)).length;
  const label = opts.label ?? `${n} of 6 editions`;
  const el = document.createElement('div');
  el.className = `kb-ladder${opts.theme === 'light' ? ' kb-ladder-light' : ''}${opts.compact ? ' kb-ladder-compact' : ''}`;
  el.style.setProperty('--lg', `${Math.max(14, opts.size ?? 18)}px`);
  el.setAttribute('role', 'img');
  const list = (want) => RARITIES.filter((r) => have.has(r) === want).map((r) => LABEL[r]).join(', ') || 'none';
  el.setAttribute('aria-label', `${opts.name ? `${opts.name}: ` : ''}${label}. Owned: ${list(true)}. Missing: ${list(false)}.`);
  const set = gemSet(opts.gemSet);
  el.innerHTML = `<span class="kb-lg-gems">${RARITIES.map((r) => `<svg class="kb-lg-gem lg-${r} ${have.has(r) ? 'on' : 'off'}" viewBox="0 0 24 24" aria-hidden="true">${set[r]}</svg>`).join('')}</span>`
    + (opts.compact ? '' : `<span class="kb-lg-txt">${opts.name ? `<b>${esc(opts.name)}</b> · ` : ''}${esc(label)}</span>`);
  return el;
}

/** The back of every card. opts: { w, tell: null | 'R' | 'SR' | 'UR' | 'L' (an edge light in the edition colour, plus a glint when live), live } */
export function cardBackEl(opts = {}) {
  ensureStyle();
  const w = clamp(Math.round(opts.w ?? 287), 36, 420), h = Math.round(w / 0.6472);
  const el = document.createElement('div');
  el.className = `kb kb-back${opts.live ? ' kb-live kb-lit' : ''}`;
  el.style.cssText = `width:${w}px;height:${h}px`;
  if (opts.tell && ['R', 'SR', 'UR', 'L'].includes(opts.tell)) el.dataset.tell = opts.tell;
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Card back');
  const ring = 'Bunnyverse · KpopCards · Collector series 01 · ';
  el.innerHTML = `<div class="kb-tilt"><div class="kb-face">
    <i class="kb-l bk-base"></i><i class="kb-l bk-rays"></i><i class="kb-l bk-frame"></i>
    <i class="kb-l bk-corner bk-c1"></i><i class="kb-l bk-corner bk-c2"></i><i class="kb-l bk-corner bk-c3"></i><i class="kb-l bk-corner bk-c4"></i>
    <div class="kb-l bk-seal">
      <svg class="kb-l bk-ring" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="kb-ringp" d="M50 50m-41 0a41 41 0 1 1 82 0a41 41 0 1 1 -82 0"/></defs>
        <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(226,214,255,.22)" stroke-width=".4"/><circle cx="50" cy="50" r="35.5" fill="none" stroke="rgba(226,214,255,.22)" stroke-width=".4"/>
        <text><textPath href="#kb-ringp" textLength="252">${ring}</textPath></text></svg>
      <img class="kb-l bk-mascot" src="${MASCOT}" alt="" draggable="false" decoding="async">
    </div>
    <b class="kb-l bk-word" style="inset:auto 0 17cqi 0">KPOP<i>CARDS</i></b><span class="kb-l bk-set" style="inset:auto 0 11.6cqi 0">Series 01 · BV1</span>
    <i class="kb-l bk-sheen kb-mv"></i><i class="kb-l bk-glint kb-mv"></i><i class="kb-l bk-tell"></i><i class="kb-l kb-glare kb-mv"></i>
  </div></div>`;
  el.kbSize = { w, h };
  if (opts.live) el.kbCleanup = attachTilt(el);
  return el;
}

/** Lean the card and move its light by hand. x, y in -1..1, on in 0..1.
 * Writes the three light numbers (registered, non-inherited) only on the card's moving layers, so nothing static restyles or repaints,
 * and the lean as one transform on the tilt node. */
export function setLight(el, x = 0, y = 0, on = 1) {
  if (!el) return;
  const k = el._kb || (el._kb = { tilt: el.querySelector('.kb-tilt'), mv: [...el.querySelectorAll('.kb-mv')] });
  if (!el.classList.contains('kb-lit')) el.classList.add('kb-lit');
  x = clamp(x, -1, 1); y = clamp(y, -1, 1); on = clamp(on, 0, 1);
  const X = x.toFixed(4), Y = y.toFixed(4), O = on.toFixed(3);
  for (const n of k.mv) { const st = n.style; st.setProperty('--lx', X); st.setProperty('--ly', Y); st.setProperty('--lo', O); }
  if (k.tilt) k.tilt.style.transform = `perspective(420cqi) rotateX(${(-y * 11).toFixed(2)}deg) rotateY(${(x * 15).toFixed(2)}deg)`;
  el.kbLight = { x, y, on };
}

/** Pointer (mouse, pen, a pressed finger) and device-orientation tilt with a soft spring. Returns the cleanup. */
export function attachTilt(el) {
  if (!el || reduced()) return () => {};
  let tx = 0, ty = 0, to = 0, cx = 0, cy = 0, co = 0, raf = 0, base = null, gyro = false, pressed = false;
  const step = () => {
    raf = 0;
    const k = 0.16;
    cx += (tx - cx) * k; cy += (ty - cy) * k; co += (to - co) * 0.12;
    setLight(el, cx, cy, co);
    if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002 || Math.abs(to - co) > 0.004) raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
  const move = (e) => {
    if (el.dataset.auto) return;
    if (e.pointerType !== 'mouse' && !pressed) return;
    const b = el.getBoundingClientRect();
    tx = clamp(((e.clientX - b.left) / b.width) * 2 - 1, -1, 1);
    ty = clamp(((e.clientY - b.top) / b.height) * 2 - 1, -1, 1);
    to = 1; kick();
  };
  const leave = () => { if (el.dataset.auto || gyro) return; tx = ty = 0; to = 0; kick(); };
  const down = (e) => {
    pressed = true; move(e);
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function' && !gyro) D.requestPermission().then((s) => { if (s === 'granted') listenGyro(); }).catch(() => {});
  };
  const up = () => { pressed = false; leave(); };
  const orient = (e) => {
    if (el.dataset.auto || e.gamma == null || e.beta == null) return;
    if (!base) base = { g: e.gamma, b: e.beta };
    gyro = true;
    tx = clamp((e.gamma - base.g) / 22, -1, 1);
    ty = clamp((e.beta - base.b) / 22, -1, 1);
    to = Math.min(1, Math.hypot(tx, ty) * 1.6 + 0.25); kick();
  };
  let gyroOn = false;
  const listenGyro = () => { if (gyroOn) return; gyroOn = true; window.addEventListener('deviceorientation', orient); };
  if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') listenGyro();
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', leave);
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return () => {
    if (raf) cancelAnimationFrame(raf);
    el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave);
    el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
    if (gyroOn) window.removeEventListener('deviceorientation', orient);
  };
}

/** Resolves when the fonts are loaded and every image under root is decoded. */
export async function ready(root = document) {
  ensureStyle();
  const faces = ['850 20px "KB Archivo"', '900 20px "KB Archivo"', '760 20px "KB Archivo"', '500 12px "KB Mono"', '600 12px "KB Mono"', '500 12px "KB Sans"'];
  await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null)));
  await document.fonts.ready;
  while (pending.size) await Promise.all([...pending]);
  await new Promise((r) => setTimeout(r, 0));
  const imgs = [...(root.querySelectorAll ? root.querySelectorAll('img') : [])];
  await Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? (im.decode ? im.decode().catch(() => null) : null) : new Promise((res) => { im.addEventListener('load', () => (im.decode ? im.decode().then(res, res) : res()), { once: true }); im.addEventListener('error', res, { once: true }); }))));
}

export { LABEL, RATE, EDITION, RARITIES, GEM, GEM_NEW };
