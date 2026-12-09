// INSTA-1 birthdays: the weekly import. For the idols we hold with a Wikidata QID: ask Wikidata (batches of 40), ask MusicBrainz (1 request per
// second, only for new or changed or unresolved rows, within a budget), decide (decide.ts), write idol_birth_facts (closed table) and log COUNTS.
// Nothing else is written: public.idols is never touched, so no date can reach the public API. Returns counts only: no date, no name.
import { fetchAllRows } from '@/lib/db/fetch-all';

import { decideFact, tally } from './decide';
import { utcDay } from './dates';
import { fetchMusicBrainz } from './musicbrainz';
import { fetchWikidata, isQid, realSleep } from './wikidata';

import type { Counts, FactPatch } from './decide';
import type { MbFact } from './musicbrainz';
import type { FetchLike, Sleep, WdFact } from './wikidata';
import type { IdolBirthFactRow } from '../rows';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ImportOptions {
  fetch: FetchLike;
  sleep?: Sleep;
  now?: Date;
  /** MusicBrainz lookups per run (default 200: about 4 minutes at 1 per second). The rest waits for the next run. */
  maxMb?: number;
  /** Stop starting new work at this epoch ms (the route's time budget). */
  deadline?: number;
  /** Look at these idols only (tests, a manual run). */
  onlyIdolIds?: readonly number[];
}

export interface ImportResult extends Counts {
  mbCalls: number;
  mbDeferred: number;
  wikidataMissing: number;
  errors: string[];
  stoppedEarly: boolean;
}

export interface IdolRef { id: number; qid: string }

export async function listIdolRefs(db: SupabaseClient): Promise<IdolRef[]> {
  const rows = await fetchAllRows<{ id: number; wikidata_qid: string | null }>(() => db.from('idols').select('id, wikidata_qid').not('wikidata_qid', 'is', null).order('id'));
  return rows.filter((r): r is { id: number; wikidata_qid: string } => typeof r.wikidata_qid === 'string' && isQid(r.wikidata_qid)).map((r) => ({ id: r.id, qid: r.wikidata_qid }));
}

export async function listFacts(db: SupabaseClient): Promise<IdolBirthFactRow[]> {
  return fetchAllRows<IdolBirthFactRow>(() => db.from('idol_birth_facts').select('*').order('idol_id'));
}

const NINETY_DAYS = 90 * 24 * 3600 * 1000;

/**
 * Does this row need a MusicBrainz lookup this run? 'must': new, Wikidata date or MBID changed, or not verified yet (without it the row cannot
 * be decided). 'refresh': verified and unchanged but last checked over 90 days ago (skipped, not downgraded, when the budget is spent).
 */
export function needsMbLookup(existing: IdolBirthFactRow | null, wd: WdFact | undefined, now: Date): 'must' | 'refresh' | false {
  if (!wd || wd.mbids.length !== 1) return false;
  if (!existing) return 'must';
  if (existing.musicbrainz_mbid !== wd.mbids[0]) return 'must';
  const d = wd.dates.length === 1 ? wd.dates[0]! : null;
  if (existing.wikidata_birth_date !== (d?.date ?? null)) return 'must';
  if (existing.status !== 'verified') return 'must';
  const last = existing.musicbrainz_checked_at ? Date.parse(existing.musicbrainz_checked_at) : 0;
  return now.getTime() - last > NINETY_DAYS ? 'refresh' : false;
}

export async function runBirthdayImport(db: SupabaseClient, opts: ImportOptions): Promise<ImportResult> {
  const sleep = opts.sleep ?? realSleep;
  const now = opts.now ?? new Date();
  const today = utcDay(now);
  const maxMb = opts.maxMb ?? 200;
  const result: ImportResult = { considered: 0, agreedAdults: 0, disputes: 0, deceased: 0, controversy: 0, needsReview: 0, minors: 0, mbCalls: 0, mbDeferred: 0, wikidataMissing: 0, errors: [], stoppedEarly: false };

  let refs = await listIdolRefs(db);
  if (opts.onlyIdolIds) refs = refs.filter((r) => opts.onlyIdolIds!.includes(r.id));
  const facts = await listFacts(db);
  const existingById = new Map(facts.map((f) => [f.idol_id, f]));

  const wd = new Map<string, WdFact>();
  for (let i = 0; i < refs.length; i += 40) {
    if (opts.deadline && Date.now() > opts.deadline) { result.stoppedEarly = true; refs = refs.slice(0, i); break; }
    try {
      const batch = await fetchWikidata(refs.slice(i, i + 40).map((r) => r.qid), opts.fetch, sleep);
      for (const [k, v] of batch) wd.set(k, v);
    } catch (e) {
      result.errors.push(`wikidata batch ${i / 40}: ${(e as Error).message}`);
      refs = refs.filter((_, j) => j < i || j >= i + 40); // those idols keep their stored row, untouched this week
    }
    await sleep(350);
  }

  const patches: FactPatch[] = [];
  const nowIso = now.toISOString();
  for (const ref of refs) {
    const w = wd.get(ref.qid);
    if (!w) result.wikidataMissing += 1;
    const existing = existingById.get(ref.id) ?? null;
    let mb: MbFact | null | undefined;
    let pending = false;
    const need = needsMbLookup(existing, w, now);
    if (need) {
      if (result.mbCalls >= maxMb || (opts.deadline && Date.now() > opts.deadline)) {
        pending = need === 'must';
        result.mbDeferred += 1;
      } else {
        try {
          mb = await fetchMusicBrainz(w!.mbids[0]!, opts.fetch, sleep);
          result.mbCalls += 1;
        } catch (e) {
          result.errors.push(`musicbrainz: ${(e as Error).message}`);
          pending = need === 'must';
          result.mbDeferred += 1;
        }
      }
    }
    patches.push(decideFact({ idolId: ref.id, qid: ref.qid, existing, wd: w, mb, mbPending: pending, nowIso, today }));
  }

  for (let i = 0; i < patches.length; i += 100) {
    const chunk = patches.slice(i, i + 100);
    const { error } = await db.from('idol_birth_facts').upsert(chunk, { onConflict: 'idol_id' });
    if (error) throw new Error(`idol_birth_facts upsert: ${error.message}`);
  }

  const controversy = new Map(facts.map((f) => [f.idol_id, f.controversy]));
  Object.assign(result, tally(patches, controversy, existingById));
  return result;
}
