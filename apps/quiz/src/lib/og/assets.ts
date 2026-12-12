// Lot BRAND-OG-1 (BRAND-OG.md 4.1): what the Big mark reads from public/: the four faces and the rabbit.
// Gap 1 of the final review: Next's file tracer (nft) only follows readFileSync(join(process.cwd(), 'public', <literal segments>)) written at module scope, the
// pattern of app/api/og/passport/[username]/route.tsx. A path built from a parameter is invisible to it and the deployed lambda would lack the file (500).
// So the routes' paths below are literal constants; ogFontsAt / rabbitDataUriAt (a root parameter) are for scripts and tests, and routes never call them.
// Memoised in module scope (a warm lambda reads each file once).
// WOFF, not WOFF2: satori reads TTF, OTF and WOFF only. DM Sans 800 is public/fonts/dm-sans-800.ttf already.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface OgFontFile { readonly name: string; readonly data: ArrayBuffer; readonly weight: 700 | 800; readonly style: 'normal' }

interface Face { readonly name: string; readonly weight: 700 | 800; readonly file: readonly string[] }

// Literal module-scope paths, one per file: what the tracer lists in route.js.nft.json.
const DM_SANS_800 = join(process.cwd(), 'public', 'fonts', 'dm-sans-800.ttf');
const INTER_700 = join(process.cwd(), 'public', 'fonts', 'og', 'inter-latin-700-normal.woff');
const INTER_800 = join(process.cwd(), 'public', 'fonts', 'og', 'inter-latin-800-normal.woff');
const M_PLUS_800 = join(process.cwd(), 'public', 'fonts', 'og', 'm-plus-rounded-1c-latin-800-normal.woff');
const UNBOUNDED_700 = join(process.cwd(), 'public', 'fonts', 'og', 'unbounded-latin-700-normal.woff');
const RABBIT_WHITE = join(process.cwd(), 'public', 'brand', 'og', 'rabbit-white.png');

const FACES: readonly Face[] = [
  { name: 'DM Sans', weight: 800, file: ['fonts', 'dm-sans-800.ttf'] },
  { name: 'Inter', weight: 700, file: ['fonts', 'og', 'inter-latin-700-normal.woff'] },
  { name: 'Inter', weight: 800, file: ['fonts', 'og', 'inter-latin-800-normal.woff'] },
  { name: 'M PLUS Rounded 1c', weight: 800, file: ['fonts', 'og', 'm-plus-rounded-1c-latin-800-normal.woff'] },
  { name: 'Unbounded', weight: 700, file: ['fonts', 'og', 'unbounded-latin-700-normal.woff'] },
];
const FACE_PATHS: readonly string[] = [DM_SANS_800, INTER_700, INTER_800, M_PLUS_800, UNBOUNDED_700];

const toFont = (face: Face, path: string): OgFontFile => {
  const b = readFileSync(path);
  return { name: face.name, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, weight: face.weight, style: 'normal' as const };
};

let routeFonts: readonly OgFontFile[] | null = null;
let routeRabbit: string | null = null;
const atFonts = new Map<string, readonly OgFontFile[]>();
const atRabbit = new Map<string, string>();

/** The route's faces, read from the literal paths above. A `root` (tests) goes to ogFontsAt. */
export function ogFonts(root?: string): readonly OgFontFile[] {
  if (root !== undefined) return ogFontsAt(root);
  routeFonts ??= FACES.map((f, i) => toFont(f, FACE_PATHS[i]!));
  return routeFonts;
}

/** The white rabbit (public/brand/og/rabbit-white.png, made by scripts/gen-og-rabbit.mjs) as a data URI: the one picture of every share image. */
export function rabbitDataUri(root?: string): string {
  if (root !== undefined) return rabbitDataUriAt(root);
  routeRabbit ??= `data:image/png;base64,${readFileSync(RABBIT_WHITE).toString('base64')}`;
  return routeRabbit;
}

/** Same faces under an explicit app root (e2e/o1/H1/H2a/brand-marks.mjs, tests). Never called by a route: the tracer cannot follow `root`. */
export function ogFontsAt(root: string): readonly OgFontFile[] {
  const hit = atFonts.get(root);
  if (hit) return hit;
  const fonts = FACES.map((f) => toFont(f, join(root, 'public', ...f.file)));
  atFonts.set(root, fonts);
  return fonts;
}

export function rabbitDataUriAt(root: string): string {
  const hit = atRabbit.get(root);
  if (hit) return hit;
  const uri = `data:image/png;base64,${readFileSync(join(root, 'public', 'brand', 'og', 'rabbit-white.png')).toString('base64')}`;
  atRabbit.set(root, uri);
  return uri;
}
