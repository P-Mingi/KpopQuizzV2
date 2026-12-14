/**
 * UX-1 T10 (prototype A, V1): do the captions of an intruder question's photo tiles tell the tiles apart?
 * "is it her?" three times and "..." once do not: the tiles then show their letter alone in a pill and the
 * photos carry the question. A caption with no letter or digit ("...", "?") is a filler, not a caption; any
 * two different real captions keep every caption on screen.
 */
export function labelsTellApart(labels: ReadonlyArray<string | null | undefined>): boolean {
  const real = new Set<string>();
  for (const l of labels) {
    const t = (l ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (/[\p{L}\p{N}]/u.test(t)) real.add(t);
  }
  return real.size >= 2;
}
