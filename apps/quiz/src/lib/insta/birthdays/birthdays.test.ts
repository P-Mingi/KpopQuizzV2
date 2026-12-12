// INSTA-1 lane A: the birthday import on INVENTED fixtures (invented QIDs, MBIDs, idols and dates). No network: fetch is a fake.
// Nothing here is a real person's date. The checks: the two-source rule, deceased, minors, the budget, 1 request per second, a generic
// User-Agent, nothing written to public.idols, counts only in the result.
import { describe, expect, it } from 'vitest';

import { WIKIDATA_FORBIDDEN_PROPS } from '@/lib/verse/allowlist';

import { fakeDb } from '../fake-db';
import { isAdultOn, isIsoDay, parseMbDate, parseWdDate, yearsBefore } from './dates';
import { decideFact, tally } from './decide';
import { needsMbLookup, runBirthdayImport } from './import';
import { MB_GAP_MS } from './musicbrainz';
import { BIRTHDAYS_USER_AGENT, WD_PROPS_USED, buildBirthQuery, parseWdBindings } from './wikidata';

import type { IdolBirthFactRow } from '../rows';
import type { WdFact } from './wikidata';

const NOW = new Date('2026-12-09T10:00:00Z');
const mbid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('dates', () => {
  it('parses Wikidata and MusicBrainz dates with their precision', () => {
    expect(parseWdDate('1990-05-17/p11')).toEqual({ date: '1990-05-17', precision: 11 });
    expect(parseWdDate('1990-05-01/p10')).toEqual({ date: '1990-05-01', precision: 10 });
    expect(parseWdDate('1990-05-17')).toBeNull();
    expect(parseWdDate('1990-02-30/p11')).toBeNull();
    expect(parseMbDate('1990')).toEqual({ date: '1990-01-01', precision: 9 });
    expect(parseMbDate('1990-05')).toEqual({ date: '1990-05-01', precision: 10 });
    expect(parseMbDate('1990-05-17')).toEqual({ date: '1990-05-17', precision: 11 });
    expect(parseMbDate('17 May')).toBeNull();
    expect(parseMbDate(null)).toBeNull();
    expect(isIsoDay('2000-02-29')).toBe(true);
    expect(isIsoDay('2001-02-29')).toBe(false);
  });
  it('18 years: the day itself counts, the day before does not, 29 February clamps to 28', () => {
    expect(isAdultOn('2008-12-09', '2026-12-09')).toBe(true);
    expect(isAdultOn('2008-12-10', '2026-12-09')).toBe(false);
    expect(yearsBefore('2024-02-29', 18)).toBe('2006-02-28');
    expect(isAdultOn('2008-02-29', '2026-02-28')).toBe(false);
    expect(isAdultOn('2008-02-29', '2026-03-01')).toBe(true);
    expect(isAdultOn('nonsense', '2026-12-09')).toBe(false);
  });
});

describe('the Wikidata query', () => {
  it('asks by QID, takes the best-rank P569 with its precision, and requests no forbidden property', () => {
    const q = buildBirthQuery(['Q900001', 'Q900002']);
    expect(q).toContain('VALUES ?person { wd:Q900001 wd:Q900002 }');
    expect(q).toContain('wikibase:BestRank');
    expect(q).toContain('wikibase:timePrecision');
    for (const p of WIKIDATA_FORBIDDEN_PROPS) expect(q).not.toContain(p + ' ');
    for (const p of WIKIDATA_FORBIDDEN_PROPS) expect(q).not.toMatch(new RegExp(`\\b${p}\\b`));
    for (const m of q.matchAll(/\bP\d+\b/g)) expect(WD_PROPS_USED).toContain(m[0]);
  });
  it('refuses anything that is not a QID (no injection into the query)', () => {
    expect(() => buildBirthQuery(['Q1 } DROP'])).toThrow();
    expect(() => buildBirthQuery(['q12'])).toThrow();
  });
  it('the User-Agent is generic and carries no personal address', () => {
    expect(BIRTHDAYS_USER_AGENT).toBe('kpopVerse-birthdays/1.0 (+https://kpopquiz.org)');
    expect(BIRTHDAYS_USER_AGENT).not.toContain('@');
  });
  it('parses bindings: dates with precision, deceased by P570, MBIDs', () => {
    const m = parseWdBindings([
      { person: { value: 'http://www.wikidata.org/entity/Q900001' }, birth_dates: { value: '1990-05-17/p11' }, mbids: { value: mbid(1) }, deaths: { value: '0' } },
      { person: { value: 'http://www.wikidata.org/entity/Q900002' }, birth_dates: { value: '1990-05-17/p11 1990-05-18/p11 1990-05-17/p11' }, mbids: { value: 'junk' }, deaths: { value: '1' } },
    ]);
    expect(m.get('Q900001')).toEqual({ qid: 'Q900001', dates: [{ date: '1990-05-17', precision: 11 }], mbids: [mbid(1)], deceased: false });
    expect(m.get('Q900002')?.dates.length).toBe(2);
    expect(m.get('Q900002')?.mbids).toEqual([]);
    expect(m.get('Q900002')?.deceased).toBe(true);
  });
});

