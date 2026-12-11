// KpopCards DESIGN-2, D2: the booster. A printed pillow pack in CSS 3D: a matte ink body (or, on the Golden pack, a pearl foil body),
// spot foil zones whose shapes are generated once on a canvas and used as static masks, a spot-gloss gem monogram, a gloss sticker,
// metallised crimps with serrated edges, two tear notches and a ragged tear line made of 16 strips. Only transform and opacity move.
import { GEM_PATH, RARITIES } from './gems.js';

export const PACK_RATIO = 0.6;            // width / height
const CT = 7.2, CB = 7.2;                 // crimp heights, % of H
const SER = 1.25, TEETH = 28;             // serration depth (% of H) and teeth across
const TY = 11.4, TJ = 0.55;               // tear line (% of H) and its jitter
const NS = 16;                            // strips of the flap
const NOTCH_D = 3.2, NOTCH_H = 1.5;       // notch depth (% of W) and half height (% of H)
const MASCOT = new URL('../../context/kit/img/mascot.png', import.meta.url).href;

/** Colourways: one print, several inks, as K-pop album versions. The Golden pack is a different material, not a colourway. */
export const INKS = {
  all: { name: 'All idols', body: '#2338C4', mid: '#1A2B9A', edge: '#0F1C70', dot: '#7891FA', deep: '#1A2A93', crimp: '#1E2C86', type: '#FFFFFF', note: 'Cobalt' },
  girls: { name: 'Girl groups', body: '#DC4656', mid: '#AE2E43', edge: '#6E1328', dot: '#F7A1AB', deep: '#A82842', crimp: '#8A1E35', type: '#FFFFFF', note: 'Coral' },
  boys: { name: 'Boy groups', body: '#13785F', mid: '#0D5A48', edge: '#063429', dot: '#4FB898', deep: '#0C5246', crimp: '#0A4538', type: '#FFFFFF', note: 'Pine' },
  solo: { name: 'Soloists', body: '#EFE8DC', mid: '#DCD1BF', edge: '#B4A78F', dot: '#C9BBA2', deep: '#DCD2C2', crimp: '#CFC3AE', type: '#16131C', note: 'Bone' },
};

const pc = (v) => `${(+v).toFixed(3)}%`;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);

// the ragged tear line: a slow wave plus small fibres, fixed so every pack tears the same way (x, y in % of W and H)
const RAG = (() => { seed = 11; const p = []; const N = 48; for (let i = 0; i <= N; i++) { const x = (i / N) * 100; const y = TY + Math.sin(i * 0.61) * TJ * 0.6 + (rnd() - 0.5) * TJ * 1.4; p.push([x, y]); } return p; })();
const ragAt = (x) => { const N = RAG.length - 1; const t = clamp(x / 100, 0, 1) * N; const i = Math.min(N - 1, Math.floor(t)); const k = t - i; return RAG[i][1] * (1 - k) + RAG[i + 1][1] * k; };
const serAt = (x) => { const t = (x / 100) * TEETH * 2; const k = t - Math.floor(t); const tri = Math.floor(t) % 2 ? 1 - k : k; return tri * SER; };

