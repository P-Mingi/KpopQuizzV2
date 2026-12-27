// COUTS-1: the shared cache of a public answer about "today". It never outlives the UTC day, the day of every daily of the site.

/** `public, s-maxage=<max>` cut at the next UTC midnight; no stale-while-revalidate, so yesterday's answer is never served today. */
export function publicUntilMidnight(max: number, now: Date = new Date()): { 'Cache-Control': string } {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const left = Math.floor((midnight - now.getTime()) / 1000);
  return { 'Cache-Control': left < 1 ? 'no-store' : `public, s-maxage=${Math.min(max, left)}` };
}
