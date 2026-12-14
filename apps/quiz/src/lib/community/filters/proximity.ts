// Word lists and "near a name" (plan 9.2). A term row is a sequence of normalised words, matched
// on consecutive tokens with banned-match's `wordMatches` (suffixes, collapsed repeats, Hangul
// particles). Both the term lists and the entity names are bucketed by their first character, so
// a 1,200-name Lounge and a 400-term list cost a handful of comparisons per token.

import { wordMatches, words } from '@/lib/verse/banned-match';

import { hays } from './normalise';

import type { Tok } from './normalise';
import type { CompiledNames, FilterNames, FilterTermRow, FilterTermSet } from './types';
import type { BannedTerm } from '@/lib/verse/banned-match';

/** "Within 8 tokens": the distance is the difference of token positions between the nearest
 *  edges, so a name right next to the word is 1 and 7 words in between is 8. */
export const PROXIMITY_TOKENS = 8;

interface Needle {
  w: string[];
  /** A one-letter Latin name ("V") only counts when written as that capital. */
  caps: string | null;
  /** A term that only counts as written ("18+", "19금"): `raw` is the token as typed (lower case), `after` the character that must follow it. */
  lit?: { raw: string; after: string } | undefined;
  /** The first word with its repeats collapsed (set at first use, for the cheap prefix test of `candidates`). */
  c?: string | undefined;
}

interface NameEntry extends Needle {
  raw: string;
}

interface TermEntry extends Needle {
  row: FilterTermRow;
}

interface NamesImpl extends CompiledNames {
  bucket: Map<string, NameEntry[]>;
}

interface TermsImpl {
  bucket: Map<string, TermEntry[]>;
  size: number;
}

const firstChar = (w: string): string => [...w][0] ?? '';

// "18+" and "19금" are literal: the number alone ("Jungkook was 18 when Run came out") is not the term.
const LITERAL = /^(\d{1,3})(\+|금)$/u;

function needleOf(text: string): Needle | null {
  const w = words(text.normalize('NFKC'));
  if (!w.length) return null;
  const caps = w.length === 1 && /^\p{Script=Latin}$/u.test(w[0]!) && w[0]!.length === 1 ? text.trim() : null;
  if (caps !== null && caps !== caps.toUpperCase()) return null;
  const lit = LITERAL.exec(text.trim().normalize('NFKC'));
  if (lit && w.length === 1) return { w, caps, lit: lit[2] === '+' ? { raw: lit[1]!, after: '+' } : { raw: lit[1]! + '금', after: '' } };
  return { w, caps };
}

/** Compile entity names once per space (cache the result). A multi-word name also matches written
 *  as one word ("Lee Know", "leeknow"). */
export function compileNames(names: readonly string[]): CompiledNames {
  const bucket = new Map<string, NameEntry[]>();
  let size = 0;
  const add = (n: Needle, raw: string): void => {
    const k = firstChar(n.w[0]!);
    const list = bucket.get(k);
    const e: NameEntry = { ...n, raw };
    if (list) list.push(e);
    else bucket.set(k, [e]);
    size++;
  };
  for (const raw of names) {
    const n = needleOf(raw);
    if (!n) continue;
    // A punctuated name that folds to a tiny word ("I.N" -> "i n") would match ordinary words: the console adds a longer alias instead.
    if (/[^\p{L}\p{N}\s]/u.test(raw) && n.w.join('').length <= 3) continue;
    add(n, raw);
    if (n.w.length > 1) add({ w: [n.w.join('')], caps: null }, raw);
  }
  const out: NamesImpl = { kind: 'compiled-names', size, bucket };
  return out;
}

const NAMES_CACHE = new WeakMap<readonly string[], CompiledNames>();

export function namesOf(n: FilterNames): NamesImpl {
  if (!Array.isArray(n)) return n as NamesImpl;
  const arr = n as readonly string[];
  let c = NAMES_CACHE.get(arr);
  if (!c) {
    c = compileNames(arr);
    NAMES_CACHE.set(arr, c);
  }
  return c as NamesImpl;
}


function abuseRows(b: readonly BannedTerm[] | undefined, mode?: 'shadow'): FilterTermRow[] {
  if (!b?.length) return [];
  return b.map((t) => ({
    term: t.term,
    lang: 'all',
    category: 'abuse' as const,
    action: t.action === 'flag' ? ('flag' as const) : ('block' as const),
    nearName: false,
    ...(mode ? { mode } : {}),
  }));
}