// the pillow pulls the film in toward each crimp: 3 % of the width at its deepest, just under (and over) the seal
const PINCH = 3;
const pinchAt = (y) => (y <= CT || y >= 100 - CB ? 0 : PINCH * (Math.exp(-(((y - CT - 0.9) / 6.2) ** 2)) + Math.exp(-(((y - (100 - CB) + 0.9) / 6.2) ** 2))));
const notchAt = (y) => (Math.abs(y - TY) < NOTCH_H ? NOTCH_D * (1 - Math.abs(y - TY) / NOTCH_H) : 0);
function sidePts(right, from, to) {
  const X = (v) => (right ? 100 - v : v);
  const ys = [CT];
  for (let y = CT + 0.5; y < 100 - CB; y += y < CT + 12 || y > 100 - CB - 12 ? 0.8 : 6) ys.push(y);
  ys.push(TY - NOTCH_H, TY, TY + NOTCH_H, 100 - CB); ys.sort((a, b) => a - b);
  const pts = [];
  for (const y of ys) if (y >= from - 0.01 && y <= to + 0.01) pts.push([X(y === CT || y === 100 - CB ? 0 : pinchAt(y) + notchAt(y)), y]);
  return pts;
}
function polyWhole() {
  const p = [];
  for (let i = 0; i <= TEETH * 2; i++) { const x = (i / (TEETH * 2)) * 100; p.push([x, i % 2 ? SER : 0]); }
  p.push(...sidePts(true, 0, 100));
  for (let i = TEETH * 2; i >= 0; i--) { const x = (i / (TEETH * 2)) * 100; p.push([x, 100 - (i % 2 ? SER : 0)]); }
  p.push(...sidePts(false, 0, 100).reverse());
  return `polygon(${p.map(([x, y]) => `${pc(x)} ${pc(y)}`).join(',')})`;
}
function polyBody() {
  const p = RAG.map(([x, y]) => [x, y]);
  p.push(...sidePts(true, TY + 0.1, 100));
  for (let i = TEETH * 2; i >= 0; i--) { const x = (i / (TEETH * 2)) * 100; p.push([x, 100 - (i % 2 ? SER : 0)]); }
  p.push(...sidePts(false, TY + 0.1, 100).reverse());
  return `polygon(${p.map(([x, y]) => `${pc(x)} ${pc(y)}`).join(',')})`;
}
// the white core of the torn film: a thin ragged band along the tear line
function polyRim() {
  const a = RAG.map(([x, y]) => [x, y - 0.12]);
  const b = RAG.slice().reverse().map(([x, y], k) => [x, y + 0.42 + (k % 3 === 0 ? 0.18 : 0)]);
  return `polygon(${[...a, ...b].map(([x, y]) => `${pc(x)} ${pc(y)}`).join(',')})`;
}
const STRIP_H = TY + TJ + 1.2; // % of H: the strip boxes reach just under the lowest point of the rag
function polyStrip(i) {
  const x0 = (i / NS) * 100, x1 = ((i + 1) / NS) * 100, w = x1 - x0;
  const lx = (x) => ((x - x0) / w) * 100, ly = (y) => (y / STRIP_H) * 100;
  const top = [[x0, serAt(x0)]];
  for (let k = 1; k < TEETH * 2; k++) { const x = (k / (TEETH * 2)) * 100; if (x > x0 && x < x1) top.push([x, k % 2 ? SER : 0]); }
  top.push([x1, serAt(x1)]);
  const bot = [[x1, ragAt(x1)]];
  for (let k = RAG.length - 1; k >= 0; k--) { const [x, y] = RAG[k]; if (x > x0 && x < x1) bot.push([x, y]); }
  bot.push([x0, ragAt(x0)]);
  let pts = [...top, ...bot];
  if (i === 0 || i === NS - 1) {
    // the outer edge of the first and last strip: straight on the crimp, then the pinched film down to the tear line
    const side = []; for (let y = CT; y <= TY + TJ; y += 0.5) side.push(y);
    if (i === 0) pts = [...top, ...bot.slice(0, -1), ...side.reverse().map((y) => [x0 + (y <= CT ? 0 : pinchAt(y) + notchAt(y)), y])];
    else pts = [...top, ...side.map((y) => [x1 - (y <= CT ? 0 : pinchAt(y) + notchAt(y)), y]), ...bot.slice(1)];
  }
  return `polygon(${pts.map(([x, y]) => `${pc(lx(x))} ${pc(ly(y))}`).join(',')})`;
}

/* -------------------------------------------------------------------------------------------------- generated textures */
let GRAIN = null;
/** A 160 px tile of paper and film grain (light and dark specks), painted once and used as a static background. */
export function grainURL() {
  if (GRAIN) return GRAIN;
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d'); const d = x.createImageData(160, 160);
  seed = 3;
  for (let i = 0; i < d.data.length; i += 4) {
    const n = rnd(); const v = n > 0.5 ? 255 : 0; const a = Math.abs(n - 0.5) * 2;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.round(a * a * 46);
  }
  x.putImageData(d, 0, 0);
  // a few long fibres, as in uncoated board
  x.globalAlpha = 0.05; x.strokeStyle = '#fff'; x.lineWidth = 0.6;
  for (let k = 0; k < 26; k++) { x.beginPath(); const a = rnd() * 160, b = rnd() * 160; x.moveTo(a, b); x.bezierCurveTo(a + 8, b + rnd() * 6, a + 14, b - rnd() * 6, a + 22, b + rnd() * 4); x.stroke(); }
  GRAIN = c.toDataURL('image/png');
  return GRAIN;
}
let BRUSH = null;
/** A fine horizontal brushing for the metal of the foils and crimps (static). */
function brushURL() {
  if (BRUSH) return BRUSH;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'); seed = 5;
  for (let y = 0; y < 64; y++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${(rnd() * 0.09).toFixed(3)})`; x.fillRect(0, y, 256, 1); }
  for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(255,255,255,${(rnd() * 0.12).toFixed(3)})`; x.fillRect(rnd() * 256, rnd() * 64, 20 + rnd() * 80, 0.5); }
  BRUSH = c.toDataURL('image/png');
  return BRUSH;
}

