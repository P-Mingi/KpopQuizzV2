// UX-1 W14 (prototype D): one way to write numbers and dates on the player's screens.
// Numbers: the exact number with a comma for thousands ("1,275 cards", "5,217 plays"). Only a narrow tile may write "k", and only from
// 10,000 ("12.4k"). Dates: short month then day ("Dec 13"), the year only when it is not the current year ("Feb 23, 2024"). Machine
// dates stay in <time dateTime="2026-12-13">: search engines read the attribute, the player reads "Dec 13".

const NUM = new Intl.NumberFormat('en-US');

/** 1275 -> "1,275". */
export function formatCount(n: number): string {
  return NUM.format(Math.round(n));
}

/** Narrow tiles: exact under 10,000 ("5,217"), then "12.4k", "1.2M". */
export function formatTileCount(n: number): string {
  const v = Math.round(n);
  const a = Math.abs(v);
  if (a < 10_000) return NUM.format(v);
  const k = Math.round(v / 100) / 10;
  if (Math.abs(k) < 1000) return `${k.toFixed(1).replace(/\.0$/, '')}k`;
  return `${(Math.round(v / 100_000) / 10).toFixed(1).replace(/\.0$/, '')}M`;
}

const yearIn = (d: Date, timeZone: string): string => new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone }).format(d);

/** "2026-12-13" or an ISO time -> "Dec 13" this year, "Feb 23, 2024" another year. `timeZone` is the zone the day is read in (UTC by
 *  default; KpopCards reads its days in Europe/Paris). An unreadable date gives "". */
export function formatDay(iso: string | Date, opts: { now?: Date | number; timeZone?: string } = {}): string {
  const d = iso instanceof Date ? iso : new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const timeZone = opts.timeZone ?? 'UTC';
  const thisYear = yearIn(d, timeZone) === yearIn(new Date(opts.now ?? Date.now()), timeZone);
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(thisYear ? {} : { year: 'numeric' }), timeZone }).format(d);
}
