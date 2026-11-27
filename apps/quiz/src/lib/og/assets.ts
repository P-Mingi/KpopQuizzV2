// Lot BRAND-OG-1 (BRAND-OG.md 4.1): what the Big mark reads from public/: the four faces and the rabbit. readFileSync of join(root, 'public', ...), the pattern of
// app/api/og/passport/[username]/route.tsx, memoised in module scope (a warm lambda reads each file once). `root` is process.cwd() (the app, where a route runs);
// a script run from elsewhere (e2e/o1/H1/H2a/brand-marks.mjs) passes its own.
// WOFF, not WOFF2: satori reads TTF, OTF and WOFF only. DM Sans 800 is public/fonts/dm-sans-800.ttf already.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface OgFontFile { readonly name: string; readonly data: ArrayBuffer; readonly weight: 700 | 800; readonly style: 'normal' }

const FACES: readonly { name: string; weight: 700 | 800; file: readonly string[] }[] = [
  { name: 'DM Sans', weight: 800, file: ['fonts', 'dm-sans-800.ttf'] },
  { name: 'Inter', weight: 700, file: ['fonts', 'og', 'inter-latin-700-normal.woff'] },
  { name: 'Inter', weight: 800, file: ['fonts', 'og', 'inter-latin-800-normal.woff'] },
  { name: 'M PLUS Rounded 1c', weight: 800, file: ['fonts', 'og', 'm-plus-rounded-1c-latin-800-normal.woff'] },
  { name: 'Unbounded', weight: 700, file: ['fonts', 'og', 'unbounded-latin-700-normal.woff'] },
];

const fontCache = new Map<string, readonly OgFontFile[]>();
const rabbitCache = new Map<string, string>();

export function ogFonts(root: string = process.cwd()): readonly OgFontFile[] {
  const hit = fontCache.get(root);
  if (hit) return hit;
  const fonts = FACES.map((f) => {
    const b = readFileSync(join(root, 'public', ...f.file));
    return { name: f.name, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, weight: f.weight, style: 'normal' as const };
  });
  fontCache.set(root, fonts);
  return fonts;
}

/** The white rabbit (public/brand/og/rabbit-white.png, made by scripts/gen-og-rabbit.mjs) as a data URI: the one picture of every share image. */
export function rabbitDataUri(root: string = process.cwd()): string {
  const hit = rabbitCache.get(root);
  if (hit) return hit;
  const uri = `data:image/png;base64,${readFileSync(join(root, 'public', 'brand', 'og', 'rabbit-white.png')).toString('base64')}`;
  rabbitCache.set(root, uri);
  return uri;
}