const gemPath = (r) => new Path2D(GEM_PATH[r]);
function drawGem(x, r, cx, cy, size) { x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24); x.fill(gemPath(r)); x.restore(); }

/** The hero set code "BV1": Archivo Expanded Black, baseline and size in pack units. Used by the foil mask (regular) and the ink image (Golden). */
function drawHero(x, W, H) {
  x.save();
  x.font = `900 ${(W * 0.4).toFixed(1)}px Archivo`;
  try { x.fontStretch = 'expanded'; } catch { /* older canvas: normal width */ }
  x.textBaseline = 'alphabetic';
  x.letterSpacing = `${(-W * 0.012).toFixed(1)}px`;
  x.fillText('BV1', -W * 0.03, H * 0.874);
  x.restore();
}
function rrect(x, w, h, r) { x.beginPath(); x.moveTo(-w / 2 + r, -h / 2); x.arcTo(w / 2, -h / 2, w / 2, h / 2, r); x.arcTo(w / 2, h / 2, -w / 2, h / 2, r); x.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r); x.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r); x.closePath(); }
/** The hand of five photocards printed tone on tone (the deeper ink of the colourway); the front card's die line is foil. */
const FAN = { px: 0.235, py: 0.572, w: 0.25, a0: -26, da: 10.5 };
function fanCard(x, W, H, k, fn) {
  const w = W * FAN.w, h = w / 0.6472, a = ((FAN.a0 + FAN.da * k) * Math.PI) / 180;
  x.save(); x.translate(W * FAN.px, H * FAN.py); x.rotate(a); x.translate(0, -h * 0.6); fn(w, h); x.restore();
}
function drawLadder(x, W, H, alphaOf) {
  let gx = W * 0.075; const gy = H * 0.262;
  RARITIES.forEach((r, i) => { const s = W * (0.044 + i * 0.0035); x.globalAlpha = alphaOf(r); drawGem(x, r, gx + s / 2, gy, s); gx += s + W * 0.016; });
  x.globalAlpha = 1;
}
/** The stage: the centre of the arcs, on the cap line of the hero code */
const STAGE = { x: 0.5, y: 0.705 };
const BEAM = { axis: -103, half: 9.5 };   // degrees from the +x axis (-90 = straight up), half width
/** calls fn(x, y, d, row, angleDeg) for every lightstick dot of the sea (pack units: px of a W x H face) */
function seaDots(W, H, fn) {
  const sx = W * STAGE.x, sy = H * STAGE.y, top = H * 0.235;
  let row = 0;
  for (let rad = W * 0.085; rad < W * 1.32; rad += W * 0.034, row++) {
    if (row % 9 === 8) continue; // an aisle between two blocks of seats
    const d = W * (0.02 - 0.008 * Math.min(1, rad / (W * 1.25)));
    const dash = d * 2.35, off = ((row * 0.37) % 1) * dash, n = Math.floor((Math.PI * rad) / dash);
    for (let k = 0; k <= n; k++) {
      const a = Math.PI + (k * dash + off) / rad; // from the left (180 deg) over the top to the right (360 deg)
      const x = sx + Math.cos(a) * rad, y = sy + Math.sin(a) * rad * 0.92;
      if (x < -d || x > W + d || y < top || y > sy - d * 0.6) continue;
      fn(x, y, d, row, (a * 180) / Math.PI - 360);
    }
  }
}
const inBeam = (deg) => Math.abs(deg - BEAM.axis) < BEAM.half;
const MASKS = new Map();
/**
 * The static masks of one pack size, painted once after the fonts load (cached by kind and size):
 * foil  = where the spot foil is (regular: the hero code, the gem ladder, the front card's die line, two rules; golden: the Holo star, the band rules)
 * gloss = the spot-gloss monogram of the six gems (regular) or a guilloche of fine arcs (golden)
 * tone  = regular: the tone-on-tone hand of five photocards (filled with the deeper ink of the colourway)
 * ink   = golden: the hero code and the ladder in black ink, the ladder dimmed under Holo (card 5 is Holo or better)
 */
