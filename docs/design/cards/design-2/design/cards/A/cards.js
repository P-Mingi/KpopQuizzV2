// KpopCards DESIGN-2, direction A "Photocard Atelier" (designer D1-A).
// One ES module, no framework, no build step, no network beyond its own folder and the photo files: it injects cards.css,
// draws its textures once on a canvas (holo film, guilloche, dust, paper grain, the Era duotone) and exports the contract of
// W/CONTRACT.md. Every line is original. Nothing here is ported from any holo-card project.

const HERE = new URL('./', import.meta.url);
let BASE = new URL('../../../context/', import.meta.url);
const MASCOT = new URL('./img/mascot.png', HERE).href;

export const DIRECTION = { id: 'A', name: 'Photocard Atelier' };
export function setAssetBase(url) { BASE = new URL(url, typeof location !== 'undefined' ? location.href : HERE); }

/* ------------------------------------------------------------------ data */
const LABEL = { C: 'Standard', U: 'Stage', R: 'Holo', SR: 'Era', UR: 'Gold', L: 'Full Art' };
const RARITIES = ['C', 'U', 'R', 'SR', 'UR', 'L'];
// Debut years (public facts) for the meta line when a row has none, as the kit does.
const DEBUT = { BLACKPINK: 2016, aespa: 2020, 'Stray Kids': 2018, 'LE SSERAFIM': 2022, ATEEZ: 2018, ITZY: 2019, '(G)I-DLE': 2018, TWICE: 2015, IVE: 2021 };
// The game's own gem shapes (card-art.tsx sprite), drawn inline so a card needs no sprite on the page.
const GEM = {
  C: '<circle cx="12" cy="12" r="7"/>',
  U: '<path d="M12 3.2l8 8.8-8 8.8-8-8.8z"/>',
  R: '<path d="M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z"/>',
  SR: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>',
  UR: '<path d="M3.5 18.5h17l-1.4-10-4.6 4.2L12 5.5l-2.5 7.2-4.6-4.2zM4 20h16v1.5H4z"/>',
  L: '<path d="M10 2l1.9 6.1L18 10l-6.1 1.9L10 18l-1.9-6.1L2 10l6.1-1.9zM18.5 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
};
// Face size of the shared photo, per edition, relative to the card: .92 / 1.04 / 1.18 / 1.34 = steps of 12 % or more (U1 silhouette rule).
// --s is the scale applied inside each edition's window to reach that size.
const CROP = { C: 1, U: 1.04, R: 1.26, SR: 1.05, UR: 1.5, L: 1.1 };
const H_OF = (w) => Math.round(w / 0.6472);

/* ------------------------------------------------------------------ stylesheet + fonts */
let cssDone = null;
function injectCss() {
  if (cssDone) return cssDone;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./cards.css', HERE).href;
  link.dataset.paCards = 'A';
  cssDone = new Promise((res) => { link.onload = res; link.onerror = res; });
  document.head.appendChild(link);
  // the spectral gradient of the Full Art gem, defined once per page
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = '<defs><linearGradient id="pa-spec" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB3D6"/><stop offset=".35" stop-color="#FFE08A"/><stop offset=".62" stop-color="#A6F7C0"/><stop offset="1" stop-color="#9CD8FF"/></linearGradient></defs>';
  (document.body || document.documentElement).appendChild(svg);
  return cssDone;
}

