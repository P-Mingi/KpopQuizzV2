// INSTA-1 birthdays: the MusicBrainz control. One request per second (MusicBrainz rule), a generic User-Agent, a lookup by MBID only.
import { parseMbDate } from './dates';
import { BIRTHDAYS_USER_AGENT, realSleep } from './wikidata';

import type { PartialDate } from './dates';
import type { FetchLike, Sleep } from './wikidata';

export const MB_GAP_MS = 1100;

export interface MbFact {
  mbid: string;
  /** null when MusicBrainz holds no begin date. */
  birth: PartialDate | null;
  /** 'Person' expected. A Group means the QID pointed at the wrong artist. */
  type: string | null;
  /** life-span.ended on a Person: read as "deceased" (extra caution; never the reverse). */
  ended: boolean;
}

/** null when MusicBrainz answers 404 (unknown id). Retries 503 and 429 up to 3 times; always waits MB_GAP_MS after a call. */
export async function fetchMusicBrainz(mbid: string, f: FetchLike, sleep: Sleep = realSleep): Promise<MbFact | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(mbid)) throw new Error('fetchMusicBrainz: not an MBID');
  const url = `https://musicbrainz.org/ws/2/artist/${mbid}?fmt=json`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await f(url, { headers: { 'User-Agent': BIRTHDAYS_USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    await sleep(MB_GAP_MS);
    if (r.status === 404) return null;
    if (r.status === 503 || r.status === 429) { await sleep(2500); continue; }
    if (!r.ok) throw new Error(`musicbrainz ${r.status}`);
    const j = (await r.json()) as { type?: string | null; 'life-span'?: { begin?: string | null; ended?: boolean | null } };
    return { mbid, birth: parseMbDate(j['life-span']?.begin), type: j.type ?? null, ended: j['life-span']?.ended === true };
  }
  throw new Error('musicbrainz retries exhausted');
}
