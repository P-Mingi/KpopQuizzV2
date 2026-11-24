// R7, no lyrics (plan 9.2): a heuristic, not a word list. Four or more consecutive short
// sentence-like lines in one message or post body, while a known song title of the space is in
// the text or nearby. A list of titles (one or two words a line) is not lyrics.

import { foldedPlain } from './normalise';

import type { FilterSpan } from './types';

export const LYRICS_MIN_LINES = 4;
const LINE_MAX_CHARS = 60;
const LINE_MIN_WORDS = 3;
const LINE_MAX_WORDS = 12;

function mentionsTitle(haystack: string, titles: readonly string[]): boolean {
  const h = ' ' + foldedPlain(haystack).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  return titles.some((t) => {
    const n = foldedPlain(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return n.length >= 3 && h.includes(' ' + n + ' ');
  });
}

/** The span of the first run of lyric-like lines, or null. */
export function findLyrics(text: string, titles: readonly string[], nearby = ''): FilterSpan | null {
  if (!titles.length) return null;
  if (!mentionsTitle(text, titles) && !(nearby && mentionsTitle(nearby, titles))) return null;
  let at = 0;
  let runStart = -1;
  let runEnd = 0;
  let run = 0;
  for (const raw of text.split(/\r?\n/)) {
    const lineStart = at;
    at += raw.length + 1;
    const line = raw.trim();
    const wc = line ? line.split(/\s+/).length : 0;
    const ok = line.length >= 3 && line.length <= LINE_MAX_CHARS && wc >= LINE_MIN_WORDS && wc <= LINE_MAX_WORDS && !/https?:\/\//.test(line);
    if (ok) {
      if (run === 0) runStart = lineStart;
      run++;
      runEnd = lineStart + raw.length;
      if (run >= LYRICS_MIN_LINES) return { start: runStart, end: runEnd, role: 'pattern' };
    } else {
      run = 0;
    }
  }
  return null;
}
