// Lot BRAND-OG-1 (BRAND-OG.md 2.3 and 4.1): the spec of every family of the share images "Big mark". ogFamily(id, data) returns what bigMarkTree draws;
// the values are those of the owner-validated renders (Claude outputs/brand-og/mockups/new-*.html). A new site needs only its accent: accentStops(hex).
// Pure: no Next import, no read of the database. The words are the families' own; the only name of a series is the page's (the series hub, the quiz).
import { roundedAdvance, roundedBearings } from './advances';

import type { BigMarkSpec, CellGrid, Ground, TitlePart } from './big-mark';

export type FamilyId = 'hub' | 'anime' | 'anime-series' | 'anime-quiz' | 'otakudle' | 'otakudle-series' | 'kpopdle' | 'daily' | 'kpopcards' | 'gamers';

export const FAMILY_IDS: readonly FamilyId[] = ['hub', 'anime', 'anime-series', 'anime-quiz', 'otakudle', 'otakudle-series', 'kpopdle', 'daily', 'kpopcards', 'gamers'];

export interface FamilyData {
  /** The locale of the line under the name (the games only). */
  readonly locale?: 'en' | 'fr';
  /** `getDleDay(game).game_no`: the number of the day, printed as #N; null or absent prints nothing. */
  readonly gameNo?: number | null;
  /** A shared result: the right cells of each guess (the `r` of the link). Prints "<n> guesses" and the player's rows, and no number. */
  readonly counts?: readonly number[];
  /** The name the page is about: the series of a series hub or of an Otakudle series. */
  readonly name?: string;
  /** `groups.quiz_count` of the series hub, printed when above 0. */
  readonly quizCount?: number;
  /** The title of a quiz. */
  readonly title?: string;
  /** `quizzes.question_count`. */
  readonly questionCount?: number;
  /** GamersQuiz: the accent of the site, and its name. */
  readonly accent?: string;
  /** The line under the name of a game, in the game's own words (lib/dle/games.ts). */
  readonly line?: string;
}

export const HUB_INK = '#1F1B17';
export const HUB_PINK = '#D13A6E';
const CREAM = '#FAF8F5';
const ADDRESS = 'bunnyverse.org';

const GROUNDS = {
  hub: { lift: '#3A332D', base: HUB_INK, deep: '#0E0C0B' },
  anime: { lift: '#E5601F', base: '#C2410C', deep: '#7A2A08' },
  kpop: { lift: '#EE5A8C', base: HUB_PINK, deep: '#7E2246' },
  cards: { lift: '#2B2520', base: '#1A1714', deep: '#0B0A09' },
} as const satisfies Record<string, Ground>;

const ANIME_TAIL = '#FFD3B0';
const KPOP_TAIL = '#FFD1E0';

/** Stops the owner validated by eye (the mockups): an accent that has them is drawn exactly so. */
const KNOWN_STOPS: Readonly<Record<string, { lift: string; deep: string; tail: string }>> = {
  '#C2410C': { lift: '#E5601F', deep: '#7A2A08', tail: ANIME_TAIL },
  '#D13A6E': { lift: '#EE5A8C', deep: '#7E2246', tail: KPOP_TAIL },
  '#4F46E5': { lift: '#6D63F0', deep: '#2A2380', tail: '#C7C2FF' },
  '#0F766E': { lift: '#14A39A', deep: '#063F3B', tail: '#A7F3E8' },
  '#3F7D17': { lift: '#5FA82A', deep: '#1F420A', tail: '#D9F99D' },
};

