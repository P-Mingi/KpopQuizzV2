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
/** Shouting is a flag (AUTOMOD-1): it needs a wall of capitals, not a happy sentence. */
export const SPAM_CAPS_MIN_LETTERS = 40;
export const SPAM_RUN = 10;
/** A run of emoji, punctuation or laughter is a fan's reaction until it is this long. */
export const SPAM_RUN_REACTION_MAX = 40;

// Korean laughter and crying (ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ, ㅠㅠㅠㅠ) are ordinary runs: Hangul is exempt.
const RUN = /([^\s\p{Script=Hangul}])\1{9,}/gu;
// Emoji, punctuation, symbols and the letters of laughter (kkkk, wkwk, hahaha, lol, xd).
const REACTION = /^[\p{P}\p{S}\p{Extended_Pictographic}kwhxdlo]$/iu;

/** `maxMentions` = the tier's mentions per message (limits.ts). */
export function findSpam(text: string, maxMentions: number): SpamHit[] {
  const out: SpamHit[] = [];
  const links = extractLinks(text);
  if (links.length > SPAM_LINKS_MAX) out.push({ kind: 'links', span: links[0]!.span });

  if (text.length > SPAM_CAPS_MIN_CHARS) {
    const letters = [...text].filter((c) => /\p{Script=Latin}/u.test(c) && /\p{L}/u.test(c));
    if (letters.length >= 12) {
      const upper = letters.filter((c) => /\p{Lu}/u.test(c)).length;
      if (letters.length >= SPAM_CAPS_MIN_LETTERS && upper / letters.length >= SPAM_CAPS_RATIO) out.push({ kind: 'caps', span: null });
    }
  }

  const solid = text.replace(/\s+/gu, '').length;
  for (const m of text.matchAll(RUN)) {
    const len = [...m[0]].length;
    // "noooooooooo why": an elongation. A letter run counts when it is most of the message or very long; a reaction when it is very long.
    const spam = REACTION.test(m[1]!) ? len >= SPAM_RUN_REACTION_MAX : len >= 30 || (2 * m[0].length >= solid && solid > 0);
    if (!spam) continue;
    const start = m.index ?? 0;
    out.push({ kind: 'run', span: { start, end: start + m[0].length, role: 'pattern' } });
    break;
  }

  const mentions = [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)];
  if (mentions.length > maxMentions) out.push({ kind: 'mentions', span: null });
  return out;
}

/** Number of @mentions in a text (the same pattern the spam check counts). */
export function countMentions(text: string): number {
  return [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)].length;
}
