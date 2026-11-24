// R6, minors safety: no contact exchange (plan 9.2). Patterns built in: email (also spelled out),
// phone numbers, invite and profile links of chat apps, "dm me" and "add me", a social platform
// followed by a handle. Word lists (`cm_filter_terms`, category contact) add to these.

import { fold, spanOf } from './normalise';

import type { FilterSpan } from './types';

export type ContactKind = 'email' | 'phone' | 'host' | 'handle' | 'ask';

export interface ContactHit {
  kind: ContactKind;
  span: FilterSpan;
}

const PLATFORM = '(?:insta(?:gram)?|ig|snap(?:chat)?|tik\\s?tok|telegram|kakao(?:talk)?|whatsapp|wechat|discord|kik)';
// A handle: has an underscore, a dot or a digit inside, or is introduced by @ or a colon.
const HANDLE_SHAPED = '(?=[a-z0-9._]*[_.0-9])[a-z0-9._]{3,30}';

const RULES: Array<{ kind: ContactKind; re: RegExp }> = [
  { kind: 'email', re: /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/g },
  {
    kind: 'email',
    re: /[a-z0-9._-]{2,}\s*(?:@|\[at\]|\(at\)|\{at\}|\bat\b)\s*(?:gmail|yahoo|hotmail|outlook|icloud|naver|daum|hanmail|proton(?:mail)?|live|gmx)\s*(?:\.|\[dot\]|\(dot\)|\{dot\}|\bdot\b)\s*(?:com|net|co|kr|fr|me|org)/g,
  },
  // 010-1234-5678, +33 6 12 34 56 78, (415) 555-1234, 06 12 34 56 78, 9 to 15 digits in a row.
  { kind: 'phone', re: /(?<![\d.])01[016789][ .-]?\d{3,4}[ .-]?\d{4}(?!\d)/g },
  { kind: 'phone', re: /(?<![\w])\+\d{1,3}[ .-]?\(?\d{1,4}\)?(?:[ .-]?\d{2,4}){2,4}(?!\d)/g },
  { kind: 'phone', re: /(?<![\d.])0[1-9](?:[ .-]?\d{2}){4}(?!\d)/g },
  { kind: 'phone', re: /(?<![\d.])\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)/g },
  { kind: 'phone', re: /(?<![\d.])\d{9,15}(?![\d])/g },
  {
    kind: 'host',
    re: /(?:discord\.gg|discord(?:app)?\.com\/invite|t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|line\.me|ig\.me|snapchat\.com\/add|kik\.me|instagram\.com\/[a-z0-9._]+|tiktok\.com\/@[a-z0-9._]+)\b[^\s]*/g,
  },
  { kind: 'ask', re: /\b(?:dm|pm|text|message|msg|inbox)\s+me\b/g },
  { kind: 'ask', re: /\b(?:add|follow|find|hit|contact)\s+me\b/g },
  { kind: 'ask', re: /\b(?:my|mon|mi)\s+(?:dm|pm)s?\s+(?:is\s+)?open\b/g },
  // "my insta is", "add me on insta", "insta: jae_new", "ig @jae".
  { kind: 'handle', re: new RegExp('\\b' + PLATFORM + '\\s*(?:[:=\\-]|is|id)?\\s*@[a-z0-9._]{2,30}', 'g') },
  { kind: 'handle', re: new RegExp('\\b' + PLATFORM + '\\s*[:=]\\s*[a-z0-9._]{3,30}', 'g') },
  { kind: 'handle', re: new RegExp('\\b' + PLATFORM + '\\s+(?:id\\s+)?' + HANDLE_SHAPED + '\\b', 'g') },
  { kind: 'handle', re: new RegExp('\\b(?:my|mon|mi|ma)\\s+' + PLATFORM + '\\b', 'g') },
  { kind: 'handle', re: new RegExp('\\b(?:add|ajoute|agrega)\\s*(?:me|moi|me)?\\s*(?:on|sur|en)\\s+' + PLATFORM + '\\b', 'g') },
];

/** Every contact pattern in the text, spans on the original. */
export function findContact(text: string): ContactHit[] {
  const f = fold(text);
  const out: ContactHit[] = [];
  for (const { kind, re } of RULES) {
    for (const m of f.text.matchAll(re)) {
      const s = m.index ?? 0;
      const sp = spanOf(f, s, s + m[0].length);
      out.push({ kind, span: { start: sp.start, end: sp.end, role: 'pattern' } });
    }
  }
  return out;
}