export async function packMasks(W, kind) {
  const key = `${kind}:${W}`;
  if (MASKS.has(key)) return MASKS.get(key);
  await document.fonts.load(`900 ${Math.round(W * 0.43)}px Archivo`).catch(() => null);
  const H = Math.round(W / PACK_RATIO), S = 2;
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W * S); c.height = Math.round(H * S); const x = c.getContext('2d'); x.scale(S, S); x.fillStyle = '#000'; x.strokeStyle = '#000'; return [c, x]; };
  const hair = Math.max(0.6, W * 0.0028);
  const out = {};
  if (kind === 'golden') {
    const [c, x] = mk();
    drawGem(x, 'R', W * 0.155, H * 0.424, W * 0.13);
    x.fillRect(W * 0.0, H * 0.352, W, hair);
    x.fillRect(W * 0.0, H * 0.497 - hair, W, hair);
    x.fillRect(W * 0.075, H * 0.236, W * 0.42, hair);
    out.foil = c.toDataURL('image/png');
    const [c2, x2] = mk();
    // the hero code in black ink, with a hairline of light under its lower edges (the ink sits in a shallow deboss of the foil)
    x2.save(); x2.translate(0, Math.max(0.5, W * 0.003)); x2.fillStyle = 'rgba(255,250,236,.8)'; drawHero(x2, W, H); x2.restore();
    x2.fillStyle = '#17130D'; drawHero(x2, W, H);
    drawLadder(x2, W, H, (r) => (r === 'C' || r === 'U' ? 0.22 : 1));
    out.ink = c2.toDataURL('image/png');
    // guilloche: concentric fine arcs from a point off the pack (a security-print pattern, our own)
    const [c3, x3] = mk();
    x3.lineWidth = Math.max(0.45, W * 0.002);
    for (let r = W * 0.08; r < W * 1.9; r += W * 0.026) { x3.beginPath(); x3.arc(W * 1.1, H * 0.18, r, 0, Math.PI * 2); x3.stroke(); }
    out.gloss = c3.toDataURL('image/png');
  } else {
    const [c, x] = mk();
    drawHero(x, W, H);
    // spot foil on the near rows (the first three, lit by the stage) and on the seats under the one beam
    seed = 21;
    seaDots(W, H, (px, py, d, row, deg) => {
      const lit = rnd();
      if (!(row < 3 || inBeam(deg))) return;
      // the beam fades out toward the back of the hall; a few seats are dimmer (a real crowd is never even)
      x.globalAlpha = Math.max(0, Math.min(1, (py - H * 0.24) / (H * 0.2))) * (lit < 0.18 ? 0.55 : 1);
      x.beginPath(); x.arc(px, py, d / 2, 0, Math.PI * 2); x.fill();
    });
    x.globalAlpha = 1;
    out.foil = c.toDataURL('image/png');
    // tone on tone: every other seat in the lighter dot ink, dimmer toward the back rows and the top; the beam as a faint cone
    const [c4, x4] = mk();
    const sx = W * STAGE.x, sy = H * STAGE.y;
    const bg = x4.createLinearGradient(0, sy, 0, H * 0.16); bg.addColorStop(0, 'rgba(0,0,0,.55)'); bg.addColorStop(0.5, 'rgba(0,0,0,.22)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    x4.fillStyle = bg; x4.beginPath(); x4.moveTo(sx, sy);
    for (const dd of [-1, 1]) { const ang = ((BEAM.axis + dd * BEAM.half * 1.1) * Math.PI) / 180; x4.lineTo(sx + Math.cos(ang) * H, sy + Math.sin(ang) * H); }
    x4.closePath(); x4.fill();
    seed = 21;
    seaDots(W, H, (px, py, d, row, deg) => {
      const lit = rnd();
      if (row < 3 || inBeam(deg)) return;
      const fade = Math.min(1, (py - H * 0.235) / (H * 0.12)) * (1 - Math.min(0.5, row / 44)) * (lit < 0.22 ? 0.45 : lit > 0.94 ? 1.25 : 1);
      x4.globalAlpha = Math.max(0, Math.min(1, fade)); x4.fillStyle = '#000'; x4.beginPath(); x4.arc(px, py, d / 2, 0, Math.PI * 2); x4.fill();
    });
    x4.globalAlpha = 1;
    out.tone = c4.toDataURL('image/png');
    // spot-gloss monogram: the six gems on a staggered grid, only seen when the light grazes it
    const [c3, x3] = mk();
    const step = W * 0.135; let row = 0;
    for (let y = H * 0.09; y < H * 1.02; y += step * 0.86, row++) {
      for (let k = -1, X = (row % 2 ? step / 2 : 0) - step * 0.2; X < W + step; X += step, k++) {
        const r = RARITIES[(k + row * 2 + 60) % 6]; drawGem(x3, r, X, y, W * 0.05);
      }
    }
    out.gloss = c3.toDataURL('image/png');
  }
  MASKS.set(key, out);
  return out;
}

