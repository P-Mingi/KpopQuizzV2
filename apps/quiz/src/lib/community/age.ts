// COMMUNITY-1, lane C (CMC). The neutral age screen (plan 7.2, 7.3): two selects, month and year, every year from 1900 to the
// current year, nothing hints at a minimum. The band is computed from the month of birth, in whole months, in UTC.

import type { AgeBand } from './types';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
export const FIRST_YEAR = 1900;

/** The selectable years, newest first (the board lists 2026 down to 1900). */
export function yearOptions(nowMs: number): number[] {
  const top = new Date(nowMs).getUTCFullYear();
  const out: number[] = [];
  for (let y = top; y >= FIRST_YEAR; y--) out.push(y);
  return out;
}

/** `{ month: 1..12, year }` to the stored first of the month, `YYYY-MM-01`, or null when out of range or in the future. */
export function birthYm(month: number, year: number, nowMs: number): string | null {
  if (!Number.isInteger(month) || !Number.isInteger(year) || month < 1 || month > 12 || year < FIRST_YEAR) return null;
  const now = new Date(nowMs);
  const cur = now.getUTCFullYear() * 12 + now.getUTCMonth();
  if (year * 12 + (month - 1) > cur) return null;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

/** True for a well-formed `YYYY-MM-01` between January 1900 and the current month. */
export function validBirthYm(v: string, nowMs: number): boolean {
  const m = /^(\d{4})-(\d{2})-01$/.exec(v);
  return m !== null && birthYm(Number(m[2]), Number(m[1]), nowMs) === v;
}

const index = (ym: string): number => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

/** Whole years from the first of the birth month: a fan who turns 15 in March is 15 for the whole of March. */
export function wholeYears(ym: string, nowMs: number): number {
  const now = new Date(nowMs);
  return Math.floor((now.getUTCFullYear() * 12 + now.getUTCMonth() - index(ym)) / 12);
}

/** The band of a month of birth (the same rule as the SQL and the fake store). */
export function ageBand(ym: string, nowMs: number): AgeBand {
  const y = wholeYears(ym, nowMs);
  if (y < 13) return 'u13';
  if (y < 15) return '13_14';
  if (y < 18) return '15_17';
  return '18p';
}

/** "You entered March 2009." (the confirmation line shown to everyone, whatever the answer). */
export function confirmLine(month: number, year: number): string {
  return `You entered ${MONTH_NAMES[month - 1] ?? ''} ${year}.`;
}

/** The community is for 15 and over: bands 15_17 and 18p may take part. */
export const communityOpenFor = (band: AgeBand): boolean => band === '15_17' || band === '18p';
