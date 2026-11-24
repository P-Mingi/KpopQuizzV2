// The normaliser of the community filter (plan 9.2). Two views of one text:
//   fold()     a lower-case, accent-free, zero-width-free copy with an offset map back to the
//              original, for the regex checks (contact, links, spam);
//   hays()     the word tokens, normalised by lib/verse/banned-match (leetspeak, masking stars,
//              repeated letters, spaced-out letters), each with its offsets in the original,
//              for the list and proximity checks.
// The word rules themselves (`words`, `joinedWords`, `wordMatches`) are banned-match's: reused,
// not copied.

import { joinedWords, words } from '@/lib/verse/banned-match';

// Invisible characters used to cut a word in two: soft hyphen, joiners, bidi marks, word
// joiners, variation selectors, BOM, the Hangul fillers.
const INVISIBLE_ONE = /^[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]$/u;
const INVISIBLE_ALL = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/gu;
const TOKEN = /[\p{L}\p{M}\p{N}@$!|*\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]+/gu;

export interface Folded {
  text: string;
  /** For each char of `text`, the offsets of the original code point it came from. */
  start: number[];
  end: number[];
}

/** NFKC (fullwidth to plain), lower case, accents and combining marks removed (zalgo), invisible
 *  characters dropped. Hangul syllables stay whole. */
export function fold(original: string): Folded {
  let text = '';
  const start: number[] = [];
  const end: number[] = [];
  let at = 0;
  for (const cp of original) {
    const s = at;
    at += cp.length;
    if (INVISIBLE_ONE.test(cp)) continue;
    const f = cp.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
    for (let k = 0; k < f.length; k++) {
      text += f[k];
      start.push(s);
      end.push(at);
    }
  }
  return { text, start, end };
}

/** Offsets in the original of the folded range [s, e). */
export function spanOf(f: Folded, s: number, e: number): { start: number; end: number } {
  return { start: f.start[s] ?? 0, end: f.end[Math.max(s, e - 1)] ?? f.end[f.end.length - 1] ?? 0 };
}

/** The text as the filters compare it: folded, whitespace collapsed. */
export function foldedPlain(original: string): string {
  return fold(original).text.replace(/\s+/g, ' ').trim();
}

/** A key for "the same normalised text in the last 60 s" (plan 6.3). */
export function duplicateKey(original: string): string {
  return fold(original).text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export interface Tok {
  /** The normalised word (banned-match rules). */
  w: string;
  /** The word as written (zero-width characters removed). */
  raw: string;
  start: number;
  end: number;
}

/** Word tokens with their offsets in the original text. */
export function tokenise(original: string): Tok[] {
  const out: Tok[] = [];
  for (const m of original.matchAll(TOKEN)) {
    const raw = m[0].replace(INVISIBLE_ALL, '').normalize('NFKC');
    const ws = words(raw);
    const start = m.index ?? 0;
    const end = start + m[0].length;
    for (const w of ws) out.push({ w, raw, start, end });
  }
  return out;
}

/** The base words, and the same words with spaced-out letters joined ("f u c k") when that
 *  changes anything. Every hay is an array of tokens with offsets. */
export function hays(original: string): Tok[][] {
  const base = tokenise(original);
  if (!base.length) return [];
  const norms = base.map((t) => t.w);
  const joined = joinedWords(norms);
  if (joined.length === base.length) return [base];
  const out: Tok[] = [];
  let i = 0;
  for (const w of joined) {
    if (i >= base.length) break;
    if (norms[i] === w) {
      out.push(base[i]!);
      i += 1;
      continue;
    }
    const from = i;
    let acc = '';
    while (i < base.length && acc !== w) acc += norms[i++];
    out.push({ w, raw: w, start: base[from]!.start, end: base[i - 1]!.end });
  }
  return [base, out];
}