function rgbOf(hex: string): [number, number, number] {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) throw new Error(`accentStops: ${hex} is not a #RRGGBB colour`);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hslOf([r, g, b]: [number, number, number]): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  const l = (mx + mn) / 2;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function hexOf(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): string => {
    const k = (n + h / 30) % 12;
    return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * The three stops of the ground and the ink of the tail of a name, from an accent (#RRGGBB): lift is the accent at HSL lightness + 11, deep at - 17,
 * the tail at 85 (BRAND-OG.md 2.3). The accents of the validated mockups keep their hand-set stops; GAMERS-1 draws the violet #6D28D9 by the rule.
 */
export function accentStops(accent: string): { readonly ground: Ground; readonly tail: string } {
  const key = accent.toUpperCase();
  const known = KNOWN_STOPS[key];
  if (known) return { ground: { lift: known.lift, base: key, deep: known.deep }, tail: known.tail };
  const [h, s, l] = hslOf(rgbOf(key));
  return {
    ground: { lift: hexOf(h, s, clamp01(l + 0.11)), base: key, deep: hexOf(h, s, clamp01(l - 0.17)) },
    tail: hexOf(h, s, 0.85),
  };
}

/** Text a viewer reads off a page's own data: only what the faces draw (Latin), no emoji, none of the three dashes, spaces collapsed, cut at a word. */
export function ogText(raw: string, max: number): string {
  const kept = raw
    .normalize('NFC')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^ -~\u00A0-\u017F\u2018\u2019\u201C\u201D\u00B7]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (kept.length <= max) return kept;
  const cut = kept.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return (at > max / 2 ? cut.slice(0, at) : cut).trim();
}

/** Two balanced lines at the space nearest the middle (one line when there is no space). */
function halves(text: string): [string, string] | [string] {
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}

const WHITE = '#FFFFFF';
const white92 = 'rgba(255,255,255,.92)';
const white86 = 'rgba(255,255,255,.86)';
const cream86 = 'rgba(250,248,245,.86)';
const cream80 = 'rgba(250,248,245,.8)';
const WINGS_WHITE = { text: ADDRESS, ink: white86 };
const WINGS_CREAM = { text: ADDRESS, ink: cream80 };
const chip = (text: string): NonNullable<BigMarkSpec['chip']> => ({ text, ink: white86, border: 'rgba(255,255,255,.4)' });

const GRID_LEFT: CellGrid = [[0, 0, 1, 0], [0, 1, 2, 0], [1, 2, 2, 1], [2, 2, 2, 2]];
const GRID_RIGHT: CellGrid = [[0, 1, 0, 0], [1, 0, 2, 1], [2, 2, 1, 2], [2, 2, 2, 2]];

/** The player's real rows of a shared result: the last four guesses, a row each, eight cells across the two wings, as many bright as its right cells weigh against the best guess. */
export function playerRows(counts: readonly number[]): { left: CellGrid; right: CellGrid } {
  const max = Math.max(1, ...counts);
  const last = counts.slice(-4);
  const rows = [...Array<number | null>(4 - last.length).fill(null), ...last];
  const lit = (k: number | null): number => (k === null ? 0 : Math.max(k > 0 ? 1 : 0, Math.round((k / max) * 8)));
  const side = (offset: number): CellGrid => rows.map((k) => [0, 1, 2, 3].map((c) => (offset + c < lit(k) ? 2 : 0) as 0 | 2));
  return { left: side(0), right: side(4) };
}

const guessesWord = (n: number, locale: 'en' | 'fr'): string => (locale === 'fr' ? `${n} ${n === 1 ? 'essai' : 'essais'}` : `${n} ${n === 1 ? 'guess' : 'guesses'}`);

const parts = (...p: [string, string][]): TitlePart[] => p.map(([text, ink]) => ({ text, ink }));

function dle(brandHead: string, brandTail: string, ground: Ground, tail: string, kind: 'otakudle' | 'kpopdle' | 'otakudle-series', d: FamilyData): BigMarkSpec {
  const locale = d.locale ?? 'en';
  const shared = d.counts && d.counts.length > 0 ? d.counts : null;
  const motif: BigMarkSpec['motif'] = shared ? { kind: 'cells', ...playerRows(shared) } : { kind: 'cells', left: GRID_LEFT, right: GRID_RIGHT };
  const fallback = kind === 'otakudle-series' ? '' : kind === 'kpopdle' ? 'Idol of the day' : 'Character of the day';
  const line = d.line ?? fallback;
  const pill = kind === 'otakudle-series' && !shared && d.name ? ogText(d.name, 28) : null;
  return {
    id: kind,
    ground,
    motif,
    mark: { kind: 'rabbit', width: 169, height: 196 },
    title: { face: 'Unbounded', size: 88, spacing: -3, lineHeight: 1, gap: 24, lines: [parts([brandHead, WHITE], [brandTail, tail])] },
    sub: shared
      ? { kind: 'line', text: guessesWord(shared.length, locale), size: 40, ink: white92, gap: 22 }
      : pill
        ? { kind: 'pill', text: pill, size: 40, ink: GROUNDS.anime.deep, background: WHITE, gap: 26 }
        : { kind: 'line', text: line, size: 40, ink: white92, gap: 22 },
    address: WINGS_WHITE,
    chip: !shared && d.gameNo != null && d.gameNo > 0 ? chip(`#${d.gameNo}`) : null,
    shift: 0,
  };
}

/** The centre square of the 120 px crop of Google is 560 px wide: a title stays inside it (BRAND-OG.md 2.3, the 560 x 560 rule, over the size table when they conflict). */
const CENTRE = 560;
/** The width of a character of M PLUS Rounded 1c 800 at -2 to -3 letter spacing, in em, as measured on the validated renders. */
const EM_ROUNDED = 0.5;
const fitSize = (max: number, longest: number, floor: number, em: number = EM_ROUNDED): number => Math.max(floor, Math.min(max, Math.floor(CENTRE / (em * Math.max(1, longest)))));
/** A series name is wider per character (capitals, 0.52 em on 'Demon Slayer' at 100 px). */
const EM_SERIES = 0.52;
/** The widest a title line may draw, ink included: the centre square (560) less 10 px: the centred line sits about 3 px right of the middle (its last letter spacing is negative) and a run of wide capitals draws 5 px over its advances. */
const LINE_MAX = 550;
/** Below this size a two-line title becomes three lines; the last resort floor of the size is 14 (a 64 character title of the widest fallback glyphs needs about 17 px in three lines, and the square matters more than the size). */
const READABLE = 44;
const HARD_FLOOR = 14;

/** The width of the ink of a line in em at size 1, without the letter spacing: the real advance of each glyph (lib/og/advances.ts) less the space left of the first and right of the last. */
function lineEm(line: string): number {
  const chars = [...line];
  if (chars.length === 0) return 0;
  return chars.reduce((sum, ch) => sum + roundedAdvance(ch), 0) - roundedBearings(chars[0]!)[0] - roundedBearings(chars[chars.length - 1]!)[1];
}

/** The largest whole size at which every line is at most LINE_MAX wide, letter spacing included (satori adds it after every character). */
function realSize(lines: readonly string[], spacing: number): number {
  let size = Infinity;
  for (const l of lines) size = Math.min(size, Math.floor((LINE_MAX - spacing * ([...l].length - 1)) / Math.max(0.01, lineEm(l))));
  return size;
}

/** The words of a title; a word too wide for a line at 36 px is cut into pieces that fit (a 64 character word with no space still stays in the square). */
function wordsOf(text: string, spacing: number): string[] {
  const out: string[] = [];
  for (const w of text.split(' ')) {
    let piece = '';
    for (const ch of w) {
      if (piece !== '' && realSize([piece + ch], spacing) < 36) { out.push(piece); piece = ''; }
      piece += ch;
    }
    out.push(piece);
  }
  return out;
}

/** The split of the words in `k` lines (in order) whose widest line is the narrowest, measured at a reference size of 50 px. */
function balanced(words: readonly string[], k: number, spacing: number): string[] {
  const n = words.length;
  const width = (i: number, j: number): number => { const l = words.slice(i, j).join(' '); return lineEm(l) * 50 + spacing * ([...l].length - 1); };
  const memo = new Map<string, { cost: number; cuts: number[] }>();
  const solve = (i: number, parts: number): { cost: number; cuts: number[] } => {
    const key = `${i}:${parts}`;
    const hit = memo.get(key);
    if (hit) return hit;
    let best = { cost: Infinity, cuts: [] as number[] };
    if (parts === 1) best = { cost: width(i, n), cuts: [n] };
    else for (let j = i + 1; j <= n - parts + 1; j++) {
      const rest = solve(j, parts - 1);
      const cost = Math.max(width(i, j), rest.cost);
      if (cost < best.cost) best = { cost, cuts: [j, ...rest.cuts] };
    }
    memo.set(key, best);
    return best;
  };
  const { cuts } = solve(0, Math.min(k, n));
  const lines: string[] = [];
  let from = 0;
  for (const c of cuts) { lines.push(words.slice(from, c).join(' ')); from = c; }
  return lines;
}

/**
 * The lines and the size of a free title on the orange ground. `start` is how many lines the family draws first (1, or 2 cut at the space nearest the middle); `max` is its
 * validated size and `em` its character width, which still cap the size so the validated texts keep their exact size and lines. The real glyph widths then lower the size,
 * and a size under READABLE gives the title a line more (three balanced lines at most), so no line leaves the centre square whatever the text.
 */
function fitTitle(text: string, start: 1 | 2, max: number, em: number, spacing: number): { lines: string[]; size: number } {
  const sizeOf = (ls: readonly string[]): number => Math.min(max, fitSize(max, Math.max(...ls.map((l) => l.length)), 0, em), realSize(ls, spacing));
  const first = start === 1 ? [text] : halves(text);
  const firstSize = sizeOf(first);
  if (firstSize >= READABLE) return { lines: first, size: firstSize };
  const words = wordsOf(text, spacing);
  let best = { lines: first, size: firstSize };
  for (const k of [2, 3]) {
    const lines = balanced(words, k, spacing);
    const size = sizeOf(lines);
    if (size > best.size) best = { lines, size };
    if (best.size >= READABLE) break;
  }
  return { lines: best.lines, size: Math.max(HARD_FLOOR, best.size) };
}

/** The ink of each line: white, then the tail ink for the rest. */
const titleLines = (lines: readonly string[]): TitlePart[][] => lines.map((l, i) => parts([l, i === 0 ? WHITE : ANIME_TAIL]));

/** The title of a series hub or a quiz on the orange ground: one line when it is short, two balanced lines (white, then the tail ink) otherwise, three when two would be small; every line fits the centre square. */
function orangeTitle(text: string, big: number, lh: number, spacing: number, gap: number, oneLine: number): BigMarkSpec['title'] {
  const t = ogText(text, 64);
  const { lines, size } = fitTitle(t, t.length <= oneLine ? 1 : 2, big, EM_ROUNDED, spacing);
  return { face: 'M PLUS Rounded 1c', size, spacing, lineHeight: lh, gap, lines: titleLines(lines) };
}

export function ogFamily(id: FamilyId, data: FamilyData = {}): BigMarkSpec {
  switch (id) {
    case 'hub':
      return {
        id, ground: GROUNDS.hub, motif: { kind: 'rings' }, mark: { kind: 'tile' },
        title: { face: 'DM Sans', size: 96, spacing: -3.5, lineHeight: 1, gap: 34, lines: [parts(['Bunny', CREAM], ['verse', HUB_PINK])] },
        sub: { kind: 'line', text: 'One account for the fan quiz sites', size: 38, ink: 'rgba(250,248,245,.78)', gap: 22 },
        address: WINGS_CREAM, chip: null, shift: 4,
      };
    case 'anime':
      return {
        id, ground: GROUNDS.anime, motif: { kind: 'dots' }, mark: { kind: 'rabbit', width: 176, height: 204 },
        title: { face: 'M PLUS Rounded 1c', size: 102, spacing: -3, lineHeight: 1, gap: 20, lines: [parts(['Otaku', WHITE], ['Quiz', ANIME_TAIL])] },
        sub: { kind: 'line', text: 'Quizzes by the OtakuQuiz Team', size: 38, ink: white92, gap: 22 },
        address: WINGS_WHITE, chip: null, shift: 0,
      };
    case 'anime-series': {
      const name = ogText(data.name ?? '', 40) || 'OtakuQuiz';
      // one line while it stays at 64 px or more inside the centre square, else two balanced lines (white, then the tail ink) as the quiz family does, three when two would be small
      const oneLine = fitSize(100, name.length, 0, EM_SERIES) >= 64;
      const { lines, size } = fitTitle(name, oneLine ? 1 : 2, 100, EM_SERIES, -3);
      return {
        id, ground: GROUNDS.anime, motif: { kind: 'dots' }, mark: { kind: 'rabbit', width: 147, height: 170 },
        title: { face: 'M PLUS Rounded 1c', size, spacing: -3, lineHeight: lines.length === 1 ? 1 : 1.06, gap: 22, lines: titleLines(lines) },
        sub: { kind: 'line', text: 'Quizzes on OtakuQuiz', size: 38, ink: white92, gap: 22 },
        address: WINGS_WHITE, chip: data.quizCount != null && data.quizCount > 0 ? chip(`${data.quizCount} ${data.quizCount === 1 ? 'quiz' : 'quizzes'}`) : null, shift: 0,
      };
    }
    case 'anime-quiz': {
      const t = ogText(data.title ?? '', 64) || 'Anime quiz';
      const n = data.questionCount ?? 0;
      return {
        id, ground: GROUNDS.anime, motif: { kind: 'dots' }, mark: { kind: 'rabbit', width: 130, height: 150 },
        title: orangeTitle(t, t.length > 28 ? 60 : 78, 1.06, -2, 22, 14),
        sub: { kind: 'line', text: n > 0 ? `${n} ${n === 1 ? 'question' : 'questions'} \u00B7 OtakuQuiz` : 'OtakuQuiz', size: 36, ink: white92, gap: 22 },
        address: WINGS_WHITE, chip: null, shift: 0,
      };
    }
    case 'otakudle':
      return dle('Otaku', 'dle', GROUNDS.anime, ANIME_TAIL, 'otakudle', data);
    case 'otakudle-series':
      return dle('Otaku', 'dle', GROUNDS.anime, ANIME_TAIL, 'otakudle-series', data);
    case 'kpopdle':
      return dle('Kpop', 'dle', GROUNDS.kpop, KPOP_TAIL, 'kpopdle', data);
    case 'daily':
      return {
        id, ground: GROUNDS.hub, motif: { kind: 'glows', left: '209,58,110', right: '194,65,12' }, mark: { kind: 'rabbit', width: 145, height: 168 },
        title: { face: 'Unbounded', size: 92, spacing: -3, lineHeight: 1, gap: 22, lines: [parts(['Daily', CREAM]), parts(['games', CREAM])] },
        sub: { kind: 'line', text: 'Kpopdle \u00B7 Otakudle', size: 38, ink: cream86, gap: 22 },
        address: WINGS_CREAM, chip: null, shift: 0,
      };
    case 'kpopcards':
      return {
        id, ground: GROUNDS.cards, motif: { kind: 'cards' }, mark: { kind: 'rabbit', width: 164, height: 190 },
        title: { face: 'DM Sans', size: 100, spacing: -3.5, lineHeight: 1, gap: 22, lines: [parts(['Kpop', CREAM], ['Cards', '#FF76B6'])] },
        sub: { kind: 'line', text: 'Free K-pop photocards', size: 38, ink: cream80, gap: 22 },
        address: WINGS_CREAM, chip: null, shift: 0,
      };
    case 'gamers': {
      const { ground, tail } = accentStops(data.accent ?? '#4F46E5');
      return {
        id, ground, motif: { kind: 'dots' }, mark: { kind: 'rabbit', width: 173, height: 200 },
        title: { face: 'DM Sans', size: 96, spacing: -3.5, lineHeight: 1, gap: 22, lines: [parts(['Gamers', WHITE], ['Quiz', tail])] },
        sub: { kind: 'line', text: 'Video game quizzes made by fans', size: 36, ink: white92, gap: 22 },
        address: WINGS_WHITE, chip: null, shift: 0,
      };
    }
  }
}

/** The family and data of a daily game of lib/dle/games.ts (a structural type: no import of the game table). */
export interface DleGameLike { readonly id: string; readonly brand: string; readonly guess: Readonly<Record<'en' | 'fr', string>>; readonly series?: { readonly name: string } }

export function dleFamily(game: DleGameLike, locale: 'en' | 'fr', gameNo: number | null, counts: readonly number[]): BigMarkSpec {
  const data: FamilyData = { locale, gameNo, counts, line: game.guess[locale] };
  if (game.brand === 'Kpopdle') return ogFamily('kpopdle', data);
  if (game.series) return ogFamily('otakudle-series', { ...data, name: game.series.name });
  return ogFamily('otakudle', data);
}
