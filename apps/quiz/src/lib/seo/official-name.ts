// SEO-2B, A1-04 and A4-03 (rulebook 2.5: the official stylization of a group's name). The groups table writes "Cortis"; the group writes its name in capitals.
// The owner renames the row to "CORTIS" in the admin on the day SEO-2B merges. Until the row says so, the group hub (its head and its body) writes the official
// stylization itself, so the page is right before the rename and after it. Only the letter case ever changes, and only when the stored name equals the official
// one apart from case: after the rename this is a no-op, and a row renamed to anything else is left as it is. Delete an entry once the row carries the name.
// Each entry has two agreeing sources, one of them Wikidata or official (rulebook 5.4). The Wikidata item is the one the generations file holds for the act
// (lib/generations/group-generations.json, script-written): never a typed QID (rulebook 7, check S2B-ADV-07).
// KQ-FIX-1 P3: one exception to "only the letter case": a group that changed its name (lib/groups/renamed.ts, (G)I-DLE to i-dle) is written with
// its new name while the row still holds the old one, and only when the row holds one of the two.

import { RENAMED_GROUPS } from '@/lib/groups/renamed';
import { groupGeneration } from '@/lib/generations/generations';

interface OfficialName { readonly name: string; readonly sources: readonly string[] }

/** The Wikidata page of the act's item, from the generations file; null when the file has none. */
function wikidataPage(slug: string): string | null {
  const q = groupGeneration(slug)?.wikidata;
  return q ? `https://www.wikidata.org/wiki/${q}` : null;
}

const entry = (name: string, slug: string, others: readonly string[]): OfficialName => ({
  name, sources: [wikidataPage(slug), ...others].filter((s): s is string => Boolean(s)),
});

const OFFICIAL_NAMES: Readonly<Record<string, OfficialName>> = {
  // The Wikidata item of the act lists "CORTIS" as an English alias, and Wikipedia's lead says "stylized in all caps" (both read 2026-11-28 and again
  // 2026-12-07, docs/o1/reports/SEO2/seo2b-content/fetch-log.txt). cortisofficial.us is not cited: the page shows no label or copyright line, so who runs it
  // is not shown (check S2B-ADV-07); the two sources above are enough.
  cortis: entry('CORTIS', 'cortis', ['https://en.wikipedia.org/wiki/Cortis']),
};

/** The name a page writes for this group: the official stylization when the stored name is the same word in another case, else the stored name. */
export function officialGroupName(slug: string, stored: string): string {
  const r = RENAMED_GROUPS[slug];
  if (r) {
    const s = stored.trim().toLowerCase();
    return s === r.name.toLowerCase() || s === r.formerly.toLowerCase() ? r.name : stored;
  }
  const o = OFFICIAL_NAMES[slug];
  return o && o.name.toLowerCase() === stored.trim().toLowerCase() ? o.name : stored;
}

/** The group row with its official name (the same object when nothing changes). */
export function withOfficialName<G extends { slug: string; name: string }>(group: G): G {
  const name = officialGroupName(group.slug, group.name);
  return name === group.name ? group : { ...group, name };
}

/** The sources of an entry, for the tests and the report. */
export function officialNameSources(slug: string): readonly string[] {
  return OFFICIAL_NAMES[slug]?.sources ?? [];
}
