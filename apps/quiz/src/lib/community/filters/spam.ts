// R9, no spam (plan 9.2): structural checks. Duplicate text in 60 s is the caller's list of recent
// keys (the RPC enforces the same rule); the rest looks at the text only.

import { extractLinks } from './links';

import type { FilterSpan } from './types';

export type SpamKind = 'links' | 'caps' | 'run' | 'mentions' | 'repeat' | 'promo';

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
const REACTION = /^[\p{P}\p{S}\p{Extended_Pictographic}kwhxdlo5]$/iu;

/** The same word or short phrase six times in a row (any script), a Hangul syllable or a block of digits or symbols that goes on. */
export const SPAM_REPEAT = 5;
const LAUGH_WORD = /^(?:ha|hah|haha|hahaha|hehe|hihi|huhu|lol|lmao|kk|kkk|kkkk|wk|wkwk|xd|ahah|jaja|jeje|haha+|hehe+|ㅋ+|ㅎ+|ㅠ+|ㅜ+|哈+|呵+|嘿+|草|笑|w+|5+|555+|www)$/iu;
const SPACED_REPEAT = /(?<![\p{L}\p{N}])((?:[\p{L}\p{N}]+)(?:\s+[\p{L}\p{N}]+){0,3}?)(?:\s+\1){4,}(?![\p{L}\p{N}])/giu;
const TIGHT_REPEAT = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]{2,8}?)\1{4,}/gu;
function findRepeat(text: string): FilterSpan | null {
  for (const m of text.matchAll(SPACED_REPEAT)) {
    const first = m[1]!.split(/\s+/)[0]!;
    if (LAUGH_WORD.test(m[1]!.trim()) || LAUGH_WORD.test(first) && !/\s/.test(m[1]!.trim())) continue;
    // A short single word ("go go go go go") needs the old six; a longer word or a phrase counts at five.
    const unit = m[1]!.trim();
    if (!/\s/.test(unit) && unit.length < 3 && m[0].split(/\s+/).length < 6) continue;
    const start = m.index ?? 0;
    return { start, end: start + m[0].length, role: 'pattern' };
  }
  for (const m of text.matchAll(TIGHT_REPEAT)) {
    if (LAUGH_WORD.test(m[1]!)) continue;
    const start = m.index ?? 0;
    return { start, end: start + m[0].length, role: 'pattern' };
  }
  const h = /([가-힣])\1{29,}/u.exec(text);
  if (h) return { start: h.index, end: h.index + h[0].length, role: 'pattern' };
  const f = /[\p{N}]{50,}|[\p{P}\p{S}]{50,}/u.exec(text);
  if (f) return { start: f.index, end: f.index + f[0].length, role: 'pattern' };
  return null;
}
const PROMO_VERB = /(?<![\p{L}\p{N}])(?:sub|subs|subscribe|subscribete|suscribete|suscribanse|follow|followback|follow4follow|f4f|sub4sub|s4s|segue|segui|seguime|abonne|abonnez|abonnes|folg|folgt|folgen|iscriviti|ikuti|follow2|flw|구독|팔로우|订阅|訂閱|关注|關注|フォロー|登録|チャンネル登録|ติดตาม|กดติดตาม)(?![\p{L}\p{N}])/giu;
const PROMO_OWN = /(?<![\p{L}\p{N}])(?:my|mi|meu|minha|mon|ma|mein|meine|aku|channel|chanel|canal|chaine|kanal|youtube|yt|ig|insta|instagram|tiktok|twitch|내|채널|我的|频道|頻道|私の|ช่อง)(?![\p{L}\p{N}])/iu;
function findPromo(text: string): FilterSpan | null {
  if (text.length < 12 || !PROMO_OWN.test(text)) return null;
  const hits = [...text.matchAll(PROMO_VERB)];
  if (hits.length < 3) return null;
  const a = hits[0]!.index ?? 0;
  const z = hits[hits.length - 1]!;
  return { start: a, end: (z.index ?? 0) + z[0].length, role: 'pattern' };
}

/** `maxMentions` = the tier's mentions per message (limits.ts). */
export function findSpam(text: string, maxMentions: number): SpamHit[] {
  const out: SpamHit[] = [];
  const links = extractLinks(text);
  if (links.length > SPAM_LINKS_MAX) out.push({ kind: 'links', span: links[0]!.span });

  if (text.length > SPAM_CAPS_MIN_CHARS) {
    // Two global matches count the Latin letters and the capitals (a test per character was the slowest line of this file).
    const letters = text.match(/(?=\p{L})\p{Script=Latin}/gu)?.length ?? 0;
    if (letters >= 12) {
      const upper = text.match(/(?=\p{Lu})\p{Script=Latin}/gu)?.length ?? 0;
      if (letters >= SPAM_CAPS_MIN_LETTERS && upper / letters >= SPAM_CAPS_RATIO) out.push({ kind: 'caps', span: null });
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

  const rep = findRepeat(text);
  if (rep && !out.some((h) => h.kind === 'run')) out.push({ kind: 'repeat', span: rep });
  const promo = findPromo(text);
  if (promo && !out.some((h) => h.kind === 'repeat')) out.push({ kind: 'promo', span: promo });

  const mentions = [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)];
  if (mentions.length > maxMentions) out.push({ kind: 'mentions', span: null });
  return out;
}

/** Number of @mentions in a text (the same pattern the spam check counts). */
export function countMentions(text: string): number {
  return [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)].length;
}
