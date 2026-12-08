// Lot BRAND-OG-1 (BRAND-OG.md 2.3, the 560 x 560 rule): the advance widths of M PLUS Rounded 1c 800, the face of the long names of the share images, read from the bundled woff
// (public/fonts/og/m-plus-rounded-1c-latin-800-normal.woff: zlib tables, cmap, hmtx; no dependency) and written to src/lib/og/advances.ts, which families.ts reads to size a title
// by the real width of its glyphs. The table covers the characters ogText keeps (U+0020 to U+007E, U+00A0 to U+017F, the curly quotes and the middle dot).
//   node apps/quiz/e2e/o1/BOG/gen-og-advances.mjs           writes the file
//   node apps/quiz/e2e/o1/BOG/gen-og-advances.mjs --check   exit 1 when the file differs from a fresh read of the font
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const QUIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const FONT = join(QUIZ, 'public', 'fonts', 'og', 'm-plus-rounded-1c-latin-800-normal.woff');
const OUT = join(QUIZ, 'src', 'lib', 'og', 'advances.ts');

function openFont(file) {
const buf = readFileSync(file);
if (buf.toString('latin1', 0, 4) !== 'wOFF') throw new Error('not a WOFF 1 file');
const tables = {};
const count = buf.readUInt16BE(12);
for (let i = 0; i < count; i++) {
  const o = 44 + i * 20;
  const [offset, compLength, origLength] = [buf.readUInt32BE(o + 4), buf.readUInt32BE(o + 8), buf.readUInt32BE(o + 12)];
  const raw = buf.subarray(offset, offset + compLength);
  tables[buf.toString('latin1', o, o + 4)] = compLength < origLength ? inflateSync(raw) : raw;
}
const upm = tables.head.readUInt16BE(18);
const nMetrics = tables.hhea.readUInt16BE(34);
const advanceOf = (gid) => tables.hmtx.readUInt16BE(Math.min(gid, nMetrics - 1) * 4);

/** code point -> glyph id, from the first Unicode cmap subtable of format 4 or 12. */
function glyphOf() {
  const cmap = tables.cmap;
  const n = cmap.readUInt16BE(2);
  const maps = [];
  for (let i = 0; i < n; i++) {
    const platform = cmap.readUInt16BE(4 + i * 8), off = cmap.readUInt32BE(8 + i * 8);
    const format = cmap.readUInt16BE(off);
    if ((platform === 0 || platform === 3) && (format === 4 || format === 12)) maps.push({ off, format });
  }
  maps.sort((a, b) => b.format - a.format);
  const { off, format } = maps[0];
  return (cp) => {
    if (format === 12) {
      const groups = cmap.readUInt32BE(off + 12);
      for (let g = 0; g < groups; g++) {
        const p = off + 16 + g * 12;
        const [s, e, id] = [cmap.readUInt32BE(p), cmap.readUInt32BE(p + 4), cmap.readUInt32BE(p + 8)];
        if (cp >= s && cp <= e) return id + (cp - s);
      }
      return 0;
    }
    const segX2 = cmap.readUInt16BE(off + 6);
    const ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      if (cp > cmap.readUInt16BE(ends + s * 2) || cp < cmap.readUInt16BE(starts + s * 2)) continue;
      const ro = cmap.readUInt16BE(ranges + s * 2), delta = cmap.readInt16BE(deltas + s * 2);
      if (ro === 0) return (cp + delta) & 0xffff;
      const g = cmap.readUInt16BE(ranges + s * 2 + ro + (cp - cmap.readUInt16BE(starts + s * 2)) * 2);
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
}
const glyph = glyphOf();
return { tables, upm, advanceOf, glyph };
}
const main = openFont(FONT);
const { tables, upm, advanceOf, glyph } = main;
// The faces satori falls back to for a character the rounded face lacks: the widest advance among them is kept (scaled to the em of the rounded face), so a fallback glyph wider than M still fits.
const FALLBACKS = ['inter-latin-800-normal.woff', 'inter-latin-700-normal.woff', 'unbounded-latin-700-normal.woff'].map((f) => openFont(join(QUIZ, 'public', 'fonts', 'og', f)));
// satori draws a character that none of the bundled faces holds with its own default face; the widest of those measured on a real render (U+0174, about 1.02 em) sets a floor of 1.05 em.
const DEFAULT_FACE_FLOOR = Math.round(upm * 1.05);
const fallbackAdvance = (c) => Math.max(advanceOf(glyph(0x4d)), DEFAULT_FACE_FLOOR, ...FALLBACKS.map((f) => { const g = f.glyph(c); return g === 0 ? 0 : Math.round((f.advanceOf(g) * upm) / f.upm); }));
const codes = [];
for (let c = 0x20; c <= 0x7e; c++) codes.push(c);
for (let c = 0xa0; c <= 0x17f; c++) codes.push(c);
codes.push(0x2018, 0x2019, 0x201c, 0x201d, 0xb7);
const unique = [...new Set(codes)].sort((a, b) => a - b);
const missing = unique.filter((c) => glyph(c) === 0).length;
const fallback = advanceOf(glyph(0x4d));
const locaLong = tables.head.readInt16BE(50) === 1;
const locaAt = (g) => (locaLong ? tables.loca.readUInt32BE(g * 4) : tables.loca.readUInt16BE(g * 2) * 2);
/** The space left of the ink and right of it, in font units (0 for a glyph with no outline). */
function bearings(gid) {
  const from = locaAt(gid);
  if (locaAt(gid + 1) === from) return [0, 0];
  const xMin = tables.glyf.readInt16BE(from + 2), xMax = tables.glyf.readInt16BE(from + 6);
  return [xMin, advanceOf(gid) - xMax];
}
// A character the rounded face lacks is drawn by a fallback face: its row carries the widest advance of M and those faces, and no bearing (the whole advance counts).
const rows = unique.map((c) => (glyph(c) !== 0 ? `${c}:${advanceOf(glyph(c))}:${bearings(glyph(c)).join(':')}` : `${c}:${fallbackAdvance(c)}:0:0`));

const text = `// Generated by e2e/o1/BOG/gen-og-advances.mjs from public/fonts/og/m-plus-rounded-1c-latin-800-normal.woff: do not edit by hand (node e2e/o1/BOG/gen-og-advances.mjs --check).
// The advance width and the bearings (space left and right of the ink) of each character of M PLUS Rounded 1c 800, in font units (${upm} to the em), for the characters ogText keeps (${missing} of them have no glyph: they take the widest of M and the faces satori falls back to, with no bearing).
// lib/og/families.ts sizes a name from them, so a long name stays inside the centre 560 x 560 of the share image (BRAND-OG.md 2.3).
export const ROUNDED_UNITS_PER_EM = ${upm};
export const ROUNDED_FALLBACK_ADVANCE = ${fallback};
const ROWS = '${rows.join(',')}';
const TABLE = new Map<number, readonly number[]>(ROWS.split(',').map((r) => { const [c, ...v] = r.split(':').map(Number); return [c!, v]; }));
const NONE = [ROUNDED_FALLBACK_ADVANCE, 0, 0] as const;

/** The advance width of one character, in em. */
export function roundedAdvance(char: string): number {
  return (TABLE.get(char.codePointAt(0) ?? 0) ?? NONE)[0]! / ROUNDED_UNITS_PER_EM;
}

/** The space left and right of the ink of one character, in em: a line draws that much less than its advances at its two ends. */
export function roundedBearings(char: string): readonly [number, number] {
  const v = TABLE.get(char.codePointAt(0) ?? 0) ?? NONE;
  return [v[1]! / ROUNDED_UNITS_PER_EM, v[2]! / ROUNDED_UNITS_PER_EM];
}
`;
if (process.argv.includes('--check')) {
  let now = '';
  try { now = readFileSync(OUT, 'utf8'); } catch { /* missing */ }
  if (now !== text) { console.error('advances.ts differs from a fresh read of the font'); process.exit(1); }
  console.log('advances.ts is current');
} else {
  writeFileSync(OUT, text);
  console.log(`wrote ${OUT} (${rows.length} advances, upm ${upm})`);
}
