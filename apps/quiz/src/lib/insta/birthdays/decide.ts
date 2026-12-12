// INSTA-1 birthdays: the rule, pure. A date passes ONLY when Wikidata and MusicBrainz give the same full (day precision) date.
// Anything else is needs_review with a reason. Wikidata P570 marks a person deceased. Minors are stored (closed table) and flagged, never used.
// An owner arbitration (resolution 'owner', verified) is never overwritten by the import, like entity_overrides.
import { isAdultOn } from './dates';

import type { PartialDate } from './dates';
import type { MbFact } from './musicbrainz';
import type { WdFact } from './wikidata';
import type { IdolBirthFactRow } from '../rows';

export type ReviewReason =
  | 'wikidata_not_found' | 'wikidata_no_date' | 'wikidata_partial' | 'wikidata_conflict'
  | 'musicbrainz_missing' | 'musicbrainz_multiple' | 'musicbrainz_not_found' | 'musicbrainz_not_person' | 'musicbrainz_no_date' | 'musicbrainz_partial'
  | 'musicbrainz_pending' | 'dispute' | 'date_changed';

/** The columns the import writes. `controversy` is never in it (the owner sets it, the import never clears it). */
export interface FactPatch {
  idol_id: number;
  wikidata_qid: string;
  musicbrainz_mbid: string | null;
  wikidata_birth_date: string | null;
  wikidata_precision: 9 | 10 | 11 | null;
  musicbrainz_birth_date: string | null;
  musicbrainz_precision: 9 | 10 | 11 | null;
  deceased: boolean;
  minor_at_check: boolean;
  checked_at: string;
  wikidata_checked_at: string;
  musicbrainz_checked_at: string | null;
  // set unless an owner arbitration is kept:
  birth_date?: string | null;
  status?: 'verified' | 'review';
  needs_review?: boolean;
  review_reason?: string | null;
  resolution?: 'sources';
  resolved_by?: null;
  resolved_at?: null;
}

export interface DecideInput {
  idolId: number;
  qid: string;
  existing: IdolBirthFactRow | null;
  /** undefined: Wikidata did not return the person. */
  wd: WdFact | undefined;
  /** undefined: not looked up this run (no MBID, or skipped). null: looked up, not found. */
  mb: MbFact | null | undefined;
  /** True when a lookup was wanted but the budget of the run ran out. */
  mbPending: boolean;
  nowIso: string;
  today: string;
}

const dayOf = (d: PartialDate | undefined): string | null => (d && d.precision === 11 ? d.date : null);

