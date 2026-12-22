// UX-1 T1 (prototype C, "Recherche avec surnoms"): one group matcher for /search, /api/search and the /groups field, so the three
// never disagree again. Pure and client-safe (the /groups field runs it in the browser). The aliases come from the table
// public.group_aliases (docs/pending-migrations/UX-1-T1-aliases.sql); until the owner applies it the list is empty and a search
// finds what it found before (the name), plus the punctuation-free name ("f(x)", "fx") and a spelling hint.
//
// Order of a hit (the prototype's plan): the exact name or alias, then a name or alias that starts with the query, then a name
// that contains it (today's ILIKE), and only when none of these answer, the closest name or alias by trigram similarity (the
// formula of pg_trgm, used for profiles since mig 094) at 0.4 or more, which the page shows as "Did you mean".
// A short alias ("gg", "svt": 3 characters or fewer) only answers itself; the trigrams only start at 4 characters.

import { groupAliases } from '@/lib/groups/renamed';

export type AliasKind = 'abbr' | 'romanization' | 'hangul' | 'fandom';

export interface GroupAlias {
  alias: string;
  kind: AliasKind;
}

/** A group the matcher can read: its name, its published quizzes and its aliases. */
export interface MatchableGroup {
  slug: string;
  name: string;
  quizzes: number;
  aliases?: readonly GroupAlias[];
}

export type HitKind = 'exact' | 'prefix' | 'contains' | 'fuzzy';

export interface GroupHit<G extends MatchableGroup> {
  group: G;
  kind: HitKind;
  /** The alias that answered, or null when the name did. */
  alias: GroupAlias | null;
}

export interface GroupMatch<G extends MatchableGroup> {
  hits: GroupHit<G>[];
  /** The closest group by spelling, set only when nothing else matched ("blakpink" -> BLACKPINK). */
  didYouMean: G | null;
}

/** An alias this short only answers the same spelling. */
export const SHORT_ALIAS = 3;
/** pg_trgm's similarity floor for "Did you mean". */
export const TRIGRAM_FLOOR = 0.4;
/** The trigrams only run from this many characters of query. */
export const TRIGRAM_MIN_QUERY = 4;

const RANK: Record<HitKind, number> = { exact: 4, prefix: 3, contains: 2, fuzzy: 1 };

/**
 * The comparison key of a name, an alias or a query: NFKC, lower case, without spaces, apostrophes, parentheses, hyphens,
 * dots or "&" ("f(x)" -> "fx", "Girls' Generation" -> "girlsgeneration", "방탄 소년단" -> "방탄소년단"). The SQL file writes the
 * same key in group_aliases.alias_key (UX-1-T1-aliases.sql, ux1_t1_alias_key).
 */
export function aliasKey(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[\s'\u2018\u2019()\-.&]+/gu, '');
}

const HANGUL = /\p{Script=Hangul}/u;

/** The trigrams of pg_trgm (show_trgm): lower case, words of letters and digits, each padded with two spaces before and one after. */
export function trigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (const word of s.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!word) continue;
    const chars = [...`  ${word} `];
    for (let i = 0; i + 3 <= chars.length; i += 1) out.add(chars.slice(i, i + 3).join(''));
  }
  return out;
}

/** pg_trgm similarity(): shared trigrams over all trigrams of both strings, 0 to 1. */
export function similarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common += 1;
  return common / (ta.size + tb.size - common);
}

/** The aliases of a group: its table rows, plus the former spellings of a renamed group (lib/groups/renamed.ts, "gidle"). */
function aliasesOf(g: MatchableGroup): GroupAlias[] {
  const own = g.aliases ?? [];
  const former = groupAliases(g.slug).map((alias): GroupAlias => ({ alias, kind: 'abbr' }));
  return [...own, ...former];
}

