// INSTA-1 birthdays: date helpers. Pure. No date literal of a real person lives in this lane: tests use invented dates only.

export type Precision = 9 | 10 | 11;
export interface PartialDate {
  /** 'YYYY-MM-DD'. For a month or year precision the missing parts are '01'. */
  date: string;
  precision: Precision;
}

const FULL = /^(\d{4})-(\d{2})-(\d{2})$/;
const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const dim = (y: number, m: number): number => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;

/** True for a real calendar day written 'YYYY-MM-DD'. */
export function isIsoDay(s: string): boolean {
  const m = FULL.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  return y >= 1900 && mo >= 1 && mo <= 12 && d >= 1 && d <= dim(y, mo);
}

/** MusicBrainz life-span: '1995', '1995-03' or '1995-03-14'. Anything else gives null. */
export function parseMbDate(s: string | null | undefined): PartialDate | null {
  if (!s) return null;
  if (/^\d{4}$/.test(s)) return { date: `${s}-01-01`, precision: 9 };
  if (/^\d{4}-\d{2}$/.test(s)) return isIsoDay(`${s}-01`) ? { date: `${s}-01`, precision: 10 } : null;
  return isIsoDay(s) ? { date: s, precision: 11 } : null;
}

/** The Wikidata query writes '<date>/p<precision>' (B1 section 3). */
export function parseWdDate(s: string): PartialDate | null {
  const m = /^(\d{4}-\d{2}-\d{2})\/p(9|10|11)$/.exec(s);
  if (!m) return null;
  const precision = Number(m[2]) as Precision;
  if (!isIsoDay(m[1]!) && precision === 11) return null;
  return { date: m[1]!, precision };
}

/** The date `years` before `today` (both 'YYYY-MM-DD'); 29 February clamps to 28, as Postgres does. */
export function yearsBefore(today: string, years: number): string {
  const m = FULL.exec(today);
  if (!m) throw new Error('yearsBefore: bad date');
  const y = Number(m[1]) - years, mo = Number(m[2]);
  const d = Math.min(Number(m[3]), dim(y, mo));
  return `${String(y).padStart(4, '0')}-${m[2]}-${String(d).padStart(2, '0')}`;
}

/** Adult on `onDay`: born on or before the same day 18 years earlier. A bad date is not an adult. */
export function isAdultOn(birth: string, onDay: string): boolean {
  return isIsoDay(birth) && birth <= yearsBefore(onDay, 18);
}

export const utcDay = (now: Date): string => now.toISOString().slice(0, 10);
