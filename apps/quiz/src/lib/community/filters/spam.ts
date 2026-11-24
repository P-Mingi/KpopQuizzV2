// R9, no spam (plan 9.2): structural checks. Duplicate text in 60 s is the caller's list of recent
// keys (the RPC enforces the same rule); the rest looks at the text only.

import { extractLinks } from './links';

import type { FilterSpan } from './types';

export type SpamKind = 'links' | 'caps' | 'run' | 'mentions';

export interface SpamHit {
  kind: SpamKind;
  span: FilterSpan | null;
}

export const SPAM_LINKS_MAX = 2; // 3 or more links is spam
export const SPAM_CAPS_RATIO = 0.7;
export const SPAM_CAPS_MIN_CHARS = 20; // "over 20 characters"
export const SPAM_RUN = 10;

// Korean laughter and crying (ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ, ㅠㅠㅠㅠ) are ordinary runs: Hangul is exempt.
const RUN = /([^\s\p{Script=Hangul}])\1{9,}/u;

/** `maxMentions` = the tier's mentions per message (limits.ts). */
export function findSpam(text: string, maxMentions: number): SpamHit[] {
  const out: SpamHit[] = [];
  const links = extractLinks(text);
  if (links.length > SPAM_LINKS_MAX) out.push({ kind: 'links', span: links[0]!.span });

  if (text.length > SPAM_CAPS_MIN_CHARS) {
    const letters = [...text].filter((c) => /\p{Script=Latin}/u.test(c) && /\p{L}/u.test(c));
    if (letters.length >= 12) {
      const upper = letters.filter((c) => /\p{Lu}/u.test(c)).length;
      if (upper / letters.length >= SPAM_CAPS_RATIO) out.push({ kind: 'caps', span: null });
    }
  }

  const m = RUN.exec(text);
  if (m) out.push({ kind: 'run', span: { start: m.index, end: m.index + m[0].length, role: 'pattern' } });

  const mentions = [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)];
  if (mentions.length > maxMentions) out.push({ kind: 'mentions', span: null });
  return out;
}

/** Number of @mentions in a text (the same pattern the spam check counts). */
export function countMentions(text: string): number {
  return [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)].length;
}
