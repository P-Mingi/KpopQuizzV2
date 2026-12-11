// The six edition gems as SVG path strings in a 24 x 24 box, drawn from geometry (circle, diamond, 4-point star, 5-point star,
// crown, double sparkle). The same strings feed inline SVG (the HUD, the rarity line) and Path2D (the foil masks of the pack).
const f = (n) => +n.toFixed(2);
function star(cx, cy, n, ro, ri, rot = -Math.PI / 2) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n;
    d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`;
  }
  return d + 'Z';
}
// a 4-point sparkle with curved (concave) sides
function sparkle(cx, cy, r, k = 0.18) {
  const q = r * k;
  return `M${f(cx)} ${f(cy - r)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + r)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)}Q${f(cx - q)} ${f(cy + q)} ${f(cx - r)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)}Z`;
}
export const GEM_PATH = {
  C: 'M12 5.2a6.8 6.8 0 1 1 0 13.6a6.8 6.8 0 1 1 0-13.6Z',
  U: 'M12 3.2L19.6 12L12 20.8L4.4 12Z',
  R: star(12, 12, 4, 9.6, 2.9, -Math.PI / 2),
  SR: star(12, 12.6, 5, 9.6, 4.1),
  UR: 'M3.6 17.6L2.6 7.4L8.1 11.6L12 4.4L15.9 11.6L21.4 7.4L20.4 17.6ZM3.8 19.2H20.2V21.2H3.8Z',
  L: sparkle(9.6, 9.8, 7.8) + sparkle(18.2, 17.6, 4.2),
};
export const RARITIES = ['C', 'U', 'R', 'SR', 'UR', 'L'];
export const EDITION = { C: 'Standard', U: 'Stage', R: 'Holo', SR: 'Era', UR: 'Gold', L: 'Full Art' };
/** 1 in N cards, from the published odds (rules.ts ODDS): 60, 24, 10, 4.5, 1.2, 0.3 %. */
export const ONE_IN = { C: 2, U: 4, R: 10, SR: 22, UR: 83, L: 333 };
export const ODDS = { C: 60, U: 24, R: 10, SR: 4.5, UR: 1.2, L: 0.3 };
export const SHARDS = { C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 };
/** Edition colours of today's card system (kit RARITY_COLOR), used for tells, lines and the room tone. */
export const ED_COLOR = { C: '#C9CEDB', U: '#4BE3A3', R: '#7CC2FF', SR: '#BE92FF', UR: '#FFC94D', L: '#FF8EC6' };
export const ED_RGB = { C: '201,206,219', U: '75,227,163', R: '124,194,255', SR: '190,146,255', UR: '255,201,77', L: '255,142,198' };
export const rIdx = (r) => RARITIES.indexOf(r);
export const gemSVG = (r, cls = 'gem') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${GEM_PATH[r]}"/></svg>`;
