// Bunnyverse Cards, lot CARDS-LADDER-6 (phase 1): the Wikidata reads of the age rule, the same as REFILL: P569 for a person, P527 and P463
// with their start and end for a group, read through the Action API (one request a second, the User-Agent of commons-io.mts), IN MEMORY ONLY.
// A birth date is never written, logged or cached: the only thing that leaves this file is a verdict (pass or fail on a photo date). Search
// answers that hold no personal data (the Commons category of an item, the lineup's item numbers) may be cached by the caller.
import type { DatePrecision, LineupPerson } from '../../src/lib/cards/age-rule';
import { UA } from './commons-io.mts';

const WD = 'https://www.wikidata.org/w/api.php';
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let last = 0;
export async function wd(params: Record<string, string>): Promise<any> {
  const wait = last + 1000 - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const url = `${WD}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.status === 429 || r.status >= 500) { await sleep(5000 * (attempt + 1)); continue; }
    if (!r.ok) throw new Error(`Wikidata API ${r.status}`);
    const j = await r.json();
    if (j.error?.code === 'maxlag') { await sleep(5000 * (attempt + 1)); continue; }
    return j;
  }
  throw new Error('Wikidata API: too many retries');
}

interface Claim { mainsnak?: { datavalue?: { value?: any } }; rank?: string; qualifiers?: Record<string, Array<{ datavalue?: { value?: any } }>> }
const best = (cs: Claim[] | undefined): Claim[] => {
  const live = (cs ?? []).filter((c) => c.rank !== 'deprecated');
  const pref = live.filter((c) => c.rank === 'preferred');
  return pref.length ? pref : live;
};
const PREC: Record<number, DatePrecision> = { 9: 'year', 10: 'month', 11: 'day' };
function timeOf(v: any): { date: string; precision: DatePrecision } | null {
  const m = /^[+-](\d{4})-(\d{2})-(\d{2})T/.exec(v?.time ?? '');
  const precision = PREC[v?.precision as number];
  if (!m || !precision) return null;
  // a year or month date is read as its first day: the age rule widens it by the precision
  const mo = precision === 'year' ? '01' : m[2]!, d = precision === 'day' ? m[3]! : '01';
  return { date: `${m[1]}-${mo}-${d}`, precision };
}

export interface Person { qid: string; human: boolean; birth_date: string | null; birth_precision: DatePrecision | null; birth_confirmed: boolean; p463: Map<string, Array<{ start: ReturnType<typeof timeOf>; end: ReturnType<typeof timeOf> }>>; label: string }
const people = new Map<string, Person>();

/** Reads the people (P569 best rank, P31 human, P463 with qualifiers) of the given items into memory. Several different birth dates for one
 *  person (two statements of the best rank) leave the date unconfirmed: the age rule then never proves an adult. */
export async function loadPeople(qids: string[]): Promise<void> {
  const need = [...new Set(qids)].filter((q) => !people.has(q));
  for (let i = 0; i < need.length; i += 50) {
    const batch = need.slice(i, i + 50);
    const j = await wd({ action: 'wbgetentities', ids: batch.join('|'), props: 'claims|labels', languages: 'en' });
    for (const [qid, ent] of Object.entries<any>(j.entities ?? {})) {
      const claims = ent.claims ?? {};
      const births = best(claims.P569).map((c) => timeOf(c.mainsnak?.datavalue?.value)).filter((x): x is NonNullable<ReturnType<typeof timeOf>> => !!x);
      const distinct = [...new Set(births.map((b) => `${b.date}/${b.precision}`))];
      const latest = [...births].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
      const p463 = new Map<string, Array<{ start: ReturnType<typeof timeOf>; end: ReturnType<typeof timeOf> }>>();
      for (const c of best(claims.P463)) {
        const g = c.mainsnak?.datavalue?.value?.id as string | undefined;
        if (!g) continue;
        const q = (k: string) => timeOf(c.qualifiers?.[k]?.[0]?.datavalue?.value);
        (p463.get(g) ?? p463.set(g, []).get(g)!).push({ start: q('P580'), end: q('P582') });
      }
      people.set(qid, {
        qid, label: ent.labels?.en?.value ?? '', human: best(claims.P31).some((c) => c.mainsnak?.datavalue?.value?.id === 'Q5'),
        birth_date: latest?.date ?? null, birth_precision: latest?.precision ?? null, birth_confirmed: distinct.length === 1, p463,
      });
    }
  }
}
export const personOf = (qid: string): Person | undefined => people.get(qid);

/** The age-rule input of one idol: a single person, a member from the start, current. */
export function idolPerson(qid: string): LineupPerson | null {
  const p = people.get(qid);
  if (!p || !p.birth_date) return null;
  return { birth_date: p.birth_date, birth_precision: p.birth_precision, birth_confirmed: p.birth_confirmed, joined: null, left: null, current: true };
}

export interface Lineup { qid: string; members: string[]; people: LineupPerson[]; complete: boolean; unknownBirth: number; nonHuman: number }

/** The lineup of a group: P527 of the group item and P463 of the members (searched), with the membership dates; a doubt (a start or an end that
 *  one source gives and the other does not) counts as in the photo. */
export async function lineupOf(group: string): Promise<Lineup> {
  const j = await wd({ action: 'wbgetentities', ids: group, props: 'claims' });
  const claims = j.entities?.[group]?.claims ?? {};
  const fromGroup = new Map<string, Array<{ start: ReturnType<typeof timeOf>; end: ReturnType<typeof timeOf> }>>();
  for (const c of best(claims.P527)) {
    const m = c.mainsnak?.datavalue?.value?.id as string | undefined;
    if (!m) continue;
    const q = (k: string) => timeOf(c.qualifiers?.[k]?.[0]?.datavalue?.value);
    (fromGroup.get(m) ?? fromGroup.set(m, []).get(m)!).push({ start: q('P580'), end: q('P582') });
  }
  const found = new Set(fromGroup.keys());
  for (let off = 0; off < 1000; off += 500) {
    const s = await wd({ action: 'query', list: 'search', srsearch: `haswbstatement:P463=${group}`, srlimit: '500', sroffset: String(off), srnamespace: '0' });
    for (const x of s.query?.search ?? []) found.add(x.title as string);
    if (!s.continue) break;
  }
  await loadPeople([...found]);
  const out: LineupPerson[] = [];
  let unknownBirth = 0, nonHuman = 0;
  const members: string[] = [];
  for (const q of found) {
    const p = people.get(q);
    if (!p || !p.human) { nonHuman++; continue; }
    const spans = [...(fromGroup.get(q) ?? []), ...(p.p463.get(group) ?? [])];
    const starts = spans.map((s) => s.start).filter((x): x is NonNullable<typeof x> => !!x);
    const ends = spans.map((s) => s.end);
    const open = spans.length === 0 || ends.some((e) => e === null);
    const startPick = starts.length ? [...starts].sort((a, b) => a.date.localeCompare(b.date))[0]! : null;
    const endsKnown = ends.filter((x): x is NonNullable<typeof x> => !!x);
    const endPick = !open && endsKnown.length ? [...endsKnown].sort((a, b) => b.date.localeCompare(a.date))[0]! : null;
    if (!p.birth_date) unknownBirth++;
    members.push(q);
    out.push({
      birth_date: p.birth_date, birth_precision: p.birth_precision, birth_confirmed: p.birth_confirmed,
      joined: startPick?.date ?? null, joined_precision: startPick?.precision ?? null, left: endPick?.date ?? null, left_precision: endPick?.precision ?? null, current: endPick === null,
    });
  }
  return { qid: group, members, people: out, complete: out.length >= 2, unknownBirth, nonHuman };
}
