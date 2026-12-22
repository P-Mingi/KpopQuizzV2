// COMMUNITY-1 lane B, GIFs (plan 17.7): the alt text. The provider title cleaned (drops "GIF", "by {account}", hashtags),
// plain, cut at 100 characters; empty = "GIF". The sender can edit it ("Describe this GIF"); the route filters it like text.

import { GIF } from '../limits';

/** A provider title as an alt text. */
export function cleanAlt(raw: string | null | undefined, max: number = GIF.altMaxChars): string {
  let s = String(raw ?? '');
  s = s.normalize('NFKC');
  s = s.replace(/<[^>]*>/g, ' ');
  s = s.replace(/https?:\/\/\S+/gi, ' ').replace(/www\.\S+/gi, ' ');
  s = s.replace(/#[\p{L}\p{N}_]+/gu, ' ');
  s = s.replace(/\bby\s+@?[\p{L}\p{N}_.-]+\s*$/iu, ' ');
  s = s.replace(/@[\p{L}\p{N}_]+/gu, ' ');
  s = s.replace(/\bgifs?\b/giu, ' ');
  s = s.replace(/[\u0000-\u001f\u007f]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/^[-,.:;|·\s]+|[-,.:;|·\s]+$/g, '');
  if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '').trim() || s.slice(0, max);
  return s || 'GIF';
}

/** What the sender typed as an alt text: plain, no mention, no link, at most 100 characters (empty stays empty). */
export function cleanUserAlt(raw: string): string {
  return raw.normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, GIF.altMaxChars);
}

/** Does the alt text carry a mention or a link (refused: `bad_shape` territory, 17.4)? */
export function altHasMentionOrLink(alt: string): boolean {
  return /@\w/.test(alt) || /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|org|net|io|gg|me|co|tv|app)\b/i.test(alt);
}