const wdFact = (over: Partial<WdFact> = {}): WdFact => ({ qid: 'Q900001', dates: [{ date: '1990-05-17', precision: 11 }], mbids: [mbid(1)], deceased: false, ...over });
const mbFact = (date: string | null, over: Record<string, unknown> = {}) => ({ mbid: mbid(1), birth: date ? parseMbDate(date) : null, type: 'Person', ended: false, ...over });
const decide = (over: Partial<Parameters<typeof decideFact>[0]> = {}) =>
  decideFact({ idolId: 1, qid: 'Q900001', existing: null, wd: wdFact(), mb: mbFact('1990-05-17'), mbPending: false, nowIso: NOW.toISOString(), today: '2026-12-09', ...over });

describe('decideFact: the two-source rule', () => {
  it('passes only when both give the same full date', () => {
    const p = decide();
    expect(p).toMatchObject({ birth_date: '1990-05-17', status: 'verified', needs_review: false, review_reason: null, minor_at_check: false, deceased: false });
  });
  it('a dispute is needs_review and stores no agreed date', () => {
    const p = decide({ mb: mbFact('1990-05-18') });
    expect(p).toMatchObject({ birth_date: null, status: 'review', needs_review: true, review_reason: 'dispute' });
    expect(p.wikidata_birth_date).toBe('1990-05-17');
  });
  it.each([
    ['wikidata partial', { wd: wdFact({ dates: [{ date: '1990-05-01', precision: 10 }] }) }, 'wikidata_partial'],
    ['wikidata no date', { wd: wdFact({ dates: [] }) }, 'wikidata_no_date'],
    ['wikidata conflict', { wd: wdFact({ dates: [{ date: '1990-05-17', precision: 11 }, { date: '1990-05-18', precision: 11 }] }) }, 'wikidata_conflict'],
    ['wikidata missing', { wd: undefined, mb: undefined }, 'wikidata_not_found'],
    ['no musicbrainz id', { wd: wdFact({ mbids: [] }), mb: undefined }, 'musicbrainz_missing'],
    ['two musicbrainz ids', { wd: wdFact({ mbids: [mbid(1), mbid(2)] }), mb: undefined }, 'musicbrainz_multiple'],
    ['musicbrainz 404', { mb: null }, 'musicbrainz_not_found'],
    ['musicbrainz no date', { mb: mbFact(null) }, 'musicbrainz_no_date'],
    ['musicbrainz partial', { mb: mbFact('1990-05') }, 'musicbrainz_partial'],
    ['musicbrainz a group', { mb: mbFact('1990-05-17', { type: 'Group' }) }, 'musicbrainz_not_person'],
    ['musicbrainz pending', { mb: undefined, mbPending: true }, 'musicbrainz_pending'],
  ] as const)('%s is needs_review (%s)', (_n, over, reason) => {
    const p = decide(over as Partial<Parameters<typeof decideFact>[0]>);
    expect(p).toMatchObject({ birth_date: null, status: 'review', needs_review: true, review_reason: reason });
  });
  it('Wikidata P570 marks deceased; a MusicBrainz ended person does too (never the reverse)', () => {
    expect(decide({ wd: wdFact({ deceased: true }) }).deceased).toBe(true);
    expect(decide({ mb: mbFact('1990-05-17', { ended: true }) }).deceased).toBe(true);
    expect(decide({ mb: mbFact('1990-05-17', { type: 'Group', ended: true }) }).deceased).toBe(false);
  });
  it('a minor is stored and flagged, an adult is not', () => {
    const minor = decide({ wd: wdFact({ dates: [{ date: '2012-02-03', precision: 11 }] }), mb: mbFact('2012-02-03') });
    expect(minor).toMatchObject({ birth_date: '2012-02-03', minor_at_check: true, status: 'verified' });
    const turning18 = decide({ wd: wdFact({ dates: [{ date: '2008-12-09', precision: 11 }] }), mb: mbFact('2008-12-09') });
    expect(turning18.minor_at_check).toBe(false);
  });
  it('a disputed minor is still flagged minor (by the Wikidata date)', () => {
    const p = decide({ wd: wdFact({ dates: [{ date: '2012-02-03', precision: 11 }] }), mb: mbFact('2012-02-04') });
    expect(p).toMatchObject({ status: 'review', minor_at_check: true });
  });
  it('never overwrites a stored verified date: a changed agreement goes to review', () => {
    const existing = { idol_id: 1, status: 'verified', birth_date: '1990-05-17', resolution: 'sources', needs_review: false } as IdolBirthFactRow;
    const p = decide({ existing, wd: wdFact({ dates: [{ date: '1991-01-02', precision: 11 }] }), mb: mbFact('1991-01-02') });
    expect(p).toMatchObject({ birth_date: null, status: 'review', review_reason: 'date_changed' });
  });
  it("keeps the owner's arbitration whatever the sources say, and never writes controversy", () => {
    const existing = { idol_id: 1, status: 'verified', birth_date: '1990-05-17', resolution: 'owner', needs_review: false, deceased: false } as IdolBirthFactRow;
    const p = decide({ existing, mb: mbFact('1990-05-18') });
    expect(p.birth_date).toBeUndefined();
    expect(p.status).toBeUndefined();
    expect(p.resolution).toBeUndefined();
    expect(Object.keys(p)).not.toContain('controversy');
    expect('controversy' in decide()).toBe(false);
  });
});

