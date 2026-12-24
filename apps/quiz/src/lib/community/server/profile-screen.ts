// AUTOMOD-1 piece 6: the username, the display name and the bio are screened when the community is on (`communityOn()`); with the flag off the
// update-profile route is unchanged. The rules are the reviewed ones of filters/lists/pseudos.json:
//   - a stem is `substring` (anywhere) or `segment` (bounded by the start, the end, _ . - or a digit, so "mod" never hits "model");
//   - names are compared after lower case, accents and invisible characters (fold, normalise.ts), leet digits and symbols read as letters
//     (motifs.json deleet_view), the separators _ . - removed for substrings, and "rn" read "m", "vv" read "w";
//   - a `block` stem refuses the name; a `hold` stem (official, verified, agencies) is refused too: a profile has no review queue, so an
//     impersonation name is not accepted until a person sets it. The `real` stem needs a name of the site and is not applied here.
//   - the display name refuses a check mark (U+2714, U+2611, U+2705) and the word "verified";
//   - LOT-F F4: a username and a display name holding contact details (a platform and a handle, an e-mail, a phone number: findContact) or an insult
//     (the abuse terms of the engine, read on the name as words, plus the long ones anywhere inside it) are refused with the same answers as above;
//   - the bio goes through the engine: contact, abuse, sexual, grooming and doxxing are refused, the other categories are not a profile matter.
// The answers are the route's own kind: a plain English `error` string, status 400. Never the word that matched.

import { ABUSE_SEED } from '../filters/abuse-seed';
import { findContact } from '../filters/contact';
import pseudos from '../filters/lists/pseudos.json';
import { fold } from '../filters/normalise';
import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterBudgetMs, filterText } from '../filters';
import { loadFilterData } from '../filters/load';
import { SITE } from '@/lib/site/registry';

import { escalateBlock, journalDecision } from './automod';
import { unstaffedNow } from './presence';

import type { FilterCategory } from '../filters';

interface Stem { stem: string; match: 'substring' | 'segment'; action: 'block' | 'hold'; }
const STEMS: readonly Stem[] = (pseudos as Stem[]).filter((s) => s.stem !== 'real');

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'l' };
const SEP = /[_.\-\s]/g;

/** The views a name is compared in. `plain` keeps digits (they bound a segment); `leet` reads them as letters. */
export function nameViews(name: string): { plain: string; leet: string; joined: string[] } {
  const plain = fold(name).text;
  const leet = [...plain].map((c) => LEET[c] ?? c).join('');
  const joined = new Set<string>();
  for (const v of [plain, leet, leet.replace(/rn/g, 'm').replace(/vv/g, 'w')]) joined.add(v.replace(SEP, ''));
  joined.add(leet.replace(/rn/g, 'm').replace(/vv/g, 'w'));
  return { plain, leet, joined: [...joined] };
}

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function stemHits(name: string): Stem | null {
  const v = nameViews(name);
  for (const s of STEMS) {
    if (s.match === 'substring') {
      if (v.plain.includes(s.stem) || v.leet.includes(s.stem) || v.joined.some((j) => j.includes(s.stem))) return s;
    } else {
      const onPlain = new RegExp(`(?:^|[_.\\-0-9])${esc(s.stem)}(?:$|[_.\\-0-9])`);
      const onLeet = new RegExp(`(?:^|[_.\\-])${esc(s.stem)}(?:$|[_.\\-])`);
      if (onPlain.test(v.plain) || onLeet.test(v.leet)) return s;
    }
  }
  return null;
}

// ---- LOT-F F4: contact details and insults in a name -------------------------------------------------------------------------------------
const NAME_TERMS = buildTermSet(ABUSE_SEED, allOn(DEFAULT_FILTER_ROWS));
const NO_NAMES = compileNames([]);
/** Abuse terms read anywhere inside a name that has no spaces ("fuckyou", "ㅅㅂ새끼"): only terms long enough never to sit in a plain name ("sange" is inside "Sangeeta", so 6 letters at least). Hangul needs 2. */
const INSIDE: readonly string[] = [...new Set([...ABUSE_SEED.map((t) => fold(t.term).text.replace(/\s+/g, '')).filter((t) => /^[\p{L}\p{N}]+$/u.test(t) && (/[ㄱ-힣]/u.test(t) ? t.length >= 2 : t.length >= 6)), 'fuck', 'nigga', 'nigger', 'faggot'])];

