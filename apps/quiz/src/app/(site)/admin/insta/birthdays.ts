// INSTA-1 lane C: what the Anniversaires page reads. The CLOSED table idol_birth_facts is read here (service role), and every date is turned into a day-and-month label
// on the server: no full date, no year and no age ever leaves this file. People under 18 are counted, never named.
import { dayMonthFr } from '@/components/admin/insta/labels';
import { isoDay } from '@/components/admin/insta/week';

import type { Db } from '@/lib/insta/store';

export interface UpcomingBirthday { readonly idolId: number; readonly name: string; readonly group: string; readonly label: string; readonly inDays: number }
export interface FlagRow { readonly idolId: number; readonly name: string; readonly group: string; readonly flags: string[]; readonly reason: string | null; readonly controversy: boolean }
export interface DisputeRow {
  readonly idolId: number;
  readonly name: string;
  readonly group: string;
  readonly wikidata: string | null;
  readonly musicbrainz: string | null;
  readonly sameDay: boolean;
  readonly canWikidata: boolean;
  readonly canMusicbrainz: boolean;
}
export interface BirthdayView {
  readonly ready: boolean;
  readonly upcoming: UpcomingBirthday[];
  readonly flags: FlagRow[];
  readonly disputes: DisputeRow[];
  readonly counts: { total: number; verified: number; review: number; minors: number; deceased: number; controversy: number };
}

const REASON_FR: Readonly<Record<string, string>> = {
  wikidata_not_found: 'introuvable sur Wikidata',
  wikidata_no_date: 'pas de date sur Wikidata',
  wikidata_conflict: 'plusieurs dates sur Wikidata',
  wikidata_partial: 'date Wikidata incomplète',
  musicbrainz_multiple: 'plusieurs fiches MusicBrainz',
  musicbrainz_pending: 'MusicBrainz pas encore interrogé',
  musicbrainz_not_found: 'introuvable sur MusicBrainz',
  musicbrainz_missing: 'pas de fiche MusicBrainz',
  musicbrainz_not_person: 'la fiche MusicBrainz n\'est pas une personne',
  musicbrainz_no_date: 'pas de date sur MusicBrainz',
  musicbrainz_partial: 'date MusicBrainz incomplète',
  dispute: 'les deux sources ne donnent pas la même date',
  date_changed: 'l\'accord des sources a changé',
};
export const reasonFr = (code: string | null): string | null => (code === null ? null : (REASON_FR[code] ?? 'à revoir'));

/** "2000-05-17" gives "17 mai": the year is dropped here, on the server. */
const labelOf = (d: string | null): string | null => {
  const m = d ? /^\d{4}-(\d{2})-(\d{2})/.exec(d) : null;
  return m ? dayMonthFr(Number(m[1]), Number(m[2])) : null;
};

interface FactRow {
  idol_id: number; status: string; deceased: boolean; controversy: boolean; needs_review: boolean; review_reason: string | null; minor_at_check: boolean;
  wikidata_birth_date: string | null; wikidata_precision: number | null; musicbrainz_birth_date: string | null; musicbrainz_precision: number | null;
}

export async function loadBirthdays(db: Db, now: Date): Promise<BirthdayView> {
  const empty: BirthdayView = { ready: false, upcoming: [], flags: [], disputes: [], counts: { total: 0, verified: 0, review: 0, minors: 0, deceased: 0, controversy: 0 } };
  const facts = await db
    .from('idol_birth_facts')
    .select('idol_id, status, deceased, controversy, needs_review, review_reason, minor_at_check, wikidata_birth_date, wikidata_precision, musicbrainz_birth_date, musicbrainz_precision')
    .order('idol_id')
    .limit(1000);
  if (facts.error) return empty;
  const rows = (facts.data ?? []) as FactRow[];

  const up = await db.rpc('idol_birthdays_upcoming', { p_from: isoDay(now), p_days: 14 });
  const upRows = (up.error ? [] : (up.data ?? [])) as Array<{ idol_id: number; month: number; day: number; on_date: string }>;

  const attention = rows.filter((r) => !r.minor_at_check && (r.needs_review || r.deceased || r.controversy));
  const ids = [...new Set([...upRows.map((r) => r.idol_id), ...attention.map((r) => r.idol_id)])];
  const names = new Map<number, { name: string; group: string }>();
  if (ids.length > 0) {
    const idols = await db.from('idols').select('id, name, groups(name)').in('id', ids);
    for (const i of (idols.data ?? []) as unknown as Array<{ id: number; name: string; groups: { name: string } | { name: string }[] | null }>) {
      const g = Array.isArray(i.groups) ? i.groups[0] : i.groups;
      names.set(i.id, { name: i.name, group: g?.name ?? '' });
    }
  }
  const who = (id: number): { name: string; group: string } => names.get(id) ?? { name: `idol ${id}`, group: '' };

  const today = Date.parse(`${isoDay(now)}T00:00:00Z`);
  const upcoming = upRows.map((r) => ({ idolId: r.idol_id, ...who(r.idol_id), label: dayMonthFr(r.month, r.day), inDays: Math.round((Date.parse(`${r.on_date}T00:00:00Z`) - today) / 86_400_000) }));

  const flags = attention.map((r) => ({
    idolId: r.idol_id, ...who(r.idol_id), controversy: r.controversy, reason: reasonFr(r.review_reason),
    flags: [r.deceased ? 'décédé' : '', r.controversy ? 'controverse' : '', r.needs_review ? 'à vérifier' : ''].filter(Boolean),
  }));

  const disputes = attention
    .filter((r) => !r.deceased && r.wikidata_birth_date !== null && r.musicbrainz_birth_date !== null && r.wikidata_birth_date !== r.musicbrainz_birth_date)
    .map((r) => ({
      idolId: r.idol_id, ...who(r.idol_id), wikidata: labelOf(r.wikidata_birth_date), musicbrainz: labelOf(r.musicbrainz_birth_date),
      sameDay: labelOf(r.wikidata_birth_date) === labelOf(r.musicbrainz_birth_date), canWikidata: r.wikidata_precision === 11, canMusicbrainz: r.musicbrainz_precision === 11,
    }));

  return {
    ready: true, upcoming, flags, disputes,
    counts: {
      total: rows.length, verified: rows.filter((r) => r.status === 'verified').length, review: rows.filter((r) => r.needs_review && !r.minor_at_check).length,
      minors: rows.filter((r) => r.minor_at_check).length, deceased: rows.filter((r) => r.deceased).length, controversy: rows.filter((r) => r.controversy).length,
    },
  };
}
