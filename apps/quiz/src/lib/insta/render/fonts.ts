// Lot INSTA-1, lane B; real faces since INSTA-FONTS-1 (owner decision 9.1 of 2026-12-09). Satori reads TTF, OTF and WOFF (not WOFF2).
// The boards name Unbounded 600/800, Inter 500 to 800, Caveat, Gaegu and Fraunces (Google Fonts). Caveat 600 and 700, Gaegu 700 and Fraunces 500 and 600 are the real OFL files
// of @fontsource 5.3.1 (latin subset), each family with its licence next to it in public/fonts/og. The same files feed the board side of the visual comparison (scripts/insta/render-compare.mts).
// Still stand-ins (not asked): Unbounded 600 and 800 -> Unbounded 700, Inter 500 and 600 -> Inter 700 (Inter 700 and 800 as themselves).
// Literal module-scope paths: Next's file tracer only follows those (same pattern as lib/og/assets.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface InstaFont { readonly name: string; readonly data: ArrayBuffer; readonly weight: 400 | 500 | 600 | 700 | 800; readonly style: 'normal' }

const UNBOUNDED_700 = join(process.cwd(), 'public', 'fonts', 'og', 'unbounded-latin-700-normal.woff');
const INTER_700 = join(process.cwd(), 'public', 'fonts', 'og', 'inter-latin-700-normal.woff');
const INTER_800 = join(process.cwd(), 'public', 'fonts', 'og', 'inter-latin-800-normal.woff');
const CAVEAT_600 = join(process.cwd(), 'public', 'fonts', 'og', 'caveat-latin-600-normal.woff');
const CAVEAT_700 = join(process.cwd(), 'public', 'fonts', 'og', 'caveat-latin-700-normal.woff');
const GAEGU_700 = join(process.cwd(), 'public', 'fonts', 'og', 'gaegu-latin-700-normal.woff');
const FRAUNCES_500 = join(process.cwd(), 'public', 'fonts', 'og', 'fraunces-latin-500-normal.woff');
const FRAUNCES_600 = join(process.cwd(), 'public', 'fonts', 'og', 'fraunces-latin-600-normal.woff');

/** Family and weight the board asks for, and the file that serves it (also read by the comparison script). */
export const FONT_PLAN: ReadonlyArray<{ family: string; weight: InstaFont['weight']; file: string; format: 'woff' | 'truetype' }> = [
  { family: 'Unbounded', weight: 600, file: UNBOUNDED_700, format: 'woff' },
  { family: 'Unbounded', weight: 700, file: UNBOUNDED_700, format: 'woff' },
  { family: 'Unbounded', weight: 800, file: UNBOUNDED_700, format: 'woff' },
  { family: 'Inter', weight: 500, file: INTER_700, format: 'woff' },
  { family: 'Inter', weight: 600, file: INTER_700, format: 'woff' },
  { family: 'Inter', weight: 700, file: INTER_700, format: 'woff' },
  { family: 'Inter', weight: 800, file: INTER_800, format: 'woff' },
  { family: 'Caveat', weight: 600, file: CAVEAT_600, format: 'woff' },
  { family: 'Caveat', weight: 700, file: CAVEAT_700, format: 'woff' },
  { family: 'Gaegu', weight: 700, file: GAEGU_700, format: 'woff' },
  { family: 'Fraunces', weight: 500, file: FRAUNCES_500, format: 'woff' },
  { family: 'Fraunces', weight: 600, file: FRAUNCES_600, format: 'woff' },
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
