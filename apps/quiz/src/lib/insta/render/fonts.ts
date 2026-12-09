// Lot INSTA-1, lane B: the faces the Instagram templates draw with. Satori reads TTF, OTF and WOFF (not WOFF2).
// The boards name Unbounded 600/800, Inter 500 to 800, Caveat, Gaegu and Fraunces (Google Fonts). Only some of those files are in the repo (public/fonts, public/fonts/og),
// so each missing weight or family is served by the closest face already there (the same face feeds the board side of the visual comparison, scripts/insta/render-compare.mts):
//   Unbounded 600 and 800  -> Unbounded 700 (public/fonts/og)       Inter 500 and 600 -> Inter 700, Inter 700 and 800 as themselves
//   Caveat and Gaegu       -> DM Sans 700 (public/fonts)            Fraunces 500 and 600 -> Gelasio Bold (public/fonts)
// The real files are an open point of the lane report (OFL fonts the owner can drop in public/insta/fonts, then SUBSTITUTES below turns into the real names).
// Literal module-scope paths: Next's file tracer only follows those (same pattern as lib/og/assets.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface InstaFont { readonly name: string; readonly data: ArrayBuffer; readonly weight: 400 | 500 | 600 | 700 | 800; readonly style: 'normal' }

const UNBOUNDED_700 = join(process.cwd(), 'public', 'fonts', 'og', 'unbounded-latin-700-normal.woff');
const INTER_700 = join(process.cwd(), 'public', 'fonts', 'og', 'inter-latin-700-normal.woff');
const INTER_800 = join(process.cwd(), 'public', 'fonts', 'og', 'inter-latin-800-normal.woff');
const DM_SANS_700 = join(process.cwd(), 'public', 'fonts', 'dm-sans-700.ttf');
const GELASIO_BOLD = join(process.cwd(), 'public', 'fonts', 'Gelasio-Bold.ttf');

/** Family and weight the board asks for, and the file that serves it (also read by the comparison script). */
export const FONT_PLAN: ReadonlyArray<{ family: string; weight: InstaFont['weight']; file: string; format: 'woff' | 'truetype' }> = [
  { family: 'Unbounded', weight: 600, file: UNBOUNDED_700, format: 'woff' },
  { family: 'Unbounded', weight: 700, file: UNBOUNDED_700, format: 'woff' },
  { family: 'Unbounded', weight: 800, file: UNBOUNDED_700, format: 'woff' },
  { family: 'Inter', weight: 500, file: INTER_700, format: 'woff' },
  { family: 'Inter', weight: 600, file: INTER_700, format: 'woff' },
  { family: 'Inter', weight: 700, file: INTER_700, format: 'woff' },
  { family: 'Inter', weight: 800, file: INTER_800, format: 'woff' },
  { family: 'Caveat', weight: 600, file: DM_SANS_700, format: 'truetype' },
  { family: 'Caveat', weight: 700, file: DM_SANS_700, format: 'truetype' },
  { family: 'Gaegu', weight: 700, file: DM_SANS_700, format: 'truetype' },
  { family: 'Fraunces', weight: 500, file: GELASIO_BOLD, format: 'truetype' },
  { family: 'Fraunces', weight: 600, file: GELASIO_BOLD, format: 'truetype' },
];

let memo: readonly InstaFont[] | null = null;

export function instaFonts(): readonly InstaFont[] {
  if (memo) return memo;
  const cache = new Map<string, ArrayBuffer>();
  const read = (path: string): ArrayBuffer => {
    let hit = cache.get(path);
    if (!hit) {
      const b = readFileSync(path);
      hit = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      cache.set(path, hit);
    }
    return hit;
  };
  memo = FONT_PLAN.map((f) => ({ name: f.family, data: read(f.file), weight: f.weight, style: 'normal' as const }));
  return memo;
}
