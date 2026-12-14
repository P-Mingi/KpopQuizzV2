// CARDS-DESIGN-2, lane ART: the generated textures of the card faces, as SVG data URIs. They are drawn from seeded generators, so every card of
// every page and every build gets the same pattern, and they need no canvas, no download and no client code: the server renders them too.
// Ported from the F design module (its canvas tiles became SVG tiles; the guilloche, the lattice and the window shapes are the same paths).
// Pure, no state beyond a memo of the strings.

const svgUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const f2 = (v: number): number => +v.toFixed(2);

/** The seeded generator of the F design (a plain linear congruential one), so a texture lands where F drew it. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

interface PathPoint { x: number; y: number; nx: number; ny: number; s: number }
/** Points along a rounded rectangle at a fixed step, with the inward normal and the distance along the path. */
export function sampleRoundRect(x: number, y: number, w: number, h: number, r: number, step: number): PathPoint[] {
  interface Seg { len: number; at: (t: number) => Omit<PathPoint, 's'> }
  const segs: Seg[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number): void => { segs.push({ len: Math.hypot(x1 - x0, y1 - y0), at: (t) => ({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx, ny }) }); };
  const arc = (cx: number, cy: number, a0: number): void => { segs.push({ len: (Math.PI / 2) * r, at: (t) => { const a = a0 + (t * Math.PI) / 2; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: -Math.cos(a), ny: -Math.sin(a) }; } }); };
  line(x + r, y, x + w - r, y, 0, 1); arc(x + w - r, y + r, -Math.PI / 2);
  line(x + w, y + r, x + w, y + h - r, -1, 0); arc(x + w - r, y + h - r, 0);
  line(x + w - r, y + h, x + r, y + h, 0, -1); arc(x + r, y + h - r, Math.PI / 2);
  line(x, y + h - r, x, y + r, 1, 0); arc(x + r, y + r, Math.PI);
  const total = segs.reduce((a, s) => a + s.len, 0);
  const n = Math.round(total / step);
  const out: PathPoint[] = [];
  for (let i = 0; i < n; i++) {
    let s = (i / n) * total;
    let k = 0;
    while (s > segs[k]!.len && k < segs.length - 1) { s -= segs[k]!.len; k++; }
    const p = segs[k]!.at(s / segs[k]!.len);
    out.push({ ...p, s: (i / n) * total });
  }
  return out;
}

/** The Gold guilloche: six sine strands that follow the frame band of a rounded rectangle (8.5 units on the sides and the top, 6.6 at the bottom), and its two plain rules.
 *  One ink-less drawing, used as a mask (the dark engraving and the light emboss copy only differ by their colour and a 0.18 unit offset). Relative one-decimal steps keep it small. */
function guilloche(): string {
  const W = 100, H = 154.5, inset = 4.25, rad = 3.6, A = 2.0, lambda = 5.4;
  const pts = sampleRoundRect(inset, inset, W - 2 * inset, H - inset - 3.3, rad, 0.9);
  const n1 = (v: number): string => { const t = (Math.round(v * 10) / 10).toString(); return t.startsWith('0.') ? t.slice(1) : t.startsWith('-0.') ? '-' + t.slice(2) : t; };
  let paths = '';
  for (let k = 0; k < 6; k++) {
    const ph = (k * Math.PI) / 3;
    let d = '';
    let px = 0, py = 0;
    pts.forEach((p, j) => {
      const o = A * Math.sin((2 * Math.PI * p.s) / lambda + ph);
      const x = Math.round((p.x + p.nx * o) * 10) / 10, y = Math.round((p.y + p.ny * o) * 10) / 10;
      d += j ? `l${n1(x - px)} ${n1(y - py)}` : `M${n1(x)} ${n1(y)}`;
      px = x; py = y;
    });
    paths += `<path d="${d}Z"/>`;
  }
  const rules = `<rect x=".9" y=".9" width="${W - 1.8}" height="${H - 1.8}" rx="3.9"/><rect x="7.6" y="7.6" width="${W - 15.2}" height="${H - 13.3}" rx="1.2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 154.5" preserveAspectRatio="none"><g fill="none" stroke="#000" stroke-width=".15" stroke-linejoin="round">${paths}${rules}</g></svg>`;
}