/* -------------------------------------------------------------------------------------------------- markup */
const LOTS = ['A', 'B', 'C', 'D', 'E', 'F'];
function stickerSVG(id, golden) {
  const ring = golden ? '#16120B' : '#16131C';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><path id="${id}t" d="M50 50m-34 0a34 34 0 1 1 68 0"/><path id="${id}b" d="M50 50m-38.5 0a38.5 38.5 0 1 0 77 0"/></defs>
  <circle cx="50" cy="50" r="48" fill="#FBFAF7"/><circle cx="50" cy="50" r="45.2" fill="none" stroke="${ring}" stroke-width=".7"/>
  <text font-family="Archivo" font-weight="900" font-stretch="112%" font-size="9.6" letter-spacing="1.4" fill="${ring}"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">5 PHOTOCARDS</textPath></text>
  <image href="${MASCOT}" x="28" y="28" width="44" height="44"/></svg>`;
}
function inkPrint(kind, theme, lot) {
  const ink = INKS[theme] || INKS.all;
  // three labels on the front: the wordmark, "Series 1 · All idols", and "5 photocards" (on the sticker); the notch marks are print marks
  return `<div class="pf-print">
    <span class="wm">KPOPCARDS</span>
    <span class="ser">Series 1 <i></i> ${ink.name}</span>
    <span class="nt l"></span><span class="nt r"></span>
  </div>`;
}
/** the back seam: the edition key, the lot code and the small print (they left the front) */
function backPrint(kind, theme, lot) {
  const ed = [['C', 'Standard', '1 in 2'], ['U', 'Stage', '1 in 4'], ['R', 'Holo', '1 in 10'], ['SR', 'Era', '1 in 22'], ['UR', 'Gold', '1 in 83'], ['L', 'Full Art', '1 in 333']];
  const gem = (r) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GEM_PATH[r]}"/></svg>`;
  return `<div class="pb">
    <p class="pb-h">1 of 6 editions</p>
    <ul class="pb-ed">${ed.map(([r, n, o]) => `<li${kind === 'golden' && (r === 'C' || r === 'U') ? ' class="dim"' : ''}>${gem(r)}<span>${n}</span><em>${o}</em></li>`).join('')}</ul>
    <p class="pb-sp">5 photocards, each one of 6 editions. ${kind === 'golden' ? 'Golden pack: card 5 is Holo or better. ' : ''}Odds for every edition at bunnyverse.org/kpopcards/odds. Free game, no purchase needed.</p>
    <p class="pb-lot">BV1 \u00B7 SERIES 1 \u00B7 LOT 2612 \u00B7 ${lot}</p>
  </div>`;
}
function tearBand() { return ''; }
function crimp(pos) { return `<i class="crimp ${pos}"><i class="c-sh"></i></i>`; }

function faceHTML(kind, theme, lot, id) {
  const g = kind === 'golden';
  return `<div class="pf ${g ? 'pf-gold' : 'pf-reg'}">
    <i class="pf-ink"></i>
    ${g ? '' : '<i class="pf-tone"></i>'}
    ${g ? '<div class="pf-pearl"><i class="p-base"></i><i class="p-iri"></i><i class="p-spec"></i></div>' : ''}
    <div class="pf-gloss"><i class="g-band"></i></div>
    ${g ? '<i class="pf-heroink"></i>' : ''}
    ${g ? `<div class="pf-obi"><i class="o-sheen"></i><span class="o-t">Golden pack</span><span class="o-s">Card 5 is Holo or better</span><span class="o-n">Every 10th pack</span></div>` : ''}
    ${inkPrint(kind, theme, lot)}
    ${tearBand(lot)}
    <div class="pf-foil"><i class="f-base"></i><i class="f-holo"></i><i class="f-spec"></i></div>
    <div class="pf-sticker"><div class="st-in">${stickerSVG(id, g)}<i class="st-spec"></i></div></div>
    <i class="pf-vol"></i><i class="pf-sheen"></i>
    ${crimp('t')}${crimp('b')}
  </div>`;
}
// the flap: only what lies above the tear line (ink, the tear band, the top crimp), so 16 copies stay cheap
function flapHTML(kind, theme, lot) {
  const g = kind === 'golden';
  return `<div class="pf ${g ? 'pf-gold' : 'pf-reg'} flap"><i class="pf-ink"></i>${g ? '<div class="pf-pearl still"><i class="p-base"></i><i class="p-iri"></i></div>' : ''}${tearBand(lot)}<i class="pf-vol"></i>${crimp('t')}</div>`;
}

