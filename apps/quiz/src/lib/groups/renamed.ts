// KQ-FIX-1 P3: groups that changed their name. (G)I-DLE is now i-dle (owner brief of 2026-12-13). Two agreeing sources, read 2026-12-13
// (rulebook 5.4): Wikipedia, https://en.wikipedia.org/wiki/I-dle ("stylized in all lowercase, formerly known as (G)I-dle"), and Wikidata
// Q51885404 (label "I-dle", alias "(G)I-DLE"). The groups table gets the new name from docs/pending-migrations/KQ-FIX-1-P3.sql; until the owner
// applies it, and for every page that reads a cached row, this map gives the same answer:
//   - groupDisplayName: the name to show ("i-dle");
//   - groupNameWithFormer: the hub title and intro ("i-dle (formerly (G)I-DLE)"), so a fan who searches the old name finds it;
//   - groupAliases / groupSlugsForQuery: the old spellings a search still answers ("(G)I-DLE", "gidle").
// The slug g-i-dle stays: it is the URL Google knows. Deezer artist names (blind test) are Deezer's and are not touched.
// Pure and unit tested (renamed.test.ts).

export interface RenamedGroup {
  name: string;
  formerly: string;
  aliases: readonly string[];
}

export const RENAMED_GROUPS: Readonly<Record<string, RenamedGroup>> = {
  'g-i-dle': { name: 'i-dle', formerly: '(G)I-DLE', aliases: ['(G)I-DLE', 'gidle', 'g-idle', 'gi-dle'] },
};

/** Letters and digits only, lower case: "(G)I-DLE" and "g i dle" both give "gidle". */
const compact = (s: string): string => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');

/** The name to show: the new name of a renamed group, else the name as the table writes it. */
export function groupDisplayName(slug: string | null | undefined, name: string): string {
  return (slug && RENAMED_GROUPS[slug]?.name) || name;
}

/** "i-dle (formerly (G)I-DLE)" for a renamed group, else the name as the table writes it. */
export function groupNameWithFormer(slug: string | null | undefined, name: string): string {
  const r = slug ? RENAMED_GROUPS[slug] : undefined;
  return r ? `${r.name} (formerly ${r.formerly})` : name;
}

/** The old spellings a search still answers for this group (empty for any other group). */
export function groupAliases(slug: string | null | undefined): readonly string[] {
  return (slug && RENAMED_GROUPS[slug]?.aliases) || [];
}

/** The slugs of the renamed groups whose old name the query spells (at least 3 letters, compared without punctuation). */
export function groupSlugsForQuery(q: string | null | undefined): string[] {
  const needle = compact(q ?? '');
  if (needle.length < 3) return [];
  return Object.entries(RENAMED_GROUPS)
    .filter(([, r]) => [r.formerly, ...r.aliases].some((a) => compact(a).includes(needle) || needle.includes(compact(a))))
    .map(([slug]) => slug);
}

/** The rows of a name search with the rows found by a former spelling first, each slug once, at most `limit`. */
export function withAliasRows<T extends { slug: string }>(aliasRows: readonly T[] | null | undefined, rows: readonly T[] | null | undefined, limit: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of [...(aliasRows ?? []), ...(rows ?? [])]) {
    if (seen.has(r.slug)) continue;
    seen.add(r.slug);
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}