const TERMS_CACHE = new WeakMap<FilterTermSet, TermsImpl>();

function termsOf(set: FilterTermSet): TermsImpl {
  let c = TERMS_CACHE.get(set);
  if (c) return c;
  const bucket = new Map<string, TermEntry[]>();
  let size = 0;
  // A row in mode `off` is never compiled; a row in `shadow` is (the engine moves its hits to `result.shadow`).
  for (const row of [...abuseRows(set.abuse), ...abuseRows(set.abuseShadow, 'shadow'), ...set.rows]) {
    if (row.mode === 'off') continue;
    const n = needleOf(row.term);
    if (!n) continue;
    const k = firstChar(n.w[0]!);
    const e: TermEntry = { ...n, row };
    const list = bucket.get(k);
    if (list) list.push(e);
    else bucket.set(k, [e]);
    size++;
  }
  c = { bucket, size };
  TERMS_CACHE.set(set, c);
  return c;
}

export interface Occurrence {
  /** Token positions in the hay, inclusive. */
  from: number;
  to: number;
  start: number;
  end: number;
}

export interface TermOccurrence extends Occurrence {
  row: FilterTermRow;
}

function matchAt(hay: readonly Tok[], i: number, e: Needle, text: string): number {
  if (e.w.length === 1 && e.caps !== null) return hay[i]!.raw === e.caps ? i : -1;
  if (e.lit) {
    const t = hay[i]!;
    if (t.raw.toLowerCase() !== e.lit.raw || (e.lit.after && text[t.end] !== e.lit.after)) return -1;
  }
  for (let j = 0; j < e.w.length; j++) {
    const t = hay[i + j];
    if (!t) return -1;
    const need = e.w[j]!;
    // Equal words are the common hit; a different first character can never match (suffixes append, collapsing keeps the first character).
    if (t.w === need) continue;
    if (t.w.charCodeAt(0) !== need.charCodeAt(0) || !wordMatches(t.w, need)) return -1;
  }
  return i + e.w.length - 1;
}

// A token is compared with the first word of every entry of its bucket (suffixes, collapsed repeats: a few microseconds a pair). The
// answer depends on the token's word and the bucket only, so it is kept per bucket: a chat repeats "the", "lol", "you" all day, and a
// 1000 character text of 250 tokens costs the distinct words, not 250 passes over the list (AM1-08).
const FIRST_MEMO = new WeakMap<object, Map<string, unknown[]>>();
const FIRST_MEMO_MAX = 20000;

const collapseRepeats = (w: string): string => w.replace(/(.)\1+/gu, '$1');

function candidates<T extends Needle>(bucket: Map<string, T[]>, w: string): T[] {
  const list = bucket.get(firstChar(w));
  if (!list) return [];
  let memo = FIRST_MEMO.get(bucket);
  if (!memo) {
    memo = new Map();
    FIRST_MEMO.set(bucket, memo);
  }
  const hit = memo.get(w);
  if (hit) return hit as T[];
  // A one-letter name and a literal ("18+") are decided on the raw token, not on its word: they always stay candidates.
  // wordMatches needs the term to be a prefix of the word, as typed or with repeats collapsed ("biiitch"): test that first, it is cheap.
  const cw = collapseRepeats(w);
  const c = list.filter((e) => {
    if ((e.w.length === 1 && e.caps !== null) || e.lit !== undefined) return true;
    const first = e.w[0]!;
    e.c ??= collapseRepeats(first);
    return (w.startsWith(first) || cw.startsWith(e.c)) && wordMatches(w, first);
  });
  if (memo.size >= FIRST_MEMO_MAX) memo.clear();
  memo.set(w, c);
  return c;
}

function scan<T extends Needle>(hay: readonly Tok[], bucket: Map<string, T[]>, text: string): Array<{ e: T } & Occurrence> {
  const out: Array<{ e: T } & Occurrence> = [];
  for (let i = 0; i < hay.length; i++) {
    const list = candidates(bucket, hay[i]!.w);
    if (!list.length) continue;
    for (const e of list) {
      const to = matchAt(hay, i, e, text);
      if (to >= 0) out.push({ e, from: i, to, start: hay[i]!.start, end: hay[to]!.end });
    }
  }
  return out;
}