describe('needsMbLookup', () => {
  const row = (over: Partial<IdolBirthFactRow> = {}): IdolBirthFactRow => ({
    idol_id: 1, status: 'verified', musicbrainz_mbid: mbid(1), wikidata_birth_date: '1990-05-17', musicbrainz_checked_at: NOW.toISOString(), ...over,
  } as IdolBirthFactRow);
  it('new, changed or unresolved rows must be looked up; fresh verified rows are not; old verified rows are refreshed', () => {
    expect(needsMbLookup(null, wdFact(), NOW)).toBe('must');
    expect(needsMbLookup(row(), wdFact(), NOW)).toBe(false);
    expect(needsMbLookup(row({ status: 'review' }), wdFact(), NOW)).toBe('must');
    expect(needsMbLookup(row({ wikidata_birth_date: '1990-05-18' }), wdFact(), NOW)).toBe('must');
    expect(needsMbLookup(row({ musicbrainz_checked_at: '2026-01-01T00:00:00Z' }), wdFact(), NOW)).toBe('refresh');
    expect(needsMbLookup(row(), wdFact({ mbids: [] }), NOW)).toBe(false);
    expect(needsMbLookup(row(), undefined, NOW)).toBe(false);
  });
});

// ---------- the whole import, on a fake database and a fake network ----------

interface Person { qid: string; wd: string | null; wdPrec?: number; mb: string | null; mbType?: string; dead?: boolean; noMbid?: boolean; wdTwo?: string; mb404?: boolean; notInWd?: boolean }
const PEOPLE: Record<number, Person> = {
  1: { qid: 'Q900001', wd: '1990-05-17', mb: '1990-05-17' },              // agreed adult
  2: { qid: 'Q900002', wd: '1991-06-18', mb: '1991-06-19' },              // dispute
  3: { qid: 'Q900003', wd: '1992-07-19', mb: '1992-07-19', dead: true },  // agreed, deceased
  4: { qid: 'Q900004', wd: '2012-02-03', mb: '2012-02-03' },              // agreed minor
  5: { qid: 'Q900005', wd: '1993-08-20', wdPrec: 10, mb: '1993-08-20' },  // partial on Wikidata
  6: { qid: 'Q900006', wd: '1994-09-21', mb: null, noMbid: true },        // no MusicBrainz id
  7: { qid: 'Q900007', wd: '1995-10-22', wdTwo: '1995-10-23', mb: '1995-10-22' }, // Wikidata conflict
  8: { qid: 'Q900008', wd: '1996-11-23', mb: null, mb404: true },         // MusicBrainz 404
  9: { qid: 'Q900009', wd: '1997-12-24', mb: '1997-12-24', mbType: 'Group' }, // wrong artist
  10: { qid: 'Q900010', wd: null, mb: null, notInWd: true },              // not returned by Wikidata
};

