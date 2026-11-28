// SEO-2B, A1-04 and A4-03 (rulebook 2.5: the official stylization of a group's name). The groups table writes "Cortis"; the group writes its name in capitals.
// The owner renames the row to "CORTIS" in the admin on the day SEO-2B merges. Until the row says so, the group hub (its head and its body) writes the official
// stylization itself, so the page is right before the rename and after it. Only the letter case ever changes, and only when the stored name equals the official
// one apart from case: after the rename this is a no-op, and a row renamed to anything else is left as it is. Delete an entry once the row carries the name.
// Each entry has two agreeing sources, one of them Wikidata or official (rulebook 5.4).

interface OfficialName { readonly name: string; readonly sources: readonly string[] }

const OFFICIAL_NAMES: Readonly<Record<string, OfficialName>> = {
  // Wikidata Q135668928 lists "CORTIS" as the English alias; Wikipedia's lead says "stylized in all caps"; the official store writes CORTIS (all read 2026-11-28).
  cortis: { name: 'CORTIS', sources: ['https://www.wikidata.org/wiki/Q135668928', 'https://en.wikipedia.org/wiki/Cortis', 'https://cortisofficial.us/'] },
};

/** The name a page writes for this group: the official stylization when the stored name is the same word in another case, else the stored name. */
export function officialGroupName(slug: string, stored: string): string {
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
