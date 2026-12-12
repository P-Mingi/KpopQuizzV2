// INSTA-1 birthdays: the Wikidata side. The query is the one of B1-DATASET.md section 3, with the person chosen by QID (the idols we hold)
// instead of by K-pop group membership: same best-rank P569 with its time precision ("<date>/p<precision>"), one row per person.
// Properties used: P31 (human), P569 (birth), P570 (death, read as a yes or no only, never stored as a date), P434 (MusicBrainz id).
// None of the personal-life properties of lib/verse/allowlist.ts WIKIDATA_FORBIDDEN_PROPS is ever requested (a test checks it).
import { parseWdDate } from './dates';

import type { PartialDate } from './dates';

export const WIKIDATA_ENDPOINT = 'https://query.wikidata.org/sparql';
/** Generic, no personal address (owner rule). */
export const BIRTHDAYS_USER_AGENT = 'kpopVerse-birthdays/1.0 (+https://kpopquiz.org)';
export const WD_PROPS_USED = ['P31', 'P569', 'P570', 'P434'] as const;

export type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<Response>;
export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export interface WdFact {
  qid: string;
  /** Distinct best-rank birth dates Wikidata gives (more than one = a conflict). */
  dates: PartialDate[];
  /** P570 present: the person has died. */
  deceased: boolean;
  /** P434 values. */
  mbids: string[];
}

export const isQid = (s: string): boolean => /^Q[1-9][0-9]{0,11}$/.test(s);

export function buildBirthQuery(qids: readonly string[]): string {
  const bad = qids.find((q) => !isQid(q));
  if (bad !== undefined) throw new Error('buildBirthQuery: not a QID');
  return `SELECT ?person
       (GROUP_CONCAT(DISTINCT ?d; separator=" ") AS ?birth_dates)
       (GROUP_CONCAT(DISTINCT ?mb; separator=" ") AS ?mbids)
       (COUNT(DISTINCT ?died) AS ?deaths)
WHERE {
  VALUES ?person { ${qids.map((q) => `wd:${q}`).join(' ')} }
  ?person wdt:P31 wd:Q5 .
  OPTIONAL { ?person p:P569 ?st . ?st a wikibase:BestRank ; psv:P569 ?v .
             ?v wikibase:timeValue ?t ; wikibase:timePrecision ?p .
             BIND(CONCAT(SUBSTR(STR(?t), 1, 10), "/p", STR(?p)) AS ?d) }
  OPTIONAL { ?person wdt:P570 ?died }
  OPTIONAL { ?person wdt:P434 ?mb }
}
GROUP BY ?person`;
}

type Binding = Record<string, { value: string } | undefined>;

export function parseWdBindings(bindings: readonly Binding[]): Map<string, WdFact> {
  const out = new Map<string, WdFact>();
  for (const b of bindings) {
    const qid = /\/entity\/(Q[0-9]+)$/.exec(b.person?.value ?? '')?.[1];
    if (!qid) continue;
    const dates: PartialDate[] = [];
    for (const tok of (b.birth_dates?.value ?? '').split(' ').filter(Boolean)) {
      const d = parseWdDate(tok);
      if (d && !dates.some((x) => x.date === d.date && x.precision === d.precision)) dates.push(d);
    }
    const mbids = (b.mbids?.value ?? '').split(' ').filter((m) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(m));
    out.set(qid, { qid, dates, mbids, deceased: Number(b.deaths?.value ?? '0') > 0 });
  }
  return out;
}

/** One batch of QIDs (40 or fewer). Retries a 429 or 5xx twice, 2 s apart. */
export async function fetchWikidata(qids: readonly string[], f: FetchLike, sleep: Sleep = realSleep): Promise<Map<string, WdFact>> {
  const url = `${WIKIDATA_ENDPOINT}?format=json&query=${encodeURIComponent(buildBirthQuery(qids))}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await f(url, { headers: { 'User-Agent': BIRTHDAYS_USER_AGENT, Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(30_000) });
    if (r.status === 429 || r.status >= 500) { await sleep(2000); continue; }
    if (!r.ok) throw new Error(`wikidata ${r.status}`);
    const json = (await r.json()) as { results?: { bindings?: Binding[] } };
    return parseWdBindings(json.results?.bindings ?? []);
  }
  throw new Error('wikidata retries exhausted');
}