function network() {
  const calls: Array<{ url: string; ua: string | undefined }> = [];
  const sleeps: number[] = [];
  const byQid = new Map(Object.entries(PEOPLE).map(([i, p]) => [p.qid, { i: Number(i), p }]));
  const byMbid = new Map(Object.entries(PEOPLE).map(([i, p]) => [mbid(Number(i)), p]));
  const fetchFn = async (url: string, init?: { headers?: Record<string, string> }): Promise<Response> => {
    calls.push({ url, ua: init?.headers?.['User-Agent'] });
    if (url.startsWith('https://query.wikidata.org/sparql')) {
      const q = decodeURIComponent(url.split('query=')[1]!);
      const qids = [...q.matchAll(/wd:(Q\d+)/g)].map((m) => m[1]!);
      const bindings = qids.flatMap((qid) => {
        const e = byQid.get(qid);
        if (!e || e.p.notInWd) return [];
        const p = e.p;
        const d = p.wd ? [`${p.wd}/p${p.wdPrec ?? 11}`, ...(p.wdTwo ? [`${p.wdTwo}/p11`] : [])].join(' ') : '';
        return [{ person: { value: `http://www.wikidata.org/entity/${qid}` }, birth_dates: { value: d }, mbids: { value: p.noMbid || p.notInWd ? '' : mbid(e.i) }, deaths: { value: p.dead ? '1' : '0' } }];
      });
      return new Response(JSON.stringify({ results: { bindings } }), { status: 200 });
    }
    const m = /^https:\/\/musicbrainz\.org\/ws\/2\/artist\/([0-9a-f-]+)\?fmt=json$/.exec(url);
    if (!m) return new Response('nope', { status: 500 });
    const p = byMbid.get(m[1]!);
    if (!p || p.mb404) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify({ type: p.mbType ?? 'Person', 'life-span': { begin: p.mb, ended: false } }), { status: 200 });
  };
  return { calls, sleeps, fetchFn, sleep: async (ms: number) => { sleeps.push(ms); } };
}

const idolsTable = () => Object.keys(PEOPLE).map((i) => ({ id: Number(i), wikidata_qid: PEOPLE[Number(i)]!.qid })).concat([{ id: 99, wikidata_qid: null as unknown as string }]);

