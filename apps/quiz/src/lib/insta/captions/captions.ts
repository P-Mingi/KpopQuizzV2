// Lot INSTA-1, lane B: caption templates (I2 / I3). Plain English, at most 5 hashtags, no @, no em dash, en dash, ellipsis or emoji.
// Every number reaches a caption as an argument built by a helper (Printed: a string, or null when the helper has no value); a line that would carry a missing number
// is dropped, never filled. lintCaption() proves it: any digit left once the allowed printed strings are removed refuses the caption.
import { FORBIDDEN_TEXT } from '../render/guards';
import type { Printed } from '../render/types';

export class CaptionRefused extends Error {
  readonly code: 'caption_too_long' | 'caption_hashtags' | 'caption_mention' | 'caption_forbidden_text' | 'caption_number';
  constructor(code: CaptionRefused['code'], message: string) {
    super(message);
    this.name = 'CaptionRefused';
    this.code = code;
  }
}

export const MAX_CAPTION = 2200;
export const MAX_HASHTAGS = 5;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** "7 December": day and month only, never the year. month is 1-12. */
export function formatDayMonth(month: number, day: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 31) throw new RangeError('formatDayMonth: month 1-12 and day 1-31');
  return `${day} ${MONTHS[month - 1]}`;
}

export interface Caption {
  readonly text: string;
  readonly hashtags: readonly string[];
}

const tag = (s: string): string => `#${s.replace(/[^A-Za-z0-9]/g, '')}`;

function assemble(lines: readonly (string | null)[], hashtags: readonly string[], allowed: readonly (string | null)[]): Caption {
  const body = lines.filter((l): l is string => l !== null && l.trim() !== '').join('\n\n');
  const tags = [...new Set(hashtags.map(tag))].slice(0, MAX_HASHTAGS);
  const text = tags.length ? `${body}\n\n${tags.join(' ')}` : body;
  lintCaption(text, allowed);
  return { text, hashtags: tags };
}

/** Throws CaptionRefused when the caption breaks a rule. `allowed` holds every string a helper printed (numbers, paths, dates) that may carry digits. */
export function lintCaption(text: string, allowed: readonly (string | null)[]): void {
  if (text.length > MAX_CAPTION) throw new CaptionRefused('caption_too_long', `caption is ${text.length} characters, the limit is ${MAX_CAPTION}`);
  if ((text.match(/#\w+/g) ?? []).length > MAX_HASHTAGS) throw new CaptionRefused('caption_hashtags', `more than ${MAX_HASHTAGS} hashtags`);
  if (text.includes('@')) throw new CaptionRefused('caption_mention', 'a caption never mentions an account');
  if (FORBIDDEN_TEXT.test(text)) throw new CaptionRefused('caption_forbidden_text', 'em dash, en dash, ellipsis or emoji');
  let rest = text;
  for (const a of [...allowed].filter((x): x is string => x !== null).sort((x, y) => y.length - x.length)) rest = rest.split(a).join(' ');
  if (/\d/.test(rest)) throw new CaptionRefused('caption_number', 'a number that no helper printed');
}

export interface QuizCaptionInput {
  readonly title: string;
  readonly group: string;
  readonly questionCount: Printed;
  readonly plays: Printed;
  /** share of players who got the question right, only when the helper has it */
  readonly playerPct: { readonly printed: string; readonly questionNo: string } | null;
  readonly path: string;
}
export function quizCaption(i: QuizCaptionInput): Caption {
  return assemble(
    [
      `${i.title}`,
      i.questionCount === null ? `Think you know ${i.group}? Swipe and test yourself.` : `${i.questionCount} questions on ${i.group}. Swipe and test yourself.`,
      i.playerPct === null ? null : `${i.playerPct.printed} of players got question ${i.playerPct.questionNo} right.`,
      i.plays === null ? null : `${i.plays} plays so far.`,
      `Play the full quiz: ${i.path}`,
    ],
    ['kpop', i.group, 'kpopquiz'],
    [i.questionCount, i.plays, i.playerPct?.printed ?? null, i.playerPct?.questionNo ?? null, i.path],
  );
}

export interface DleCaptionInput {
  readonly gameNo: Printed;
  readonly tries: Printed;
  readonly url: string;
}
export function dleCaption(i: DleCaptionInput): Caption {
  return assemble(
    [
      i.gameNo === null ? 'Who is today\'s idol?' : `Kpopdle ${i.gameNo}: who is today's idol?`,
      i.tries === null ? 'Five clues, no photos.' : `Five clues, no photos. Can you get it in ${i.tries} tries?`,
      `Play: ${i.url}`,
    ],
    ['kpop', 'kpopdle', 'dailygame'],
    [i.gameNo, i.tries, i.url],
  );
}

export interface ArticleCaptionInput {
  readonly headline: string;
  readonly summary: string;
  readonly source: string;
  readonly creditLine: string | null;
  readonly quizPlays: Printed;
  readonly path: string;
}
export function articleCaption(i: ArticleCaptionInput): Caption {
  return assemble(
    [i.headline, i.summary, `Source: ${i.source}`, i.creditLine, i.quizPlays === null ? null : `${i.quizPlays}`, `Full story and the quiz: ${i.path}`],
    ['kpop', 'kpopnews'],
    [i.source, i.quizPlays, i.path, i.creditLine],
  );
}

export interface BirthdayCaptionInput {
  readonly name: string;
  readonly group: string;
  readonly dayMonth: string;
  readonly creditLine: string | null;
  readonly path: string;
}
export function birthdayCaption(i: BirthdayCaptionInput): Caption {
  return assemble(
    [`Happy birthday ${i.name} of ${i.group}! (${i.dayMonth})`, 'Leave your wishes below.', i.creditLine, `More about ${i.group}: ${i.path}`],
    ['kpop', 'happybirthday', i.group],
    [i.dayMonth, i.path, i.creditLine],
  );
}

export interface DebateCaptionInput {
  readonly optionA: string;
  readonly optionB: string;
  readonly path: string;
}
export function debateCaption(i: DebateCaptionInput): Caption {
  const one = (s: string): string => s.replace(/\s*\n\s*/g, ' ');
  return assemble([`${one(i.optionA)} or ${one(i.optionB)}?`, 'Vote in the poll in our Story.', `More debates: ${i.path}`], ['kpop', 'kpopdebate'], [i.path]);
}