/** Gold glitter: sparse bright specks in a 96 unit tile (150 of them, the F generator's seed). */
function glitterSvg(): string {
  const r = rng(23);
  let out = '';
  for (let i = 0; i < 150; i++) {
    const x = r() * 96, y = r() * 96, s = r();
    const fill = s > 0.85 ? 'rgba(255,252,236,.95)' : s > 0.5 ? 'rgba(255,240,200,.55)' : 'rgba(90,60,10,.35)';
    const sz = s > 0.9 ? 1.6 : 1;
    out += `<rect x="${f2(x)}" y="${f2(y)}" width="${sz}" height="${sz}" fill="${fill}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">${out}</svg>`;
}

/** The paper fibre of the Standard card: fine noise (a turbulence filter, 128 px tile) and a few longer fibres from the F generator's seed. */
function grainSvg(): string {
  const r = rng(7);
  let fibres = '';
  for (let i = 0; i < 26; i++) {
    const x = r() * 128, y = r() * 128, a = r() * Math.PI, l = 4 + r() * 10;
    const dark = r() < 0.5;
    const op = 0.08 + r() * 0.1;
    fibres += `<path d="M${f2(x)} ${f2(y)}l${f2(Math.cos(a) * l)} ${f2(Math.sin(a) * l)}" stroke="${dark ? 'rgb(90,80,60)' : '#fff'}" stroke-opacity="${op.toFixed(2)}" stroke-width=".6" stroke-linecap="round"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix type="matrix" values="0 0 0 0 .24  0 0 0 0 .22  0 0 0 0 .2  0 0 0 .95 -.34"/></filter><rect width="128" height="128" filter="url(#n)"/>${fibres}</svg>`;
}

/** The back's lattice tile. */
const LATTICE = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><path d="M10 0L20 10L10 20L0 10Z" fill="none" stroke="rgba(255,255,255,.07)" stroke-width=".6"/><circle cx="10" cy="10" r="1.1" fill="rgba(255,255,255,.10)"/></svg>';

/** An even-odd frame mask: the card minus a hole shape (the frame ring a light band is clipped to). */
const ringSvg = (hole: string): string => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 154.5" preserveAspectRatio="none"><path fill="#000" fill-rule="evenodd" d="M0 0H100V154.5H0Z ${hole}"/></svg>`);
/** Stage: the chamfered window, at the mint rim's outer edge. */
const stageHole = (): string => {
  const x0 = 4.85, y0 = 4.85, x1 = 95.15, y1 = 149.65, t = 7.3, b = 4.3;
  return `M${f2(x0 + t)} ${y0}H${f2(x1 - t)}L${x1} ${f2(y0 + t)}V${f2(y1 - b)}L${f2(x1 - b)} ${y1}H${f2(x0 + b)}L${x0} ${f2(y1 - b)}V${f2(y0 + t)}Z`;
};
/** Gold: the window with its four notched corners. */
const goldHole = (): string => {
  const x0 = 8.5, y0 = 8.5, x1 = 91.5, y1 = 147.9, n = 3.4;
  return `M${f2(x0 + n)} ${y0}H${f2(x1 - n)}A${n} ${n} 0 0 0 ${x1} ${f2(y0 + n)}V${f2(y1 - n)}A${n} ${n} 0 0 0 ${f2(x1 - n)} ${y1}H${f2(x0 + n)}A${n} ${n} 0 0 0 ${x0} ${f2(y1 - n)}V${f2(y0 + n)}A${n} ${n} 0 0 0 ${f2(x0 + n)} ${y0}Z`;
};

export interface FaceTextures { grain: string; glitter: string; guil: string; lattice: string; ringU: string; ringUR: string }
let memo: FaceTextures | null = null;
export function faceTextures(): FaceTextures {
  memo ??= {
    grain: svgUrl(grainSvg()),
    glitter: svgUrl(glitterSvg()),
    guil: svgUrl(guilloche()),
    lattice: svgUrl(LATTICE),
    ringU: ringSvg(stageHole()),
    ringUR: ringSvg(goldHole()),
  };
  return memo;
}

/** The CSS custom properties that carry the textures: the content of styles/cards/cards-face-tex.css (a test keeps the file equal to this). */
export function textureCss(): string {
  const t = faceTextures();
  return `/* GENERATED by components/cards/face-textures.ts (textureCss), kept equal by face-textures.test.ts. Seeded textures of the card faces. */\n.bvc{--kb-grain:${t.grain};--kb-glitter:${t.glitter};--kb-guil:${t.guil};--kb-lattice:${t.lattice};--kb-ring-u:${t.ringU};--kb-ring-ur:${t.ringUR}}\n`;
}
