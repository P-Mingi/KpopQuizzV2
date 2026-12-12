// KpopCards DESIGN-2 (lane PACK): the inks of a pack. A pack is printed in one ink, as the album versions of a K-pop release. The four themes the code
// knows (lib/cards/kc-themes.ts) have a hand-set colourway; any other pack (the group focus pack, a future theme) derives its colourway from its first
// colour, so no pack ever falls back to a wrong face. The group name is set in type on the pack, never a logo.
import { THEMES, themeBy } from '@/lib/cards/kc-themes';

import type { PackInks } from './design2-contract';

/** The whole colourway of one pack: the film (body, mid, edge), the light dots of the Lightstick Sea, the deeper side and crimp inks, the type. */
export interface Colorway { readonly body: string; readonly mid: string; readonly edge: string; readonly dot: string; readonly deep: string; readonly crimp: string; readonly type: string }

const SET: Record<string, Colorway> = {
  all: { body: '#2338C4', mid: '#1A2B9A', edge: '#0F1C70', dot: '#7891FA', deep: '#1A2A93', crimp: '#1E2C86', type: '#FFFFFF' },
  girls: { body: '#DC4656', mid: '#AE2E43', edge: '#6E1328', dot: '#F7A1AB', deep: '#A82842', crimp: '#8A1E35', type: '#FFFFFF' },
  boys: { body: '#13785F', mid: '#0D5A48', edge: '#063429', dot: '#4FB898', deep: '#0C5246', crimp: '#0A4538', type: '#FFFFFF' },
  solo: { body: '#EFE8DC', mid: '#DCD1BF', edge: '#B4A78F', dot: '#C9BBA2', deep: '#DCD2C2', crimp: '#CFC3AE', type: '#16131C' },
};

/** The line printed under the wordmark: "Series 1 . All idols". The player-facing names of the four themes. */
const NAME: Record<string, string> = { all: 'All idols', girls: 'Girl groups', boys: 'Boy groups', solo: 'Soloists' };

type Rgb = readonly [number, number, number];
function parse(hex: string): Rgb {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? '2338C4';
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const hex2 = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const toHex = (c: Rgb): string => `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}`.toUpperCase();
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BLACK: Rgb = [8, 6, 18];
const WHITE: Rgb = [255, 255, 255];
/** Relative luminance, 0 to 1. */
export function luminance(c: Rgb): number {
  const f = (v: number): number => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}

/** A colourway made from one colour: the film a little deeper than the colour, the type white, or dark on a pale film. Type contrast is kept at 4.5 or more. */
export function deriveColorway(base: string): Colorway {
  let c = parse(base);
  // a very pale colour prints as a bone-coloured film with dark type, any other colour as a film with white type
  const pale = luminance(c) > 0.25;
  // a colour that keeps white type is darkened until the contrast of white on it is 4.5 or more (luminance 0.18 or less)
  for (let i = 0; !pale && luminance(c) > 0.18 && i < 12; i++) c = mix(c, BLACK, 0.1);
  const body = c;
  const type = pale ? '#16131C' : '#FFFFFF';
  return {
    body: toHex(body),
    mid: toHex(mix(body, BLACK, pale ? 0.1 : 0.22)),
    edge: toHex(mix(body, BLACK, pale ? 0.28 : 0.58)),
    dot: toHex(pale ? mix(body, BLACK, 0.2) : mix(body, WHITE, 0.5)),
    deep: toHex(mix(body, BLACK, pale ? 0.07 : 0.3)),
    crimp: toHex(mix(body, BLACK, pale ? 0.17 : 0.42)),
    type,
  };
}

/** The colourway of a pack: a known theme id keeps its hand-set ink, anything else is derived from the first colour of the pack. */
export function colorwayOf(p: PackInks | null | undefined): Colorway {
  if (!p) return SET.all!;
  return SET[p.id] ?? deriveColorway(p.inks[0]);
}

/** The series line printed on the front: "All idols" for a theme, the group name for a group pack (type only). */
export function seriesName(p: PackInks | null | undefined): string {
  if (!p) return NAME.all!;
  return NAME[p.id] ?? (p.title.trim() || NAME.all!);
}

/** The pack inks of one of the four themes (the shelf and the lobby). Unknown id: the first theme, as themeBy does. */
export function themeInks(id: string | null | undefined): PackInks {
  const t = themeBy(id);
  return { id: t.id, title: NAME[t.id] ?? t.name, inks: t.c };
}
/** The pack inks of a group pack (the pack of the day): the group's colours, its name in type. */
export function groupInks(name: string, a: string, c: string): PackInks {
  return { id: 'group', title: name, inks: [a, '#B48CFF', c] };
}
export const THEME_PACK_INKS: readonly PackInks[] = THEMES.map((t) => themeInks(t.id));
