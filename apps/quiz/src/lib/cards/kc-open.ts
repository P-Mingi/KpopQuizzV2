// KpopCards: how an opening page asks the server for its pack: a theme pack, the pack of the day, a pack bought with shards, the bonus pack a
// Kpopdle win or the quiz of the day earned, or the guest's demo pack. One place, so the opening page (OpeningMount) and agent A's contract (a theme and the daily source on POST /api/cards/open) meet here.
export type OpenSpec =
  | { kind: 'theme'; theme: string; packs: 1 | 2 | 3 | 4 | 5; from?: 'shards' }
  /** CARDS-UPGRADE-1 (NET_CARDS_RHYTHM): the group pack of My group (source 'focus'). */
  | { kind: 'group' }
  | { kind: 'daily' }
  | { kind: 'bonus' }
  | { kind: 'demo' };

/** The address of the opening page for a spec (the inverse of the route params). */
export function specOf(parts: { segments: readonly string[]; packs?: string | null; from?: string | null; demo?: string | null; /** NET_CARDS_RHYTHM: opens the group address and ?packs=2 to 4. Off (the default): they answer as they did before the lot (group is a 404, 2 to 4 read as one pack). */ rhythm?: boolean }): OpenSpec | null {
  const [a] = parts.segments;
  if (a === 'group') return parts.rhythm === true ? { kind: 'group' } : null;
  if (a === 'daily') return { kind: 'daily' };
  if (a === 'bonus') return { kind: 'bonus' };
  if (a === 'all' || a === 'girls' || a === 'boys' || a === 'solo') {
    if (parts.demo === '1') return { kind: 'demo' };
    return { kind: 'theme', theme: a, packs: parts.packs === '5' ? 5 : parts.rhythm === true && (parts.packs === '2' || parts.packs === '3' || parts.packs === '4') ? (Number(parts.packs) as 2 | 3 | 4) : 1, ...(parts.from === 'shards' ? { from: 'shards' as const } : {}) };
  }
  return null;
}

/**
 * The spec of the next opening after "Open another" (`stock`) or "Open 5 more" (`stock5`). From /open/all the address of the next pack is the SAME address
 * (a themed pack is /open/<theme>, five are /open/all?packs=5), so a router.replace to it changes nothing: the page cannot tell a new opening from the
 * one it shows. The mount therefore keeps the spec and a round counter itself and draws again when the round moves (see `runKey`).
 */
export function nextSpec(spec: OpenSpec, then: 'stock' | 'stock5'): OpenSpec {
  if (then === 'stock5') return { kind: 'theme', theme: 'all', packs: 5 };
  return { kind: 'theme', theme: spec.kind === 'theme' ? spec.theme : 'all', packs: 1 };
}

/** The key of one opening: the spec and the round. Two openings of the same spec (open another from /open/all) differ by their round. */
export function runKey(spec: OpenSpec, round: number): string {
  return `${JSON.stringify(spec)}#${round}`;
}