export function decideFact(i: DecideInput): FactPatch {
  const wdDate = i.wd && i.wd.dates.length === 1 ? i.wd.dates[0] : undefined;
  const mbBirth = i.mb ? i.mb.birth : null;
  const reasons: ReviewReason[] = [];

  if (!i.wd) reasons.push('wikidata_not_found');
  else if (i.wd.dates.length === 0) reasons.push('wikidata_no_date');
  else if (i.wd.dates.length > 1) reasons.push('wikidata_conflict');
  else if (wdDate && wdDate.precision !== 11) reasons.push('wikidata_partial');

  const mbid = i.mb?.mbid ?? i.wd?.mbids[0] ?? i.existing?.musicbrainz_mbid ?? null;
  if (i.wd && i.wd.mbids.length > 1) reasons.push('musicbrainz_multiple');
  else if (i.mbPending) reasons.push('musicbrainz_pending');
  else if (i.mb === null) reasons.push('musicbrainz_not_found');
  else if (i.mb === undefined && !mbid) reasons.push('musicbrainz_missing');
  else if (i.mb) {
    if (i.mb.type !== null && i.mb.type !== 'Person') reasons.push('musicbrainz_not_person');
    else if (!i.mb.birth) reasons.push('musicbrainz_no_date');
    else if (i.mb.birth.precision !== 11) reasons.push('musicbrainz_partial');
  }

  // Values of this run, else the stored ones for a source that was not asked this run.
  const mbDate = i.mb === undefined && !i.mbPending ? (i.existing?.musicbrainz_birth_date ?? null) : (mbBirth?.date ?? null);
  const mbPrec = i.mb === undefined && !i.mbPending ? (i.existing?.musicbrainz_precision ?? null) : (mbBirth?.precision ?? null);
  const wdD = wdDate?.date ?? null;
  const wdP = wdDate?.precision ?? null;

  const wd11 = dayOf(wdDate);
  const mb11 = mbPrec === 11 ? mbDate : null;
  let agreed: string | null = null;
  if (wd11 && mb11 && !reasons.some((r) => r === 'wikidata_conflict' || r === 'musicbrainz_multiple' || r === 'musicbrainz_not_person')) {
    if (wd11 === mb11) agreed = wd11;
    else reasons.push('dispute');
  }

  const ownerKept = i.existing !== null && i.existing.resolution === 'owner' && i.existing.status === 'verified' && i.existing.birth_date !== null;
  const deceased = (i.wd ? i.wd.deceased : (i.existing?.deceased ?? false)) || (i.mb?.type === 'Person' && i.mb.ended);

  // Minor check: the best full date we hold (agreed, else owner's, else Wikidata's, else MusicBrainz's). Unknown = false here, and unusable anyway.
  const refDate = agreed ?? (ownerKept ? i.existing!.birth_date : null) ?? wd11 ?? mb11;
  const minor = refDate !== null && !isAdultOn(refDate, i.today);

  const base = {
    idol_id: i.idolId, wikidata_qid: i.qid, musicbrainz_mbid: mbid,
    wikidata_birth_date: wdD, wikidata_precision: wdP,
    musicbrainz_birth_date: mbDate, musicbrainz_precision: mbPrec,
    deceased, minor_at_check: minor,
    checked_at: i.nowIso, wikidata_checked_at: i.nowIso,
    musicbrainz_checked_at: i.mb !== undefined ? i.nowIso : (i.existing?.musicbrainz_checked_at ?? null),
  };

  if (ownerKept) return base; // the owner's decision stands; only the source columns and the deceased flag move

  // A stored, verified date that the sources no longer agree with: never overwritten silently.
  if (i.existing && i.existing.status === 'verified' && i.existing.birth_date !== null && agreed !== null && agreed !== i.existing.birth_date) reasons.push('date_changed');

  const usable = agreed !== null && !reasons.includes('date_changed');
  return {
    ...base,
    birth_date: usable ? agreed : null,
    status: usable ? 'verified' : 'review',
    needs_review: !usable,
    review_reason: usable ? null : (reasons[0] ?? 'dispute'),
    resolution: 'sources', resolved_by: null, resolved_at: null,
  };
}

export interface Counts {
  /** Idols looked at. */
  considered: number;
  /** Adults whose two sources agree on a full date: the importable ones. */
  agreedAdults: number;
  /** Disagreeing sources. */
  disputes: number;
  deceased: number;
  controversy: number;
  needsReview: number;
  /** Under 18 at the check (agreed or not): stored closed, never used. */
  minors: number;
}

export function emptyCounts(): Counts {
  return { considered: 0, agreedAdults: 0, disputes: 0, deceased: 0, controversy: 0, needsReview: 0, minors: 0 };
}

/** Counts only: no date, no name, no id leaves this function. `controversy` comes from the stored row when there is one. */
export function tally(patches: readonly FactPatch[], controversyById: ReadonlyMap<number, boolean> = new Map(), existingById: ReadonlyMap<number, IdolBirthFactRow> = new Map()): Counts {
  const c = emptyCounts();
  for (const p of patches) {
    c.considered += 1;
    const ex = existingById.get(p.idol_id);
    const status = p.status ?? ex?.status ?? 'review';
    const birth = p.birth_date !== undefined ? p.birth_date : (ex?.birth_date ?? null);
    const reason = p.review_reason !== undefined ? p.review_reason : (ex?.review_reason ?? null);
    const controversy = controversyById.get(p.idol_id) ?? false;
    if (p.deceased) c.deceased += 1;
    if (controversy) c.controversy += 1;
    if (p.minor_at_check) c.minors += 1;
    if (reason === 'dispute') c.disputes += 1;
    if ((p.needs_review ?? ex?.needs_review ?? status === 'review')) c.needsReview += 1;
    if (status === 'verified' && birth !== null && !p.minor_at_check && !p.deceased && !controversy) c.agreedAdults += 1;
  }
  return c;
}