describe('runBirthdayImport', () => {
  it('imports, applies the rule, writes only idol_birth_facts and returns counts only', async () => {
    const db = fakeDb({ idols: idolsTable(), idol_birth_facts: [] });
    const net = network();
    const r = await runBirthdayImport(db.client, { fetch: net.fetchFn, sleep: net.sleep, now: NOW });
    expect(db.writes.every((w) => w.table === 'idol_birth_facts')).toBe(true);
    expect(db.tables.idols).toEqual(idolsTable());
    expect(r).toMatchObject({ considered: 10, agreedAdults: 1, disputes: 1, deceased: 1, controversy: 0, minors: 1, needsReview: 7, wikidataMissing: 1, errors: [] });
    expect(r.mbCalls).toBe(8); // idols 1,2,3,4,5,7,8,9 have exactly one MusicBrainz id
    expect(JSON.stringify(r)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(JSON.stringify(r)).not.toMatch(/Q9000/);
    // stored rows: agreed ones carry the date, the others none
    const by = (id: number) => db.tables.idol_birth_facts!.find((x) => x.idol_id === id)!;
    expect(by(1)).toMatchObject({ status: 'verified', birth_date: '1990-05-17' });
    expect(by(2)).toMatchObject({ status: 'review', birth_date: null, review_reason: 'dispute' });
    expect(by(3)).toMatchObject({ deceased: true, status: 'verified' });
    expect(by(4)).toMatchObject({ minor_at_check: true });
    expect(by(5)).toMatchObject({ review_reason: 'wikidata_partial' });
    expect(by(6)).toMatchObject({ review_reason: 'musicbrainz_missing' });
    expect(by(7)).toMatchObject({ review_reason: 'wikidata_conflict' });
    expect(by(8)).toMatchObject({ review_reason: 'musicbrainz_not_found' });
    expect(by(9)).toMatchObject({ review_reason: 'musicbrainz_not_person' });
    expect(by(10)).toMatchObject({ review_reason: 'wikidata_not_found' });
    expect(db.tables.idol_birth_facts!.some((x) => x.idol_id === 99)).toBe(false);
  });

  it('asks MusicBrainz once per second at most, with the generic User-Agent, by MBID only', async () => {
    const db = fakeDb({ idols: idolsTable(), idol_birth_facts: [] });
    const net = network();
    await runBirthdayImport(db.client, { fetch: net.fetchFn, sleep: net.sleep, now: NOW });
    const mb = net.calls.filter((c) => c.url.includes('musicbrainz.org'));
    expect(mb.length).toBe(8);
    expect(net.sleeps.filter((ms) => ms === MB_GAP_MS).length).toBe(8);
    expect(MB_GAP_MS).toBeGreaterThanOrEqual(1000);
    for (const c of net.calls) expect(c.ua).toBe('kpopVerse-birthdays/1.0 (+https://kpopquiz.org)');
    for (const c of mb) expect(c.url).toMatch(/\/ws\/2\/artist\/[0-9a-f-]{36}\?fmt=json$/);
    // Wikidata: one batch of 10, the whole list in one query
    expect(net.calls.filter((c) => c.url.includes('wikidata.org')).length).toBe(1);
  });

  it('a second run asks MusicBrainz only for the rows still unresolved, keeps the controversy flag, and keeps an owner arbitration', async () => {
    const db = fakeDb({ idols: idolsTable(), idol_birth_facts: [] });
    await runBirthdayImport(db.client, { fetch: network().fetchFn, sleep: async () => undefined, now: NOW });
    const rows = db.tables.idol_birth_facts!;
    rows.find((x) => x.idol_id === 1)!.controversy = true;
    Object.assign(rows.find((x) => x.idol_id === 2)!, { resolution: 'owner', resolved_by: 'u', birth_date: '1991-06-18', status: 'verified', needs_review: false });
    const net = network();
    const r = await runBirthdayImport(db.client, { fetch: net.fetchFn, sleep: net.sleep, now: new Date(NOW.getTime() + 7 * 86400_000) });
    // verified rows 1, 3, 4 and owner row 2 are fresh: no lookup. Unresolved with one MBID: 5, 7, 8, 9
    expect(r.mbCalls).toBe(4);
    expect(rows.find((x) => x.idol_id === 1)).toMatchObject({ controversy: true, status: 'verified' });
    expect(rows.find((x) => x.idol_id === 2)).toMatchObject({ resolution: 'owner', status: 'verified', birth_date: '1991-06-18' });
    expect(r.controversy).toBe(1);
    expect(r.agreedAdults).toBe(1); // only idol 2, the owner's arbitration (1 is controversial, 3 deceased, 4 a minor)
  });

  it('stops asking MusicBrainz at the budget and says so; those rows are pending, not disputed', async () => {
    const db = fakeDb({ idols: idolsTable(), idol_birth_facts: [] });
    const net = network();
    const r = await runBirthdayImport(db.client, { fetch: net.fetchFn, sleep: net.sleep, now: NOW, maxMb: 3 });
    expect(r.mbCalls).toBe(3);
    expect(r.mbDeferred).toBe(5);
    expect(db.tables.idol_birth_facts!.filter((x) => x.review_reason === 'musicbrainz_pending').length).toBe(3);
    expect(r.disputes).toBeLessThanOrEqual(1);
  });

  it('a failed Wikidata batch leaves those idols untouched and reports it', async () => {
    const db = fakeDb({ idols: idolsTable(), idol_birth_facts: [] });
    const r = await runBirthdayImport(db.client, { fetch: async () => new Response('no', { status: 400 }), sleep: async () => undefined, now: NOW });
    expect(r.errors.length).toBe(1);
    expect(r.considered).toBe(0);
    expect(db.writes.length).toBe(0);
  });

  it('tally prints no identifier or date', () => {
    const c = tally([decide(), decide({ idolId: 2, mb: mbFact('1990-05-18') })]);
    expect(Object.keys(c).sort()).toEqual(['agreedAdults', 'considered', 'controversy', 'deceased', 'disputes', 'minors', 'needsReview']);
    expect(c).toMatchObject({ considered: 2, agreedAdults: 1, disputes: 1, needsReview: 1 });
  });
});
