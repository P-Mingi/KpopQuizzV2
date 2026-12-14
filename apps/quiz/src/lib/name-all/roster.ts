// Name them all (V12 G6): the playable roster of a group, pure. The member list is
// the database's; lib/name-all/spellings.ts only adds accepted spellings.

import { NAME_ALL_SPELLINGS, isNameAllGroup } from './spellings';

import type { NameAllMember } from './match';

export interface IdolRow {
  name: string;
  name_romanized: string | null;
  name_hangul: string | null;
}

const HANGUL_ONLY = /^[가-힣\s]+$/;

/** Lowercase, no accents, letters and digits only (the matcher's normalization), to find a table row by name. */
function compact(s: string): string {
  return s.normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * The playable roster of a group: one entry per database member, in database
 * order, with the spellings of the table plus what the row itself holds (the
 * romanized name, and `name_hangul` only when it really is Hangul: that column
 * also stores kana, Chinese and Thai, which are not accepted spellings here).
 */
export function buildRoster(groupSlug: string, rows: readonly IdolRow[]): NameAllMember[] {
  const table: Record<string, string[]> = isNameAllGroup(groupSlug) ? NAME_ALL_SPELLINGS[groupSlug] : {};
  // KQ-FIX-1 P10: a row spelled "Yuna" or "YUNAH" still finds the table row "Yunah" (same letters once compacted).
  const byCompact = new Map(Object.keys(table).map((k) => [compact(k), k] as const));
  const seen = new Set<string>();
  const out: NameAllMember[] = [];
  for (const row of rows) {
    const name = (row.name ?? '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const key = Object.hasOwn(table, name) ? name : byCompact.get(compact(name));
    const spellings = [...((key && table[key]) || [])];
    if (row.name_romanized && row.name_romanized.trim()) spellings.push(row.name_romanized.trim());
    if (row.name_hangul && HANGUL_ONLY.test(row.name_hangul.trim())) spellings.push(row.name_hangul.trim());
    out.push({ name, spellings });
  }
  return out;
}

/**
 * KQ-FIX-1 P10 (rulebook 6.2: no per-member stat for a group with a member under 18): true only when every
 * birth date is known and is 18 years or more before `now` (UTC day). An unknown date counts as under 18.
 * Reads the database value only; no birth date is ever written in the code or the tests.
 */
export function everyoneAdult(birthDates: readonly (string | null | undefined)[], now: Date): boolean {
  if (birthDates.length === 0) return false;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return birthDates.every((d) => {
    const m = typeof d === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(d) : null;
    if (!m) return false;
    return Date.UTC(Number(m[1]) + 18, Number(m[2]) - 1, Number(m[3])) <= today;
  });
}