/** How one alias answers the query key (null: it does not). */
function aliasHit(a: GroupAlias, key: string): HitKind | null {
  const k = aliasKey(a.alias);
  if (!k) return null;
  if (k === key) return 'exact';
  if (k.length <= SHORT_ALIAS) return null;
  // A prefix needs 3 characters, or 2 in Hangul (one syllable carries a whole sound: "방탄").
  if ((key.length >= 3 || (HANGUL.test(key) && key.length >= 2)) && k.startsWith(key)) return 'prefix';
  return null;
}

/** How the name answers the query (null: it does not). `q` is the trimmed query as typed. */
function nameHit(name: string, q: string, key: string): HitKind | null {
  const k = aliasKey(name);
  if (k && k === key) return 'exact';
  const lower = name.toLowerCase();
  const needle = q.toLowerCase();
  if (k.startsWith(key) || lower.split(/[\s\-(/]+/).some((w) => w.startsWith(needle))) return 'prefix';
  if (lower.includes(needle) || (key.length >= 3 && k.includes(key))) return 'contains';
  return null;
}

/**
 * The groups a query names, best first: the kind of hit (exact, prefix, contains), then the most published quizzes, then A to Z.
 * When nothing matches and the query has 4 characters or more, the one group whose name or alias is closest by trigram
 * similarity (0.4 or more) comes back as the only hit and as didYouMean.
 */
export function findGroups<G extends MatchableGroup>(groups: readonly G[], query: string, limit = 10): GroupMatch<G> {
  const q = query.replace(/\s+/g, ' ').trim();
  const key = aliasKey(q);
  if (!key) return { hits: [], didYouMean: null };

  const hits: GroupHit<G>[] = [];
  for (const g of groups) {
    let best: GroupHit<G> | null = null;
    const byName = nameHit(g.name, q, key);
    if (byName) best = { group: g, kind: byName, alias: null };
    for (const a of aliasesOf(g)) {
      const kind = aliasHit(a, key);
      if (kind && (!best || RANK[kind] > RANK[best.kind])) best = { group: g, kind, alias: a };
    }
    if (best) hits.push(best);
  }
  if (hits.length > 0) {
    hits.sort((a, b) => RANK[b.kind] - RANK[a.kind] || b.group.quizzes - a.group.quizzes || a.group.name.localeCompare(b.group.name, 'en'));
    return { hits: hits.slice(0, limit), didYouMean: null };
  }

  if ([...key].length < TRIGRAM_MIN_QUERY) return { hits: [], didYouMean: null };
  let top: { g: G; s: number } | null = null;
  for (const g of groups) {
    const names = [g.name, ...aliasesOf(g).filter((a) => aliasKey(a.alias).length > SHORT_ALIAS).map((a) => a.alias)];
    const s = Math.max(...names.map((n) => similarity(q, n)));
    if (s >= TRIGRAM_FLOOR && (!top || s > top.s || (s === top.s && g.quizzes > top.g.quizzes))) top = { g, s };
  }
  return top ? { hits: [{ group: top.g, kind: 'fuzzy', alias: null }], didYouMean: top.g } : { hits: [], didYouMean: null };
}

/** The best match card of /search: an exact name or alias (or an alias prefix) of a group with at least one quiz. */
export function bestMatch<G extends MatchableGroup>(m: GroupMatch<G>): GroupHit<G> | null {
  const h = m.hits[0];
  if (!h || h.group.quizzes <= 0) return null;
  return h.kind === 'exact' || (h.kind === 'prefix' && h.alias !== null) ? h : null;
}

/** "Also known as Bangtan, 방탄소년단": the alias that answered first, then the first Hangul name, two at most, never a fandom. */
export function alsoKnownAs(g: MatchableGroup, matched: GroupAlias | null): string[] {
  const names = (g.aliases ?? []).filter((a) => a.kind !== 'fandom');
  const first = matched && matched.kind !== 'fandom' && names.some((a) => a.alias === matched.alias) ? matched : null;
  const hangul = names.find((a) => a.kind === 'hangul' && a.alias !== first?.alias) ?? null;
  const out = [first, hangul].filter((a): a is GroupAlias => a !== null).map((a) => a.alias);
  if (out.length === 0 && names[0]) out.push(names[0].alias);
  return out.slice(0, 2);
}
