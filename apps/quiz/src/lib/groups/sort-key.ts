// UX-1 IA12 (prototype D): the A to Z reads a group's name without its punctuation. (G)I-DLE files under G next to Girls'
// Generation, &TEAM under T before TWICE; only a name that starts with a digit stays in "#". The name shown never changes.

/** "(G)I-DLE" -> "GIDLE", "&TEAM" -> "TEAM", "Girls' Generation" -> "GIRLSGENERATION": letters and digits only, accents
 *  folded (NFKD), upper case. */
export function groupSortKey(name: string): string {
  return name.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toUpperCase();
}

/** The letter block of a name: A to Z from its sort key, anything else (a digit, another script, nothing) "#". */
export function groupLetter(name: string): string {
  const c = groupSortKey(name).charAt(0);
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/** Sort order inside a letter: by sort key, then by the name itself so two names with the same key keep one order. */
export function compareGroupNames(a: string, b: string): number {
  return groupSortKey(a).localeCompare(groupSortKey(b), 'en') || a.localeCompare(b, 'en');
}
