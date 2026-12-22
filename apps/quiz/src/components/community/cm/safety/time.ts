// Time helpers of the safety screens (correction 10 of COMMON.md): the notice, the sanction banners and the applications show the
// reader's LOCAL time; the server text and the email carry the UTC line. Pure, built on Intl, no locale surprises: the month is
// written from our own table ("Sep", never "Sept") so the server and the browser agree.

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface DateParts { y: number; m: number; d: number; hh: string; mm: string }

/** The calendar parts of an instant in a time zone (`undefined` = the browser's own). A bad zone falls back to UTC. */
export function partsIn(iso: string | number | Date, timeZone?: string): DateParts {
  const date = new Date(iso);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
  }
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '0';
  return { y: Number(get('year')), m: Number(get('month')), d: Number(get('day')), hh: get('hour').padStart(2, '0'), mm: get('minute').padStart(2, '0') };
}

/** "18:40" */
export const formatTime = (iso: string, tz?: string): string => {
  const p = partsIn(iso, tz);
  return `${p.hh}:${p.mm}`;
};
/** "24 Nov, 18:40" */
export const formatDateTime = (iso: string, tz?: string): string => {
  const p = partsIn(iso, tz);
  return `${p.d} ${MONTHS[p.m - 1]}, ${p.hh}:${p.mm}`;
};
/** "24 Nov 2026" */
export const formatDay = (iso: string, tz?: string): string => {
  const p = partsIn(iso, tz);
  return `${p.d} ${MONTHS[p.m - 1]} ${p.y}`;
};
/** "24 Nov" */
export const formatDayMonth = (iso: string, tz?: string): string => {
  const p = partsIn(iso, tz);
  return `${p.d} ${MONTHS[p.m - 1]}`;
};

export const sameDay = (a: string | number | Date, b: string | number | Date, tz?: string): boolean => {
  const x = partsIn(a, tz);
  const y = partsIn(b, tz);
  return x.y === y.y && x.m === y.m && x.d === y.d;
};

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What is left of a sanction: "45 minutes", "1 hour", "23 hours", "6 days". Rounded up, never "0". */
export function wordsRemaining(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  if (min < 60) return plural(min, 'minute', 'minutes');
  const hours = Math.ceil(min / 60);
  if (hours < 48) return plural(hours, 'hour', 'hours');
  return plural(Math.ceil(hours / 24), 'day', 'days');
}

// ---------------------------------------------------------------------------------------------
// The UTC stamps inside the statement of reasons ("until 24 Nov 2026, 18:40 UTC", `formatUtc` of server/notices.ts).

const STAMP = /(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}), (\d{2}):(\d{2}) UTC/g;

export type LineSegment = { text: string } | { utc: string; iso: string };

/** Cuts a line of the statement into plain text and UTC stamps, each stamp with its ISO instant. */
export function splitUtcStamps(line: string): LineSegment[] {
  const out: LineSegment[] = [];
  let last = 0;
  for (const m of line.matchAll(STAMP)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: line.slice(last, at) });
    const month = MONTHS.indexOf(m[2] as (typeof MONTHS)[number]);
    const iso = new Date(Date.UTC(Number(m[3]), month, Number(m[1]), Number(m[4]), Number(m[5]))).toISOString();
    out.push({ utc: m[0], iso });
    last = at + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out.length ? out : [{ text: line }];
}