const asWords = (v: string): string => v.replace(/[_.\-]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The views of a name the checks read: as typed, with the separators as spaces, and with leet digits and symbols read as letters. */
function nameTexts(name: string): string[] {
  const v = nameViews(name);
  return [...new Set([name, asWords(name), asWords(v.plain), asWords(v.leet), v.plain, v.leet].filter((t) => t.trim() !== ''))];
}

/** True when a name holds contact details (any findContact hit: a profile has no review queue, so a guess is refused too). */
export function nameHoldsContact(name: string): boolean {
  return nameTexts(name).some((t) => findContact(t).length > 0);
}

/** True when a name holds an abuse term of the engine, as a word of the name or (long terms) anywhere inside it. */
export function nameHoldsInsult(name: string): boolean {
  const v = nameViews(name);
  for (const t of nameTexts(name)) {
    const r = filterText(t, { site: 'kpop', channel: 'comment', tier: 'member', terms: NAME_TERMS, names: NO_NAMES, titles: [], now: () => 0 });
    if (r.hits.some((h) => h.category === 'abuse')) return true;
  }
  return v.joined.some((j) => INSIDE.some((t) => j.includes(t)));
}

export type ProfileVerdict = { ok: true } | { ok: false; error: string };
const OK: ProfileVerdict = { ok: true };

/** A username (already in the `[a-z0-9_]{3,20}` shape): refused when a staff, platform, brand, agency or "official" name hides in it. */
export function screenUsername(name: string): ProfileVerdict {
  return stemHits(name) || nameHoldsContact(name) || nameHoldsInsult(name) ? { ok: false, error: 'This username is not available' } : OK;
}

const CHECKS = /[✔☑✅]/u;

/** A display name: no verification mark and no "verified" (a look-alike letter or a leet digit does not get past). */
export function screenDisplayName(name: string): ProfileVerdict {
  const v = nameViews(name);
  if (CHECKS.test(name) || v.plain.includes('verified') || v.leet.includes('verified') || v.joined.some((j) => j.includes('verified')) || nameHoldsContact(name) || nameHoldsInsult(name)) return { ok: false, error: 'This display name is not available' };
  return OK;
}

/** The categories a profile text is refused for. */
export const BIO_CATEGORIES: readonly FilterCategory[] = ['contact', 'abuse', 'sexual_idol', 'grooming', 'doxxing'];
const BIO_FALLBACK = 'Your bio cannot contain contact details or content that is not allowed here';

/** The bio goes through the engine like a post. A refusal is journalled (surface profile) and, for grooming with contact, escalated. */
export async function screenBio(userId: string, bio: string): Promise<ProfileVerdict> {
  const data = await loadFilterData();
  const now = Date.now();
  const night = await unstaffedNow(now, data.night);
  const r = filterText(bio, {
    site: SITE.id, channel: 'comment', tier: 'member', terms: data.terms, names: [], linkAllow: data.linkAllow, night, budgetMs: filterBudgetMs('comment', bio.length),
    ...(data.ruleModes ? { ruleModes: data.ruleModes } : {}),
  });
  const hit = r.hits.find((h) => (BIO_CATEGORIES as readonly string[]).includes(h.category));
  if (r.verdict === 'pass' || !hit) {
    // a shadow hit is still a decision to log; nothing else changes
    if (r.shadow?.length) await journalDecision(r, { site: SITE.id, spaceId: null, surface: 'profile', authorId: userId, night, target: { type: 'profile', id: userId } });
    return OK;
  }
  await escalateBlock(r, { site: SITE.id, spaceId: null, authorId: userId, surface: 'profile', text: bio });
  await journalDecision(r, { site: SITE.id, spaceId: null, surface: 'profile', authorId: userId, night, target: { type: 'profile', id: userId } });
  return { ok: false, error: hit.message ?? BIO_FALLBACK };
}