/* ------------------------------------------------------------------ helpers */
const pending = new Set();
const track = (p) => { pending.add(p); p.finally(() => pending.delete(p)); return p; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const dprOf = () => Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const reducedMotion = () => (typeof document !== 'undefined' && document.documentElement.classList.contains('rm')) || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
const maskCss = (v, extra = '') => `-webkit-mask-image:${v};mask-image:${v};${extra}`;
const urlOf = (s) => `url('${s}')`;

function focalOf(card) {
  const m = /-(\d{1,3})-(\d{1,3})$/.exec(card.stem || '') || /-(\d{1,3})-(\d{1,3})(?:-2x)?\.webp$/.exec(card.file || '');
  return m ? { fx: clamp(+m[1], 0, 100), fy: clamp(+m[2], 0, 100) } : { fx: 50, fy: 30 };
}
function photoUrl(card) { if (card.src) return card.src; if (card.file) return new URL(card.file, BASE).href; return card.url || ''; }
function nameScale(name) { const n = String(name || '').length; return n <= 12 ? 1 : Math.max(0.62, 12 / n); }

/* ------------------------------------------------------------------ textures, drawn once per size and cached */
const TEX = new Map();
const memo = (key, f) => { if (!TEX.has(key)) TEX.set(key, f()); return TEX.get(key); };

// "Light Ocean": the holo film pattern. Rows of lightstick dots on arcs, as a crowd seen from the stage: near rows (bottom) big
// and wide apart, far rows (top) small and dense, every other row offset, a few dots missing and a few raised.
// face (optional, px of this canvas): dots shrink to nothing as they near the face ellipse, like a halftone parting round it.
function oceanURL(w, h, face = null) {
  const key = `ocean:${Math.round(w)}x${Math.round(h)}` + (face ? `:${face.map((v) => v.toFixed(3)).join(',')}` : '');
  return memo(key, () => {
    const d = dprOf(); const W = Math.round(w * d), H = Math.round(h * d); const c = canvas(W, H); const g = c.getContext('2d');
    const u = W / 100; const cx = W * 0.5, cy = H + W * 0.52; const rnd = rng(1080);
    const rMin = cy - H, rMax = Math.hypot(cx + 4 * u, cy);
    const F = face ? { x: face[0] * W, y: face[1] * H, rx: face[2] * W, ry: face[3] * H } : null;
    g.fillStyle = '#fff';
    let r = rMin + 1.2 * u, row = 0;
    while (r < rMax) {
      const t = clamp((r - rMin) / (rMax - rMin), 0, 1);
      const sp = u * (2.7 - 1.25 * t);
      const rad = sp * 0.33;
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
    return c.toDataURL('image/png');
  });
}
// Guilloche for the Gold board: our own rosette of wavy rings (two harmonics, the phase turning ring by ring), engraved dark with a
// light lip one pixel below, so it reads as cut metal.
function guillocheURL(w, h) {
  return memo(`guil:${w}x${h}`, () => {
    const d = dprOf(); const W = Math.round(w * d), H = Math.round(h * d); const c = canvas(W, H); const g = c.getContext('2d');
    const cx = W / 2, cy = H * 0.44; const lw = Math.max(0.6, W / 520);
    const pass = (dy, col) => {
      g.strokeStyle = col; g.lineWidth = lw;
      for (let i = 0; i < 44; i++) {
        const R = W * (0.22 + i * 0.026); g.beginPath();
        for (let k = 0; k <= 900; k++) {
          const a = (k / 900) * Math.PI * 2;
          const rr = R + W * 0.016 * Math.sin(14 * a + i * 0.42) + W * 0.006 * Math.sin(37 * a - i * 0.8);
          const x = cx + rr * Math.cos(a), y = cy + dy + rr * Math.sin(a) * 1.32;
          if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    };
    pass(lw * 1.1, 'rgba(255,247,214,.55)');
    pass(0, 'rgba(74,48,6,.55)');
    return c.toDataURL('image/png');
  });
}
// The Gold metal mask: the board ring plus the plaque bevel, where the mirror sweep may run (never on the photo).
// Gold geometry (cqi from the bottom): the full layout, and a taller plaque from 286 px down (the type is bigger there).
const GOLD_GEO = (w) => (w >= 287 ? { win: 41.2, plq: 31 } : w >= 150 ? { win: 45.4, plq: 35.2 } : w >= 85 ? { win: 47.4, plq: 37.2 } : { win: 51.4, plq: 41.2 });
function goldMaskURL(w, h) {
  return memo(`gmask:${w}x${h}`, () => {
    const G = GOLD_GEO(w);
    const d = dprOf(); const W = Math.round(w * d), H = Math.round(h * d); const c = canvas(W, H); const g = c.getContext('2d');
    const u = W / 100;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const cut = (l, t, r, b, ch) => { g.beginPath(); g.moveTo(l + ch, t); g.lineTo(r - ch, t); g.lineTo(r, t + ch); g.lineTo(r, b - ch); g.lineTo(r - ch, b); g.lineTo(l + ch, b); g.lineTo(l, b - ch); g.lineTo(l, t + ch); g.closePath(); };
    g.globalCompositeOperation = 'destination-out';
    cut(6.8 * u, 6.8 * u, W - 6.8 * u, H - G.win * u, 3.9 * u); g.fill();
    cut(6.8 * u, H - (6.2 + G.plq) * u, W - 6.8 * u, H - 6.2 * u, 2.9 * u); g.fill();
    return c.toDataURL('image/png');
  });
}
// Dust in the spotlight: soft out-of-focus specks, mostly inside the beam.
function motesURL(w, h) {
  return memo(`motes:${w}x${h}`, () => {
    const d = dprOf(); const W = Math.round(w * 1.16 * d), H = Math.round(h * 1.16 * d); const c = canvas(W, H); const g = c.getContext('2d');
    const u = W / 100; const rnd = rng(72);
    for (let i = 0; i < 46; i++) {
      const y = H * (0.04 + rnd() * 0.8); const spread = 0.12 + (y / H) * 0.34;
      const x = W * (0.5 + (rnd() - 0.5) * 2 * spread);
      const r = u * (0.25 + rnd() * rnd() * 1.5); const a = 0.25 + rnd() * 0.6;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,250,236,${a})`); gr.addColorStop(0.45, `rgba(255,246,228,${a * 0.55})`); gr.addColorStop(1, 'rgba(255,246,228,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    return c.toDataURL('image/png');
  });
}
// Paper grain for the matte stock.
function grainURL() {
  return memo('grain', () => {
    const N = 160; const c = canvas(N, N); const g = c.getContext('2d'); const im = g.createImageData(N, N); const rnd = rng(60);
    for (let i = 0; i < N * N; i++) { const v = rnd(); const dark = v < 0.5; im.data[i * 4] = dark ? 90 : 255; im.data[i * 4 + 1] = dark ? 80 : 252; im.data[i * 4 + 2] = dark ? 60 : 240; im.data[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * (rnd() < 0.08 ? 90 : 34)); }
    g.putImageData(im, 0, 0);
    // a few paper fibres
    g.strokeStyle = 'rgba(120,100,70,.10)'; g.lineWidth = 0.6;
    for (let i = 0; i < 14; i++) { const x = rnd() * N, y = rnd() * N, a = rnd() * 6.28, l = 6 + rnd() * 14; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    return c.toDataURL('image/png');
  });
}
// The Era rest picture: the photo printed in two inks (night violet and pearl white) with a fine print grain, baked once per photo.
const DUO = new Map();
function duotone(src) {
  if (DUO.has(src)) return DUO.get(src);
  const p = new Promise((resolve) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
    img.onload = () => {
      try {
        const W = img.naturalWidth, H = img.naturalHeight; const c = canvas(W, H); const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0); const im = g.getImageData(0, 0, W, H); const px = im.data; const rnd = rng(1090);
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
      } catch { resolve(null); } // a photo served without CORS: the CSS filter fallback stays
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
  DUO.set(src, p); track(p);
  return p;
}

/* ------------------------------------------------------------------ masks that depend on the card */
// The face-safe zone: an ellipse round the focal point (from the file name) where no film, wash or ring ever lands.
// Our photos put the face in a box x 33-67 %, y 13-46 % of the frame: the clean zone covers it plus hair line and chin (21 % x 19.5 %
// half sizes) times the edition's zoom k, then feathers out to 29 % x 26.5 %.
const safeMask = (fx, fy, kx, ky, kyOff = 0) => {
  const rx = 29 * kx, ry = 26.5 * ky; const inner = 72;
  return `radial-gradient(ellipse ${rx.toFixed(2)}% ${ry.toFixed(2)}% at ${fx.toFixed(2)}% ${(fy + kyOff).toFixed(2)}%,transparent 0 ${inner}%,rgba(0,0,0,.6) ${inner + 12}%,#000 100%)`;
};
const UV_MASK = 'conic-gradient(from 151deg at 18% -6%,transparent 0 3deg,#000 4deg 8deg,transparent 9deg 15deg,#000 16deg 19deg,transparent 20deg),conic-gradient(from 185deg at 84% -6%,transparent 0 2deg,#000 3deg 7deg,transparent 8deg 13deg,#000 14deg 16.5deg,transparent 17.5deg)';

/* ------------------------------------------------------------------ the face of a card */
function plateHTML(card, r, owned) {
  const name = esc(card.name);
  const debut = card.debutYear === null ? null : (card.debutYear ?? DEBUT[card.group] ?? null);
  const meta = `${esc(card.group || 'Soloist')}${debut ? ` · ${debut}` : ''}`;
  const num = esc(card.num || '');
  const rate = r === 'L' ? `<em class="pa-rate">${esc(card.rate || '0.3%')}</em>` : '';
  // Gold and Full Art: the stamped name carries a foil glint, a window sliding across a copy of the name (live cards only). The copy
  // is a sibling of the name, not a child, so the name's clipped gradient never repaints while the glint moves.
  const nameBlock = r === 'UR' || r === 'L'
    ? `<div class="pa-nwrap"><div class="pa-name">${name}</div><span class="pa-glint pa-name" aria-hidden="true"><span class="pa-name pa-gname">${name}</span></span></div>`
    : `<div class="pa-name">${name}</div>`;
  return (owned ? '' : '<span class="pa-miss">Missing</span>') + `<div class="pa-plate">`
    + nameBlock
    + `<div class="pa-ed"><svg class="pa-gem" viewBox="0 0 24 24" aria-hidden="true">${GEM[r]}</svg><span class="pa-edw">${LABEL[r]}</span>${rate}</div>`
    + `<div class="pa-meta"><span>${meta}</span><span class="pa-no">${num}</span></div></div>`;
}

function layersHTML(r, ctx) {
  const { src, fx, fy, w, h } = ctx;
  const img = `<img class="pa-img" src="${esc(src)}" alt="" decoding="async" draggable="false">`;
  const mv = (cls = '', style = '') => `<i class="pa-mv ${cls}"${style ? ` style="${style}"` : ''}></i>`;
  switch (r) {
    case 'C':
      return `<i class="pa-fill pa-grain" style="background-image:${urlOf(grainURL())}"></i>`
        + `<div class="pa-win">${img}</div>`
        + mv('pa-satin');
    case 'U': {
      // spot UV beams: never over the face either
      const uv = maskCss(`${UV_MASK},${safeMask(fx, fy, 1.04, 1.04, 1)}`, '-webkit-mask-composite:source-in;mask-composite:intersect;');
      return `<div class="pa-win">${img}</div>`
        + `<i class="pa-fill pa-uvrest" style="${uv}"></i>`
        + `<div class="pa-fill pa-uv" style="${uv}">${mv()}</div>`
        + `<i class="pa-fill pa-lacq"></i>`
        + mv('pa-gloss');
    }
    case 'R': {
      // window: 4.6cqi in from every edge (90.8 x 145.3cqi). The photo fits its height, so the zoom is 1.26 x 1.035 across, 1.26 down.
      const kx = 1.26 * 1.035, ky = 1.26;
      const ww = w * 0.908, wh = h - w * 0.092;
      const safeWin = safeMask(fx, fy, kx, ky, 1);
      // the dots part round the face: clean inside 21 % x 19.5 % (times the zoom), full size from 1.55 times that
      const face = [fx / 100, (fy + 1) / 100, 0.21 * kx, 0.195 * ky];
      return `<i class="pa-fill pa-brush"></i>`
        + `<div class="pa-win">${img}<div class="pa-fill pa-wash" style="${maskCss(safeWin)}">${mv('pa-rb')}</div>`
        + `<div class="pa-fill pa-film" style="${maskCss(urlOf(oceanURL(ww, wh, face)), '-webkit-mask-size:100% 100%;mask-size:100% 100%;')}"><i class="pa-fill pa-filmbase"></i>${mv('pa-rb')}${mv('pa-hot')}</div></div>`
        + `<div class="pa-fill pa-ring"><div class="pa-fill pa-fdots" style="${maskCss(urlOf(oceanURL(w, h)), '-webkit-mask-size:100% 100%;mask-size:100% 100%;')}">`
        + `<i class="pa-fill pa-fdbase"></i>${mv('pa-hot')}</div>${mv('pa-streak')}</div>`
        + `<i class="pa-fill pa-navy"></i>`;
    }
    case 'SR': {
      const year = esc(ctx.year || '');
      return `<div class="pa-win"><img class="pa-img pa-duo pa-cssduo" src="${esc(src)}" alt="" decoding="async" draggable="false" data-duo="1">`
        + `<div class="pa-fill pa-alt pa-alt1">${img}</div><div class="pa-fill pa-alt pa-alt2">${img}</div></div>`
        + (year ? `<span class="pa-mv pa-year" aria-hidden="true">${year}</span>` : '')
        + `<i class="pa-fill pa-ridge"></i>`
        + `<div class="pa-fill pa-lcol">${mv()}</div>`
        + `<i class="pa-fill pa-vio"></i>`
        + `<i class="pa-fill pa-pearl"></i>`;
    }
    case 'UR':
      return `<i class="pa-fill pa-guil" style="background-image:${urlOf(guillocheURL(w, h))}"></i>`
        + `<i class="pa-fill pa-bev"></i>`
        + `<div class="pa-win">${img}</div>`
        + `<div class="pa-fill pa-ring" style="${maskCss(urlOf(goldMaskURL(w, h)), '-webkit-mask-size:100% 100%;mask-size:100% 100%;')}">${mv()}</div>`
        + `<i class="pa-fill pa-plqb"></i><i class="pa-fill pa-plq"></i>`;
    case 'L': {
      const rings = 'repeating-radial-gradient(ellipse 100% 92% at ' + fx + '% ' + (fy + 1) + '%,#000 0,#000 .26cqi,transparent .58cqi,transparent 2.05cqi)';
      // rings live outside the face (zoom 1.1): clean to 23 % x 21 %, strongest round the shoulders and the hair, gone near the edges
      const aura = `radial-gradient(ellipse 66% 52% at ${fx}% ${fy + 2}%,transparent 0 47%,rgba(0,0,0,.7) 58%,#000 70%,rgba(0,0,0,.7) 86%,rgba(0,0,0,.3) 100%)`;
      return `<div class="pa-win"><div class="pa-par"><div class="pa-push">${img}</div></div></div>`
        + `<div class="pa-fill pa-aura" style="${maskCss(`${rings},${aura}`, '-webkit-mask-composite:source-in;mask-composite:intersect;')}">${mv()}</div>`
        + `<i class="pa-fill pa-room"></i><div class="pa-fill pa-beam"><div class="pa-mv pa-spot"><i class="pa-cone"></i></div></div>`
        + `<i class="pa-mv pa-motes" style="background-image:${urlOf(motesURL(w, h))}"></i>`
        + `<i class="pa-fill pa-scrim"></i>`
        + `<div class="pa-mv pa-flares"><i class="pa-flare f1"></i><i class="pa-flare f2"></i><i class="pa-flare f3"></i></div>`
        + `<div class="pa-mv pa-float"><i class="pa-crop c1"></i><i class="pa-crop c2"></i><i class="pa-crop c3"></i><i class="pa-crop c4"></i></div>`
        + `<i class="pa-fill pa-edge"></i><div class="pa-fill pa-rim">${mv()}</div>`;
    }
    default: return `<div class="pa-win">${img}</div>`;
  }
}

/**
 * cardEl(card, opts): one card, exactly w px wide and round(w / 0.6472) px high.
 * card: a photos.json row; `rarity` picks the edition. opts: { w, live, owned, isNew }.
 */
export function cardEl(card, opts = {}) {
  injectCss();
  const w = Math.round(clamp(+opts.w || 287, 36, 420)); const h = H_OF(w);
  const r = RARITIES.includes(card.rarity) ? card.rarity : 'C';
  const owned = opts.owned !== false;
  const { fx, fy } = focalOf(card);
  const src = photoUrl(card);
  const year = card.photo_year || card.debutYear || DEBUT[card.group] || '';
  const root = document.createElement('div');
  root.className = `pa pa--${r}${owned ? '' : ' pa--ghost'}`;
  root.style.cssText = `width:${w}px;height:${h}px;--fx:${fx}%;--fy:${fy}%;--s:${CROP[r]};--nk:${nameScale(card.name)}`;
  root.dataset.rarity = r; root.dataset.edition = LABEL[r];
  if (opts.isNew) root.dataset.new = '1';
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', `${card.name}${card.group ? `, ${card.group}` : ''}, ${LABEL[r]} edition${owned ? '' : ', missing'}`);
  root.innerHTML = `<div class="pa-tilt"><div class="pa-face">${layersHTML(r, { src, fx, fy, w, h, year })}${plateHTML(card, r, owned)}<i class="pa-glare"></i></div></div>`;
  if (r === 'SR') {
    const duoImg = root.querySelector('.pa-duo');
    duotone(src).then((u) => { if (u) { duoImg.src = u; duoImg.classList.remove('pa-cssduo'); } });
  }
  if (opts.live) attachTilt(root);
  return root;
}

/* ------------------------------------------------------------------ the back */
/**
 * cardBackEl({ w, tell }): the back of every card. tell 'R' | 'SR' | 'UR' | 'L' lights its edge in that edition's material
 * (silver, violet pearl, gold, spectrum) and runs a slow glint, as a truthful pre-flip hint. Null: a plain back.
 */
export function cardBackEl(opts = {}) {
  injectCss();
  const w = Math.round(clamp(+opts.w || 287, 36, 420)); const h = H_OF(w);
  const root = document.createElement('div');
  root.className = 'pa pa-back' + (opts.tell ? ' pa--anim' : '');
  root.style.cssText = `width:${w}px;height:${h}px`;
  if (opts.tell && ['R', 'SR', 'UR', 'L'].includes(opts.tell)) root.dataset.tell = opts.tell;
  root.setAttribute('role', 'img'); root.setAttribute('aria-label', 'KpopCards card, face down');
  const oc = urlOf(oceanURL(w, h));
  root.innerHTML = `<div class="pa-tilt"><div class="pa-face">`
    + `<i class="pa-fill pa-bk-emb2" style="${maskCss(oc, '-webkit-mask-size:100% 100%;mask-size:100% 100%;')}"></i>`
    + `<i class="pa-fill pa-bk-emb" style="${maskCss(oc, '-webkit-mask-size:100% 100%;mask-size:100% 100%;')}"></i>`
    + `<i class="pa-fill pa-bk-fade"></i><i class="pa-fill pa-bk-key"></i>`
    + `<span class="pa-bk-top">Photocard</span>`
    + `<span class="pa-bk-seal"><img src="${MASCOT}" alt="" draggable="false"></span>`
    + `<span class="pa-bk-word">KPOPCARDS</span><span class="pa-bk-small">Bunnyverse series BV1</span>`
    + `<i class="pa-mv pa-bk-glint"></i><i class="pa-fill pa-bk-tell"></i>`
    + `<i class="pa-glare"></i></div></div>`;
  return root;
}

/* ------------------------------------------------------------------ light and tilt */
/** setLight(el, x, y, on): x, y in -1..1 lean the card and move the light; on 0..1 is how much light hits it. */
export function setLight(el, x, y, on = 1) {
  if (!el) return;
  const s = el.style;
  s.setProperty('--lx', clamp(+x || 0).toFixed(4));
  s.setProperty('--ly', clamp(+y || 0).toFixed(4));
  s.setProperty('--lo', clamp(+on, 0, 1).toFixed(3));
  if (!el.classList.contains('pa--lit')) el.classList.add('pa--lit');
}

/**
 * attachTilt(el): pointer (and drag) tilt, and the gyroscope on phones (iOS asks on the first tap). A critically damped spring that
 * stops when it settles, so a card at rest costs nothing. Reduced motion: no tilt at all, the card keeps its rest pose.
 * Returns a cleanup function.
 */
export function attachTilt(el) {
  if (!el) return () => {};
  if (el.__paTilt) return el.__paTilt;
  if (reducedMotion()) { el.classList.add('pa--rm'); return () => {}; }
  el.classList.add('pa--live');
  let tx = 0, ty = 0, to = 0, x = 0, y = 0, o = 0, vx = 0, vy = 0, vo = 0, raf = 0, last = 0;
  const K = 140, C = 2 * Math.sqrt(K);
  const step = (t) => {
    const dt = Math.min(0.034, Math.max(0.001, (t - last) / 1000)); last = t;
    vx += (K * (tx - x) - C * vx) * dt; x += vx * dt;
    vy += (K * (ty - y) - C * vy) * dt; y += vy * dt;
    vo += (K * (to - o) - C * vo) * dt; o += vo * dt;
    setLight(el, x, y, clamp(o, 0, 1));
    if (Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(to - o) < 0.002 && Math.abs(vx) + Math.abs(vy) + Math.abs(vo) < 0.01) { setLight(el, tx, ty, to); raf = 0; return; }
    raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const onMove = (e) => {
    const b = el.getBoundingClientRect();
    tx = clamp(((e.clientX - b.left) / b.width) * 2 - 1); ty = clamp(((e.clientY - b.top) / b.height) * 2 - 1); to = 1; kick();
  };
  const onLeave = () => { tx = 0; ty = 0; to = 0; kick(); };
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerdown', onMove);
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('pointercancel', onLeave);
  // gyroscope: zero on the phone's resting angle, clamp to 20 degrees, low-pass
  let base = null, gx = 0, gy = 0; let oriOn = false;
  const onOri = (e) => {
    if (e.gamma == null || e.beta == null) return;
    if (!base) base = { g: e.gamma, b: e.beta };
    gx += (clamp((e.gamma - base.g) / 20) - gx) * 0.25; gy += (clamp((e.beta - base.b) / 20) - gy) * 0.25;
    tx = gx; ty = gy; to = 0.85; kick();
  };
  const hoverless = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  let ask = null;
  if (hoverless && typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
    const DOE = window.DeviceOrientationEvent;
    if (typeof DOE.requestPermission === 'function') {
      ask = () => DOE.requestPermission().then((s) => { if (s === 'granted' && !oriOn) { window.addEventListener('deviceorientation', onOri); oriOn = true; } }).catch(() => {});
      el.addEventListener('click', ask, { once: true });
    } else { window.addEventListener('deviceorientation', onOri); oriOn = true; }
  }
  const cleanup = () => {
    el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerdown', onMove);
    el.removeEventListener('pointerleave', onLeave); el.removeEventListener('pointercancel', onLeave);
    if (ask) el.removeEventListener('click', ask);
    if (oriOn) window.removeEventListener('deviceorientation', onOri);
    if (raf) cancelAnimationFrame(raf);
    el.classList.remove('pa--live'); delete el.__paTilt;
  };
  el.__paTilt = cleanup;
  return cleanup;
}

/* ------------------------------------------------------------------ ready */
/** ready(root): resolves when the stylesheet and fonts are loaded, the Era duotones baked and every image under root decoded. */
export async function ready(root = document) {
  await injectCss();
  await Promise.all(['900 40px "PA Archivo"', '500 12px "PA Mono"', '600 16px "PA Fraunces"'].map((f) => document.fonts.load(f).catch(() => null)));
  await document.fonts.ready;
  while (pending.size) await Promise.all([...pending]);
  await new Promise((r) => setTimeout(r, 0));
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? null : new Promise((res) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }))));
  await Promise.all(imgs.filter((i) => i.isConnected && i.naturalWidth && i.decode).map((i) => i.decode().catch(() => null)));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
