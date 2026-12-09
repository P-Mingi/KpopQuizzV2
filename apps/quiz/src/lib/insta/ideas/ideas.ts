// INSTA-1 lane C: reads the three allowed feeds and stores new ideas as insta_ideas rows (lane A's store). Counts only in the return value and the log.
import { insertIdeas, logRun } from '../store';

import { FEEDS, parseFeed, pickItems, USER_AGENT } from './feeds';

import type { Db } from '../store';
import type { FetchText, IdeaItem } from './feeds';

export interface IdeasRun {
  /** Items read from each feed, after the age and duplicate filter. */
  read: Record<string, number>;
  /** New rows stored. */
  added: number;
  /** One short code per feed that failed. */
  errors: string[];
}

const MAX_BODY = 1_500_000;
const TIMEOUT_MS = 10_000;

/** Fetches the feeds one after the other (GDELT last, one request per run: its own rule is one every 5 seconds), stores the new links. */
export async function refreshIdeas(db: Db, fetchText: FetchText, now = new Date(), runId = 'ideas'): Promise<IdeasRun> {
  const run: IdeasRun = { read: {}, added: 0, errors: [] };
  const seen = new Set<string>();
  const all: IdeaItem[] = [];
  for (const feed of FEEDS) {
    try {
      const res = await fetchText(feed.url, { headers: { 'User-Agent': USER_AGENT, Accept: feed.kind === 'gdelt' ? 'application/json' : 'application/xml, text/xml, */*' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) { run.errors.push(`${feed.source}:http_${res.status}`); continue; }
      const body = (await res.text()).slice(0, MAX_BODY);
      const items = pickItems(parseFeed(feed.kind, body), now, seen);
      run.read[feed.source] = items.length;
      all.push(...items);
    } catch {
      run.errors.push(`${feed.source}:fetch_failed`);
    }
  }
  try {
    run.added = await insertIdeas(db, all);
  } catch {
    run.errors.push('store:insert_failed');
  }
  await logRun(db, { runId, kind: 'prepare', outcome: run.errors.length > 0 ? 'fail' : 'ok', detail: { step: 'ideas', read: run.read, added: run.added, errors: run.errors } });
  return run;
}
