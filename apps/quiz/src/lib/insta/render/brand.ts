// Lot INSTA-1, lane B: colours and art of the validated boards (prototype README of 7 December 2026). Hex values are the boards' own.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ART = {
  'rabbit-white-stars': join(process.cwd(), 'public', 'insta', 'art', 'rabbit-white-stars.png'),
  'rabbit-pink-tile': join(process.cwd(), 'public', 'insta', 'art', 'rabbit-pink-tile.png'),
  'mascot-default': join(process.cwd(), 'public', 'insta', 'art', 'mascot-default.png'),
  'mascot-celebrate': join(process.cwd(), 'public', 'insta', 'art', 'mascot-celebrate.png'),
  'mascot-think': join(process.cwd(), 'public', 'insta', 'art', 'mascot-think.png'),
} as const;

export type ArtId = keyof typeof ART;
export const ART_IDS = Object.keys(ART) as ArtId[];
export const ART_FILES: Readonly<Record<ArtId, string>> = ART;

const memo = new Map<ArtId, string>();

/** The site's own art as a data URI. The only pictures a template may draw besides a rights-passed photo (see rights/). */
export function artDataUri(id: ArtId): string {
  let hit = memo.get(id);
  if (!hit) {
    hit = `data:image/png;base64,${readFileSync(ART[id]).toString('base64')}`;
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
