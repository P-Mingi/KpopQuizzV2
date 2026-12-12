// Lot INSTA-1, lane B: colours and art of the validated boards (prototype README of 7 December 2026). Hex values are the boards' own.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// One literal constant per file and one read per constant (HOTFIX-1): readFileSync(ART[id]) is a path the bundler cannot resolve, so it traced the whole project,
// apps/quiz/package.json ("type": "module") included, and every page that shared a function with the renderer answered 500 (ERR_REQUIRE_ESM).
const RABBIT_WHITE_STARS = join(process.cwd(), 'public', 'insta', 'art', 'rabbit-white-stars.png');
const RABBIT_PINK_TILE = join(process.cwd(), 'public', 'insta', 'art', 'rabbit-pink-tile.png');
const MASCOT_DEFAULT = join(process.cwd(), 'public', 'insta', 'art', 'mascot-default.png');
const MASCOT_CELEBRATE = join(process.cwd(), 'public', 'insta', 'art', 'mascot-celebrate.png');
const MASCOT_THINK = join(process.cwd(), 'public', 'insta', 'art', 'mascot-think.png');

const ART = {
  'rabbit-white-stars': RABBIT_WHITE_STARS,
  'rabbit-pink-tile': RABBIT_PINK_TILE,
  'mascot-default': MASCOT_DEFAULT,
  'mascot-celebrate': MASCOT_CELEBRATE,
  'mascot-think': MASCOT_THINK,
} as const;

export type ArtId = keyof typeof ART;
export const ART_IDS = Object.keys(ART) as ArtId[];
export const ART_FILES: Readonly<Record<ArtId, string>> = ART;

const READ: Readonly<Record<ArtId, () => Buffer>> = {
  'rabbit-white-stars': () => readFileSync(RABBIT_WHITE_STARS),
  'rabbit-pink-tile': () => readFileSync(RABBIT_PINK_TILE),
  'mascot-default': () => readFileSync(MASCOT_DEFAULT),
  'mascot-celebrate': () => readFileSync(MASCOT_CELEBRATE),
  'mascot-think': () => readFileSync(MASCOT_THINK),
};

const memo = new Map<ArtId, string>();

/** The site's own art as a data URI. The only pictures a template may draw besides a rights-passed photo (see rights/). */
export function artDataUri(id: ArtId): string {
  let hit = memo.get(id);
  if (!hit) {
    hit = `data:image/png;base64,${READ[id]().toString('base64')}`;
    memo.set(id, hit);
  }
  return hit;
}

export const INK = '#8A2A4C';
export const BLUSH = '#FFF4F7';
export const PINK = '#D13A6E';
export const BRAND_NAME = 'kpopVerse';

export type Colourway = 'pink' | 'violet' | 'teal';

export interface Palette {
  readonly accent: string; // field
  readonly deep: string; // dark ink and shadows
  readonly light: string; // pale text on the field
  readonly spark: string; // second sparkle, shadow of the group tag and the question chip
  readonly chipText: string; // text on the question chip
}

export const COLOURWAYS: Readonly<Record<Colourway, Palette>> = {
  pink: { accent: '#D13A6E', deep: '#8A2A4C', light: '#FFF4F7', spark: '#8A2A4C', chipText: '#FFF4F7' },
  violet: { accent: '#5B3CC4', deep: '#24145F', light: '#F1ECFF', spark: '#FF8FC0', chipText: '#24145F' },
  teal: { accent: '#0B7F75', deep: '#05403B', light: '#E6FFF9', spark: '#FFD84D', chipText: '#05403B' },
};

/** Cover colours rotate with the post: the same group gets pink, violet or teal in turn (decision 1 of the lot). */
export function colourwayForIndex(i: number): Colourway {
  const order: Colourway[] = ['pink', 'violet', 'teal'];
  return order[((i % 3) + 3) % 3]!;
}