let UID = 0;
/**
 * createPack({ w, kind: 'regular' | 'golden', theme: 'all', lot, floor }) -> api
 * api.el: the root (place it with left/top; its box is w x h, centred on its own origin by the caller)
 * api.pose(tx, ty, t): lean (-1..1) and idle float at time t (ms); api.light(lx, ly): where the light catches the foils (-1..1)
 * api.setTear(p, dir), api.flap(sec, dir), api.mouth(v), api.leak(v), api.emerge(p), api.parts
 */
export function createPack(opts = {}) {
  const W = Math.round(opts.w ?? 244), H = Math.round(W / PACK_RATIO), kind = opts.kind === 'golden' ? 'golden' : 'regular';
  const theme = INKS[opts.theme] ? opts.theme : 'all', ink = INKS[theme];
  const lot = opts.lot || LOTS[UID % LOTS.length];
  const id = `pk${++UID}`;
  const D = Math.round(W * 0.055);
  let strips = '';
  for (let i = 0; i < NS; i++) {
    strips += `<div class="pk-strip" style="left:${((i * W) / NS).toFixed(2)}px;width:${(W / NS + (i < NS - 1 ? 0.7 : 0)).toFixed(2)}px;height:${((STRIP_H / 100) * H).toFixed(2)}px;clip-path:${polyStrip(i)}"><div class="flapc" style="left:${((-i * W) / NS).toFixed(2)}px">${flapHTML(kind, theme, lot)}</div></div>`;
  }
  const el = document.createElement('div');
  el.className = `pk ${kind === 'golden' ? 'golden' : 'regular'}${opts.floor === false ? ' nofloor' : ''}`;
  el.style.cssText = `--W:${W}px;--H:${H}px;--D:${D}px;--body:${ink.body};--mid:${ink.mid};--edge:${ink.edge};--dot:${ink.dot};--deep:${ink.deep};--crimp:${ink.crimp};--type:${ink.type};--grain:url(${grainURL()});--brush:url(${brushURL()});--rimclip:${polyRim()}`;
  el.innerHTML = `
    <i class="pk-shadow"></i>${opts.refl ? '<i class="pk-refl"></i>' : ''}
    <i class="pk-leak"><i></i><i></i></i>
    <div class="pk-float"><div class="pk-obj">
      <div class="pk-back"><div class="pf ${kind === 'golden' ? 'pf-gold' : 'pf-reg'} back"><i class="pf-ink"></i>${kind === 'golden' ? '<div class="pf-pearl still"><i class="p-base"></i></div>' : ''}${backPrint(kind, theme, lot)}<i class="fin"></i><i class="pf-vol"></i>${crimp('t')}${crimp('b')}</div></div>
      <i class="pk-side l"></i><i class="pk-side r"></i>
      <div class="pk-inner"><i></i></div>
      <div class="pk-emerge"></div>
      <div class="pk-front">
        <div class="pk-face" style="clip-path:${polyWhole()}">${faceHTML(kind, theme, lot, id)}</div>
        <div class="pk-strips">${strips}</div>
        <div class="pk-rim"><div class="rw"><i></i></div></div>
        <i class="pk-front-tear"></i>
      </div>
      <i class="pk-beam"></i><i class="pk-bloom"></i>
    </div></div>`;
  const q = (s) => el.querySelector(s);
  const parts = {
    float: q('.pk-float'), obj: q('.pk-obj'), face: q('.pk-face'), strips: [...el.querySelectorAll('.pk-strip')], stripsBox: q('.pk-strips'),
    rim: q('.pk-rim'), rimW: q('.pk-rim .rw'), rimI: q('.pk-rim .rw i'), tearfront: q('.pk-front-tear'), beam: q('.pk-beam'), bloom: q('.pk-bloom'),
    leak: q('.pk-leak'), emerge: q('.pk-emerge'), shadow: q('.pk-shadow'), inner: q('.pk-inner'), refl: q('.pk-refl'),
    movers: {
      fBase: el.querySelectorAll('.pk-face .f-base'), fHolo: el.querySelectorAll('.pk-face .f-holo'), fSpec: el.querySelectorAll('.pk-face .f-spec'),
      band: el.querySelectorAll('.pk-face .g-band'), sheen: el.querySelectorAll('.pk-face .pf-sheen'), stSpec: el.querySelectorAll('.pk-face .st-spec'),
      crimp: el.querySelectorAll('.pk-face .c-sh'), pBase: el.querySelectorAll('.pk-face .p-base'), pIri: el.querySelectorAll('.pk-face .p-iri'),
      pSpec: el.querySelectorAll('.pk-face .p-spec'), obi: el.querySelectorAll('.pk-face .o-sheen'),
    },
  };
  // masks: painted after the fonts load, then set once (static)
  const masksReady = packMasks(W, kind).then((m) => {
    const fz = q('.pk-face .pf-foil'); fz.style.webkitMaskImage = fz.style.maskImage = `url(${m.foil})`;
    const gz = q('.pk-face .pf-gloss'); gz.style.webkitMaskImage = gz.style.maskImage = `url(${m.gloss})`;
    const hi = q('.pk-face .pf-heroink'); if (hi && m.ink) hi.style.backgroundImage = `url(${m.ink})`;
    const tz = q('.pk-face .pf-tone'); if (tz && m.tone) tz.style.webkitMaskImage = tz.style.maskImage = `url(${m.tone})`;
    el.classList.add('masked');
  });

  const st = { tear: 0, dir: 1, torn: false, lx: 0, ly: 0 };
  const T = (n, s) => { for (const e of n) e.style.transform = s; };
  const api = {
    el, parts, W, H, kind, theme, ready: masksReady,
    /** lean toward tx, ty (-1..1); t (ms) drives the idle float; calm 0 holds the pack upright (during the tear) */
    pose(tx = 0, ty = 0, t = 0, calm = 1, still = false) {
      const fy = still ? 0 : Math.sin(t * 0.00125) * 5, fr = still ? 0 : Math.sin(t * 0.00097) * 0.6;
      parts.float.style.transform = `translate3d(0,${fy.toFixed(2)}px,0) rotate(${fr.toFixed(2)}deg)`;
      parts.obj.style.transform = `rotateX(${(-ty * 13 * calm).toFixed(2)}deg) rotateY(${(tx * 19 * calm).toFixed(2)}deg)`;
      parts.shadow.style.transform = `translate3d(${(tx * 6).toFixed(1)}px,0,0) scale(${(1 - fy * 0.012).toFixed(3)},1)`;
      if (parts.refl) parts.refl.style.transform = `translate3d(${(tx * 8).toFixed(1)}px,${(-fy * 1.6).toFixed(1)}px,0)`;
      return api;
    },
    /** where the light sits relative to the pack (-1..1): every foil, gloss and sheen layer slides by its own rate, so they part like real foils */
    light(lx = 0, ly = 0) {
      st.lx = lx; st.ly = ly;
      // px offsets (so the layers can stay small): each layer slides by its own rate, so the foils part like real foils
      const t = (x, y, r) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)${r ? ` rotate(${r}deg)` : ''}`;
      T(parts.movers.fBase, t(-0.33 * W * lx, -0.1 * H * ly));
      T(parts.movers.fHolo, t(-0.78 * W * lx, -0.28 * H * ly, 22));
      T(parts.movers.fSpec, t(-0.78 * W * lx, -0.28 * H * ly, 22));
      T(parts.movers.band, t(-0.72 * W * lx, -0.36 * H * ly, 28));
      T(parts.movers.sheen, t(-0.54 * W * lx, -0.04 * H * ly, 6));
      T(parts.movers.stSpec, `translate3d(${(lx * -34).toFixed(1)}%,${(ly * -30).toFixed(1)}%,0)`);
      T(parts.movers.crimp, t(-0.66 * W * lx, 0));
      T(parts.movers.pBase, t(-0.27 * W * lx, -0.12 * H * ly));
      T(parts.movers.pIri, t(0.42 * W * lx, 0.2 * H * ly));
      T(parts.movers.pSpec, t(-0.72 * W * lx, -0.32 * H * ly, 25));
      T(parts.movers.obi, t(-0.84 * W * lx, 0, 10));
      // the holographic film is brightest at grazing angles: its opacity follows the lean (an opacity, not a repaint)
      const g = Math.min(1, Math.hypot(lx, ly));
      for (const e of parts.movers.fHolo) e.style.opacity = (0.75 + g * 0.25).toFixed(3);
      for (const e of parts.movers.pIri) e.style.opacity = (0.5 + g * 0.4).toFixed(3);
      for (const e of parts.movers.band) e.style.opacity = Math.max(0, g * 1.3 - 0.15).toFixed(3); // the monogram: unseen at rest
      return api;
    },
    /** p 0..1 along the tear line, dir 1 (left to right) or -1. The flap strips peel one after the other; the torn edge shows the white core of the film. */
    setTear(p = 0, dir = st.dir) {
      st.tear = clamp(p, 0, 1); st.dir = dir;
      if (st.tear > 0 && !st.torn) { st.torn = true; el.classList.add('torn'); parts.face.style.clipPath = polyBody(); }
      const f = st.tear * NS;
      for (let i = 0; i < NS; i++) {
        const k = dir > 0 ? i : NS - 1 - i, s = parts.strips[i];
        const l = clamp((f - k) / 2.4, 0, 1), e = smooth(l), far = clamp((f - k - 2.4) / 7, 0, 1);
        s.style.transform = l <= 0 ? '' : `translate3d(${(dir * -e * far * 4).toFixed(2)}px,${(-e * H * (0.016 + far * 0.022)).toFixed(2)}px,0) rotateX(${(e * 38).toFixed(1)}deg) rotate(${(dir * -(e * 2.5 + far * 6)).toFixed(2)}deg)`;
      }
      // the white core of the torn edge, revealed from the start side by two opposite translations (no width animation)
      const shown = dir > 0 ? st.tear - 1 : 1 - st.tear;
      parts.rimW.style.transform = `translate3d(${(shown * 100).toFixed(2)}%,0,0)`;
      parts.rimI.style.transform = `translate3d(${(-shown * 100).toFixed(2)}%,0,0)`;
      const x = (dir > 0 ? st.tear : 1 - st.tear) * W;
      parts.tearfront.style.transform = `translate3d(${x.toFixed(1)}px,${(((ragAt((x / W) * 100)) / 100) * H).toFixed(1)}px,0)`;
      parts.tearfront.style.opacity = st.tear > 0 && st.tear < 1 ? '1' : '0';
      return api;
    },
    /** the flap after the tear completes, t seconds after the pop: a ballistic arc with spin, gone by 0.7 s */
    flap(t = 0, dir = st.dir, v = 1) {
      const s = parts.stripsBox;
      if (t <= 0) { s.style.transform = ''; s.style.opacity = '1'; return api; }
      const vx = dir * 230 * v, vy = -600 * v, vr = dir * 320 * v, g = 2300;
      s.style.transform = `translate3d(${(vx * t).toFixed(1)}px,${(vy * t + 0.5 * g * t * t).toFixed(1)}px,24px) rotate(${(vr * t).toFixed(1)}deg) rotateX(${Math.min(64, t * 170).toFixed(1)}deg)`;
      s.style.opacity = String(clamp(1 - (t - 0.3) / 0.36, 0, 1));
      return api;
    },
    /** the light out of the open mouth, 0..1.2 (beam and bloom are opacity + scale only) */
    mouth(v = 0) {
      parts.beam.style.opacity = clamp(v, 0, 1).toFixed(3);
      parts.beam.style.transform = `translate3d(-50%,-100%,0) scale(${(0.4 + 0.6 * clamp(v, 0, 1.2)).toFixed(3)},${(0.2 + 0.9 * clamp(v, 0, 1.2)).toFixed(3)})`;
      return api;
    },
    bloom(v = 0) { parts.bloom.style.opacity = clamp(v, 0, 1).toFixed(3); parts.bloom.style.transform = `translate3d(-50%,-50%,0) scale(${(1.6 - v * 1.2).toFixed(3)})`; return api; },
    /** the tell before the tear: light leaking through the two notches and along the seam (only when the pack holds Gold or better) */
    leak(v = 0) { parts.leak.style.opacity = clamp(v, 0, 1).toFixed(3); return api; },
    setLightColor(rgb) { el.style.setProperty('--lc', rgb); return api; },
    /** five backs rising out of the mouth, p 0..1 */
    emerge(p = 0) { parts.emerge.style.transform = `translate3d(0,${(-p * H * 0.5).toFixed(1)}px,0)`; parts.emerge.style.opacity = p > 0 ? '1' : '0'; return api; },
    reset() { st.torn = false; st.tear = 0; el.classList.remove('torn'); parts.face.style.clipPath = polyWhole(); api.setTear(0); api.flap(0); api.mouth(0); api.bloom(0); api.emerge(0); return api; },
    get tear() { return st.tear; },
    get dir() { return st.dir; },
  };
  api.light(0, 0); api.pose(0, 0, 0); api.setTear(0); api.mouth(0); api.bloom(0); api.leak(0); api.emerge(0);
  api.setLightColor('255,244,230');
  return api;
}
export const TEAR_Y = TY / 100;
export const CRIMP_T = CT / 100;
