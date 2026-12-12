/**
 * INSTA-1 lane A: a dry run of the birthday import. Given a file of Wikidata QIDs (whitespace or one per line), it asks Wikidata and
 * MusicBrainz (1 request per second) and prints COUNTS ONLY: adults with two-source agreement, disputes, deceased, controversy (always 0 here:
 * it is an owner flag stored in the database), needs_review, minors. It reads no database and writes nothing. It never prints, logs or writes a
 * date or a name-date pair, nor a QID.
 *
 * Run (from apps/quiz):  ../../node_modules/.bin/tsx scripts/insta/birthdays-dry-run.mts <qids-file>
 */
import { readFileSync } from 'node:fs';

import { decideFact, tally } from '../../src/lib/insta/birthdays/decide.ts';
import { utcDay } from '../../src/lib/insta/birthdays/dates.ts';
import { fetchMusicBrainz } from '../../src/lib/insta/birthdays/musicbrainz.ts';
import { fetchWikidata, isQid } from '../../src/lib/insta/birthdays/wikidata.ts';

import type { FactPatch } from '../../src/lib/insta/birthdays/decide.ts';
import type { MbFact } from '../../src/lib/insta/birthdays/musicbrainz.ts';
import type { WdFact } from '../../src/lib/insta/birthdays/wikidata.ts';

const file = process.argv[2];
if (!file) {
  console.error('usage: birthdays-dry-run.mts <qids-file>');
  process.exit(2);
}
const qids = [...new Set(readFileSync(file, 'utf8').split(/\s+/).filter(isQid))];
const f = (url: string, init?: Parameters<typeof fetch>[1]): Promise<Response> => fetch(url, init);
const now = new Date();

const wd = new Map<string, WdFact>();
let wdErrors = 0;
for (let i = 0; i < qids.length; i += 40) {
  try {
    for (const [k, v] of await fetchWikidata(qids.slice(i, i + 40), f)) wd.set(k, v);
  } catch {
    wdErrors += 1;
  }
  await new Promise((r) => setTimeout(r, 400));
}

const patches: FactPatch[] = [];
let mbCalls = 0, mbErrors = 0, noMbid = 0, notInWikidata = 0;
for (const [idx, qid] of qids.entries()) {
  const w = wd.get(qid);
  if (!w) notInWikidata += 1;
  let mb: MbFact | null | undefined;
  if (w && w.mbids.length === 1) {
    try { mb = await fetchMusicBrainz(w.mbids[0]!, f); mbCalls += 1; } catch { mbErrors += 1; }
  } else if (w) noMbid += 1;
  patches.push(decideFact({ idolId: idx + 1, qid, existing: null, wd: w, mb, mbPending: false, nowIso: now.toISOString(), today: utcDay(now) }));
}

const c = tally(patches);
console.log(JSON.stringify({
  asked: qids.length, wikidataBatchErrors: wdErrors, notFoundInWikidata: notInWikidata, withoutMusicBrainzId: noMbid, musicBrainzCalls: mbCalls, musicBrainzErrors: mbErrors,
  adultsWithTwoSourceAgreement: c.agreedAdults, disputes: c.disputes, deceased: c.deceased, controversy: c.controversy, needsReview: c.needsReview, minors: c.minors,
  note: 'counts only; controversy is an owner flag in the database, so 0 here',
}, null, 2));