/** What one hay contains: term occurrences, name occurrences, protected-title ranges. */
export interface HayScan {
  /** The tokens of this view (for the engine's own rules over tokens). */
  toks: readonly Tok[];
  terms: TermOccurrence[];
  names: Occurrence[];
  titles: Occurrence[];
}

export interface Scan {
  hays: HayScan[];
}

const TITLES_CACHE = new WeakMap<readonly string[], Map<string, NameEntry[]>>();

function titleBucket(titles: readonly string[]): Map<string, NameEntry[]> {
  const hit = TITLES_CACHE.get(titles);
  if (hit) return hit;
  const tb = new Map<string, NameEntry[]>();
  for (const raw of titles) {
    const nd = needleOf(raw);
    if (!nd) continue;
    const k = firstChar(nd.w[0]!);
    const e: NameEntry = { ...nd, caps: null, raw };
    const l = tb.get(k);
    if (l) l.push(e);
    else tb.set(k, [e]);
  }
  TITLES_CACHE.set(titles, tb);
  return tb;
}

// The author's recent messages are scanned again with every new message (a grooming or contact split over messages): the last few scans are kept.
// A scan is read-only for every caller.
const SCAN_RECENT: Array<{ text: string; terms: FilterTermSet; names: FilterNames; titles: readonly string[]; scan: Scan }> = [];
const SCAN_RECENT_MAX = 12;

export function scanText(text: string, terms: FilterTermSet, names: FilterNames, titles: readonly string[] = []): Scan {
  const hit = SCAN_RECENT.find((e) => e.text === text && e.terms === terms && e.names === names && e.titles === titles);
  if (hit) return hit.scan;
  const scan = scanTextNow(text, terms, names, titles);
  if (text.length <= 400) {
    SCAN_RECENT.push({ text, terms, names, titles, scan });
    if (SCAN_RECENT.length > SCAN_RECENT_MAX) SCAN_RECENT.shift();
  }
  return scan;
}

function scanTextNow(text: string, terms: FilterTermSet, names: FilterNames, titles: readonly string[]): Scan {
  const t = termsOf(terms);
  const n = namesOf(names);
  const tb = titleBucket(titles);
  const out: HayScan[] = [];
  for (const hay of hays(text)) {
    out.push({
      toks: hay,
      terms: scan(hay, t.bucket, text).map((o) => ({ from: o.from, to: o.to, start: o.start, end: o.end, row: o.e.row })),
      names: scan(hay, n.bucket, text).map((o) => ({ from: o.from, to: o.to, start: o.start, end: o.end })),
      titles: scan(hay, tb, text).map((o) => ({ from: o.from, to: o.to, start: o.start, end: o.end })),
    });
  }
  return { hays: out };
}

const inside = (o: Occurrence, ranges: readonly Occurrence[]): boolean => ranges.some((r) => o.from >= r.from && o.to <= r.to);

/** The occurrences of a hay that count: not inside a protected title. */
export function liveTerms(h: HayScan): TermOccurrence[] {
  return h.terms.filter((o) => !inside(o, h.titles));
}

/** The nearest name within PROXIMITY_TOKENS of an occurrence, or null. A name that overlaps the
 *  occurrence (the word is part of the name) does not count. */
export function nearestName(h: HayScan, o: Occurrence, max: number = PROXIMITY_TOKENS): Occurrence | null {
  let best: Occurrence | null = null;
  let bestD = Infinity;
  for (const n of h.names) {
    if (n.from <= o.to && o.from <= n.to) continue;
    const d = n.to < o.from ? o.from - n.to : n.from - o.to;
    if (d <= max && d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}

/** Hay-independent summary of the number of compiled rows (for the console's counts). */
export function termCount(set: FilterTermSet): number {
  return termsOf(set).size;
}

/** An unspaced script (CJK, Thai) glues a name to the words around it: the span of a name of the space written in such a script
 *  that sits within `reach` characters of [s, e) in the original text, or null. */
export function glyphNameNear(names: FilterNames, text: string, s: number, e: number, reach = 40): { start: number; end: number } | null {
  const impl = namesOf(names);
  const lo = Math.max(0, s - reach);
  const window = text.slice(lo, e + reach);
  for (const list of impl.bucket.values()) {
    for (const n of list) {
      if (!/[぀-ヿ㐀-鿿฀-๿]/.test(n.raw)) continue;
      const i = window.indexOf(n.raw);
      if (i >= 0) return { start: lo + i, end: lo + i + n.raw.length };
    }
  }
  return null;
}
