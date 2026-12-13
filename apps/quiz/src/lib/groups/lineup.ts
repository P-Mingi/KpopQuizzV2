// KQ-FIX-1 P3: the line-up a group hub shows. games.content (the hub's member tiles and count) is a copy written by hand; idols.active is the
// truth the Name them all game reads (lib/name-all/server.ts). Pure and unit tested (lineup.test.ts).

const compact = (s: string | null | undefined): string => (s ?? '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * The members of the copy that match an active idol of the group (name or romanized name, case and punctuation ignored), in the copy's order.
 * A group with no active idol row keeps the copy as it is: absence of rows is not evidence that a member left.
 */
export function activeLineup<T extends { name: string }>(members: readonly T[], activeIdols: ReadonlyArray<{ name: string | null; name_romanized: string | null }>): T[] {
  const names = new Set(activeIdols.flatMap((i) => [compact(i.name), compact(i.name_romanized)]).filter(Boolean));
  return names.size === 0 ? [...members] : members.filter((m) => names.has(compact(m.name)));
}
