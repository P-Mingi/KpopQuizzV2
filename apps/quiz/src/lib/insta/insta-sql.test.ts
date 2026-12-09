// INSTA-1 lane A: PGlite proof of docs/pending-migrations/insta/001-insta-core.sql and 002-idol-birth-facts.sql and of their rollbacks.
// Stand-ins for the Supabase roles, storage and public.idols come from the cards harness. Idols and dates below are INVENTED.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it, vi } from 'vitest';

import { BASE, failure, one, rows } from '../cards/sql-harness';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../docs/pending-migrations/insta');
const rd = (f: string): string => readFileSync(path.join(DIR, f), 'utf8');
const F1 = '001-insta-core.sql';
const R1 = '001-insta-core.rollback.sql';
const F2 = '002-idol-birth-facts.sql';
const R2 = '002-idol-birth-facts.rollback.sql';
const EMDASH = String.fromCharCode(0x2014);
const ENDASH = String.fromCharCode(0x2013);

const IDOLS = `create table public.idols (id serial primary key, name text not null);
insert into public.idols (name) values ('Invented One'), ('Invented Two'), ('Invented Three'), ('Invented Four'), ('Invented Five'), ('Invented Six'), ('Invented Seven');`;

async function db(files: string[] = [F1], withIdols = false): Promise<PGlite> {
  const d = new PGlite();
  await d.exec(BASE);
  if (withIdols) await d.exec(IDOLS);
  for (const f of files) await d.exec(rd(f));
  return d;
}

const USER = '00000000-0000-4000-8000-000000000001';
/** An insert of a quiz carousel; extra = 'columns|values'. */
const post = (key: string, extra = ''): string =>
  `insert into public.insta_posts (dedupe_key, post_type, format ${extra ? ', ' + extra.split('|')[0] : ''}) values ('${key}', 'quiz', 'carousel' ${extra ? ', ' + extra.split('|')[1] : ''})`;

describe('files', () => {
  for (const f of [F1, R1, F2, R2]) {
    it(`${f}: one DO block, a header with Verify lines, no dash`, () => {
      const s = rd(f);
      expect(s.match(/^do \$\w+\$/gm)?.length).toBe(1);
      expect(s).toMatch(/^-- Verify:/m);
      expect(s).toMatch(/^-- o1-transaction: single, ONE DO block/m);
      expect(s).not.toMatch(/^\s*(begin|commit);/im);
      expect(s.includes(EMDASH) || s.includes(ENDASH)).toBe(false);
    });
  }
  it('no date literal in the SQL files', () => {
    for (const f of [F1, F2]) expect(rd(f)).not.toMatch(/'(19|20)\d\d-\d\d-\d\d'/);
  });
});

describe('001-insta-core', () => {
  it('creates 6 closed tables with RLS, the default settings and the default calendar', async () => {
    const d = await db();
    expect(await one(d, `select count(*)::int from information_schema.tables where table_schema='public' and table_name like 'insta_%'`)).toBe(6);
    expect(await one(d, `select count(*)::int from pg_class where relname like 'insta_%' and relkind='r' and relrowsecurity`)).toBe(6);
    expect(await one(d, `select count(*)::int from pg_policy where polrelid::regclass::text like 'insta_%'`)).toBe(0);
    expect(await rows(d, `select paused, dry_run, paused_reason from public.insta_settings`)).toEqual([{ paused: true, dry_run: true, paused_reason: 'initial' }]);
    expect(await rows(d, `select count(*) filter (where lane='feed')::int as f, count(*) filter (where lane='story')::int as s from public.insta_slots`)).toEqual([{ f: 7, s: 21 }]);
    expect(await rows(d, `select weekday, post_type from public.insta_slots where lane='feed' order by weekday`)).toEqual(
      ['article', 'quiz', 'kpopdle', 'quiz', 'explainer', 'article', 'quiz'].map((post_type, i) => ({ weekday: i + 1, post_type })));
    expect(await rows(d, `select public, file_size_limit::int as lim from storage.buckets where id='insta-media'`)).toEqual([{ public: false, lim: 15728640 }]);
    expect(await one(d, `select count(*)::int from information_schema.role_table_grants where table_schema='public' and table_name like 'insta_%' and grantee in ('anon','authenticated')`)).toBe(0);
    expect(await one(d, `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'insta_%'`)).toBe(false);
  });

  it('anon and authenticated cannot read or write', async () => {
    const d = await db();
    for (const role of ['anon', 'authenticated']) {
      await d.exec(`set role ${role}`);
      expect(await failure(d, 'select * from public.insta_posts')).toMatch(/permission denied/);
      expect(await failure(d, 'select * from public.insta_settings')).toMatch(/permission denied/);
      expect(await failure(d, `select public.insta_claim_post(1, 'x')`)).toMatch(/permission denied/);
      await d.exec('reset role');
    }
    await d.exec('set role service_role');
    expect(await one(d, 'select count(*)::int from public.insta_settings')).toBe(1);
    await d.exec('reset role');
  });

  it('a second run changes nothing; a partial state stops', async () => {
    const d = await db();
    await d.exec(rd(F1));
    expect(await one(d, 'select count(*)::int from public.insta_slots')).toBe(28);
    const p = new PGlite();
    await p.exec(BASE);
    await p.exec('create table public.insta_log (id int)');
    expect(await failure(p, rd(F1))).toMatch(/already exist, nothing applied/);
    expect(await one(p, `select count(*)::int from information_schema.tables where table_name='insta_posts'`)).toBe(0);
  });

  it('the status enum, the scheduled rule, the debate rule, 5 hashtags and the settings rule', async () => {
    const d = await db();
    for (const s of ['draft', 'to_approve', 'failed', 'rejected']) {
      expect(await failure(d, post(`k-${s}`, `status|'${s}'`))).toBeNull();
    }
    expect(await failure(d, post('k-bad', `status|'approved'`))).toMatch(/check/);
    expect(await failure(d, post('k-sched', `status|'scheduled'`))).toMatch(/insta_posts_scheduled_ok/);
    expect(await failure(d, post('k-sched2', `status, scheduled_at, media_ready, approved_at|'scheduled', now(), true, now()`))).toBeNull();
    expect(await failure(d, `insert into public.insta_posts (dedupe_key, post_type, format) values ('d1', 'debate', 'story')`)).toMatch(/insta_posts_debate_manual/);
    expect(await failure(d, `insert into public.insta_posts (dedupe_key, post_type, format, publish_mode) values ('d2', 'debate', 'story', 'manual')`)).toBeNull();
    expect(await failure(d, post('k-tags', `hashtags|array['a','b','c','d','e','f']`))).toMatch(/check/);
    expect(await failure(d, post('k-tags5', `hashtags|array['a','b','c','d','e']`))).toBeNull();
    expect(await failure(d, post('k-long', `caption|repeat('x', 2201)`))).toMatch(/check/);
    expect(await failure(d, `insert into public.insta_posts (dedupe_key, post_type, format) values ('k-type', 'reel', 'carousel')`)).toMatch(/check/);
    expect(await failure(d, post('k-sched2'))).toMatch(/duplicate key/);
    expect(await failure(d, `update public.insta_settings set auto_types = '{"article":true}'`)).toMatch(/insta_settings_auto_never/);
    expect(await failure(d, `update public.insta_settings set auto_types = '{"birthday":true}'`)).toMatch(/insta_settings_auto_never/);
    expect(await failure(d, `update public.insta_settings set auto_types = '{"quiz":true,"kpopdle":true,"article":false}'`)).toBeNull();
    expect(await failure(d, `insert into public.insta_settings (id) values (2)`)).toMatch(/check/);
  });

  it('one scheduled or published post per lane and time', async () => {
    const d = await db();
    const cols = `status, scheduled_at, media_ready, approved_at`;
    expect(await failure(d, post('a', `${cols}|'scheduled', '2030-01-07 12:00+00', true, now()`))).toBeNull();
    expect(await failure(d, post('b', `${cols}|'scheduled', '2030-01-07 12:00+00', true, now()`))).toMatch(/insta_posts_one_per_slot/);
    expect(await failure(d, post('c', `${cols}|'draft', '2030-01-07 12:00+00', false, null`))).toBeNull();
    expect(await failure(d, `insert into public.insta_posts (dedupe_key, post_type, format, status, scheduled_at, media_ready, approved_at) values ('s', 'kpopdle', 'story', 'scheduled', '2030-01-07 12:00+00', true, now())`)).toBeNull();
  });

  it('a published post keeps its status; published needs api, by hand needs hand; ig_media_id is unique', async () => {
    const d = await db();
    expect(await failure(d, post('p1', `status, published_at|'published', now()`))).toMatch(/insta_posts_published_ok/);
    expect(await failure(d, post('p2', `status, published_at, published_via|'published', now(), 'hand'`))).toMatch(/insta_posts_published_ok/);
    expect(await failure(d, post('p3', `status, published_at, published_via, ig_media_id|'published', now(), 'api', 'm1'`))).toBeNull();
    expect(await failure(d, post('p4', `status, published_at, published_via, ig_media_id|'published', now(), 'api', 'm1'`))).toMatch(/duplicate key/);
    expect(await failure(d, post('p5', `status, published_at, published_via|'published_by_hand', now(), 'api'`))).toMatch(/insta_posts_by_hand_ok/);
    expect(await failure(d, post('p6', `status, published_at, published_via|'published_by_hand', now(), 'hand'`))).toBeNull();
    expect(await failure(d, `update public.insta_posts set status = 'draft' where dedupe_key = 'p3'`)).toMatch(/never changes status/);
    expect(await failure(d, `update public.insta_posts set ig_permalink = 'https://example.test/p/x' where dedupe_key = 'p3'`)).toBeNull();
  });

  it('the claim: one taker at a time, a retake after the stale delay, none when not scheduled', async () => {
    const d = await db();
    await d.exec(post('c1', `status, scheduled_at, media_ready, approved_at|'scheduled', now(), true, now()`));
    await d.exec(post('c2'));
    const id = await one<number>(d, `select id from public.insta_posts where dedupe_key='c1'`);
    const idDraft = await one<number>(d, `select id from public.insta_posts where dedupe_key='c2'`);
    expect(await one(d, `select (public.insta_claim_post(${id}, 'run-a')).claim_token`)).toBe('run-a');
    expect(await one(d, `select (public.insta_claim_post(${id}, 'run-b')).id`)).toBeNull();
    expect(await one(d, `select claim_token from public.insta_posts where id=${id}`)).toBe('run-a');
    expect(await one(d, `select (public.insta_claim_post(${idDraft}, 'run-a')).id`)).toBeNull();
    await d.exec(`update public.insta_posts set claimed_at = now() - interval '21 minutes' where id = ${id}`);
    expect(await one(d, `select (public.insta_claim_post(${id}, 'run-b')).claim_token`)).toBe('run-b');
    expect(await one(d, `select (public.insta_claim_post(${id}, 'run-a', 20)).id`)).toBeNull();
  });

  it('assets: verified needs author, licence and a link; ideas are unique per source link; touch updates updated_at', async () => {
    const d = await db();
    const ins = (cols: string): string => `insert into public.insta_assets (kind, file_path, ${cols.split('|')[0]}) values ('commons', 'a/b.jpg', ${cols.split('|')[1]})`;
    expect(await failure(d, ins(`verified|true`))).toMatch(/insta_assets_verified_ok/);
    expect(await failure(d, ins(`verified, verified_at, author, licence|true, now(), 'Invented Author', 'cc_by'`))).toMatch(/insta_assets_verified_ok/);
    expect(await failure(d, ins(`verified, verified_at, author, licence, source_url|true, now(), 'Invented Author', 'cc_by', 'https://example.test/f'`))).toBeNull();
    expect(await failure(d, `insert into public.insta_assets (kind, file_path, licence) values ('owner_upload', 'o.jpg', 'cc_by')`)).toMatch(/insta_assets_owner_licence/);
    expect(await failure(d, `insert into public.insta_assets (kind, file_path, verified, verified_at, author, licence) values ('owner_upload', 'o.jpg', true, now(), 'Invented Owner', 'owner')`)).toBeNull();
    expect(await failure(d, `insert into public.insta_ideas (source, source_title, source_url) values ('gdelt', 't', 'http://example.test/a')`)).toMatch(/check/);
    expect(await failure(d, `insert into public.insta_ideas (source, source_title, source_url) values ('gdelt', 't', 'https://example.test/a')`)).toBeNull();
    expect(await failure(d, `insert into public.insta_ideas (source, source_title, source_url) values ('gdelt', 't2', 'https://example.test/a')`)).toMatch(/duplicate key/);
    await d.exec(`update public.insta_settings set updated_at = '2000-01-01'`);
    await d.exec(`update public.insta_settings set paused = false`);
    expect(await one(d, `select updated_at > '2020-01-01' from public.insta_settings`)).toBe(true);
  });

  it('the log takes a cost and its kinds are listed', async () => {
    const d = await db();
    expect(await failure(d, `insert into public.insta_log (run_id, kind, outcome, detail, cost_usd) values ('r', 'ai', 'ok', '{}', 0.0042)`)).toBeNull();
    expect(await failure(d, `insert into public.insta_log (run_id, kind, outcome) values ('r', 'other', 'ok')`)).toMatch(/check/);
    expect(await failure(d, `insert into public.insta_log (run_id, kind, outcome, cost_usd) values ('r', 'ai', 'ok', -1)`)).toMatch(/check/);
  });

  it('the rollback drops everything, twice without harm; deleting a post keeps its log line', async () => {
    const d = await db();
    await d.exec(post('z'));
    await d.exec(`insert into public.insta_log (run_id, kind, outcome, post_id) select 'r', 'admin', 'ok', id from public.insta_posts`);
    await d.exec(`delete from public.insta_posts where dedupe_key = 'z'`);
    expect(await one(d, `select count(*)::int from public.insta_log where post_id is null`)).toBe(1);
    await d.exec(rd(R1));
    expect(await one(d, `select count(*)::int from information_schema.tables where table_schema='public' and table_name like 'insta_%'`)).toBe(0);
    expect(await one(d, `select count(*)::int from pg_proc where pronamespace='public'::regnamespace and proname like 'insta_%'`)).toBe(0);
    await d.exec(rd(R1));
    await d.exec(rd(F1));
    expect(await one(d, 'select count(*)::int from public.insta_slots')).toBe(28);
  });
});

describe('002-idol-birth-facts', () => {
  it('stops without public.idols', async () => {
    expect(await failure(await db(), rd(F2))).toMatch(/idols is missing/);
  });

  it('is closed: RLS, no policy, no grant to anon or authenticated, function closed too', async () => {
    const d = await db([F2], true);
    expect(await one(d, `select relrowsecurity from pg_class where relname='idol_birth_facts'`)).toBe(true);
    expect(await one(d, `select count(*)::int from pg_policy where polrelid='public.idol_birth_facts'::regclass`)).toBe(0);
    expect(await one(d, `select count(*)::int from information_schema.role_table_grants where table_name='idol_birth_facts' and grantee in ('anon','authenticated')`)).toBe(0);
    for (const role of ['anon', 'authenticated']) {
      await d.exec(`set role ${role}`);
      expect(await failure(d, 'select * from public.idol_birth_facts')).toMatch(/permission denied/);
      expect(await failure(d, 'select * from public.idol_birthdays_upcoming()')).toMatch(/permission denied/);
      await d.exec('reset role');
    }
    expect(await one(d, `select has_function_privilege('service_role', 'public.idol_birthdays_upcoming(date, integer)', 'execute')`)).toBe(true);
    await d.exec(rd(F2));
  });

  it('keeps the two-source rule in a CHECK', async () => {
    const d = await db([F2], true);
    const base = `insert into public.idol_birth_facts (idol_id, wikidata_qid, wikidata_birth_date, wikidata_precision, musicbrainz_birth_date, musicbrainz_precision, birth_date, status, needs_review)`;
    expect(await failure(d, `${base} values (1, 'Q1', '1995-03-14', 11, '1995-03-14', 11, '1995-03-14', 'verified', false)`)).toBeNull();
    expect(await failure(d, `${base} values (2, 'Q2', '1995-03-14', 11, '1995-03-15', 11, '1995-03-14', 'verified', false)`)).toMatch(/two_sources/);
    expect(await failure(d, `${base} values (3, 'Q3', '1995-03-01', 10, '1995-03-01', 10, '1995-03-01', 'verified', false)`)).toMatch(/two_sources/);
    expect(await failure(d, `${base} values (4, 'Q4', '1995-03-14', 11, null, null, '1995-03-14', 'verified', false)`)).toMatch(/two_sources/);
    expect(await failure(d, `${base} values (5, 'Q5', '1995-03-14', 11, '1995-03-15', 11, null, 'review', true)`)).toBeNull();
    expect(await failure(d, `${base} values (6, 'Q6', null, null, null, null, null, 'verified', false)`)).toMatch(/verified_ok/);
    expect(await failure(d, `insert into public.idol_birth_facts (idol_id, wikidata_qid, birth_date, resolution, status, needs_review) values (6, 'Q6', '1995-03-14', 'owner', 'verified', false)`)).toMatch(/owner_ok|two_sources/);
    expect(await failure(d, `insert into public.idol_birth_facts (idol_id, wikidata_qid, birth_date, resolution, resolved_by, status, needs_review) values (6, 'Q6', '1995-03-14', 'owner', '${USER}', 'verified', false)`)).toBeNull();
    expect(await failure(d, `insert into public.idol_birth_facts (idol_id, wikidata_qid) values (7, 'not-a-qid')`)).toMatch(/check/);
    await d.exec('delete from public.idols where id = 6');
    expect(await one(d, `select count(*)::int from public.idol_birth_facts where idol_id = 6`)).toBe(0);
  });

  it('idol_birthdays_upcoming: adults only, verified, no deceased, no controversy, no review flag, month and day only', async () => {
    const d = await db([F2], true);
    const v = (id: number, date: string, extra = ''): string =>
      `insert into public.idol_birth_facts (idol_id, wikidata_qid, wikidata_birth_date, wikidata_precision, musicbrainz_birth_date, musicbrainz_precision, birth_date, status, needs_review ${extra ? ', ' + extra.split('|')[0] : ''}) values (${id}, 'Q${id}', '${date}', 11, '${date}', 11, '${date}', 'verified', false ${extra ? ', ' + extra.split('|')[1] : ''})`;
    await d.exec(v(1, '1995-03-14'));
    await d.exec(v(2, '2012-03-14'));
    await d.exec(v(3, '1996-03-15', 'deceased|true'));
    await d.exec(v(4, '1997-03-15', 'controversy|true'));
    await d.exec(v(5, '1998-03-16'));
    await d.exec(`insert into public.idol_birth_facts (idol_id, wikidata_qid, wikidata_birth_date, wikidata_precision, musicbrainz_birth_date, musicbrainz_precision, status, needs_review) values (6, 'Q6', '1999-03-14', 11, '1999-03-15', 11, 'review', true)`);
    await d.exec(v(7, '2008-03-16'));
    const r = await rows<{ idol_id: number; month: number; day: number; on_date: string | Date }>(d, `select * from public.idol_birthdays_upcoming('2026-03-13', 5)`);
    expect(r.map((x) => [x.idol_id, x.month, x.day])).toEqual([[1, 3, 14], [5, 3, 16], [7, 3, 16]]);
    expect(Object.keys(r[0]!).sort()).toEqual(['day', 'idol_id', 'month', 'on_date']);
    expect(await rows(d, `select idol_id from public.idol_birthdays_upcoming('2026-03-15', 1)`)).toEqual([]);
    expect((await rows(d, `select idol_id from public.idol_birthdays_upcoming('2026-03-14', 0)`)).length).toBe(1);
    expect(await one(d, `select count(distinct on_date)::int from public.idol_birthdays_upcoming('2026-03-01', 500)`)).toBe(2);
  });

  it('a 29 February birth is celebrated on 28 February of a common year, and on the 29th of a leap year', async () => {
    const d = await db([F2], true);
    await d.exec(`insert into public.idol_birth_facts (idol_id, wikidata_qid, wikidata_birth_date, wikidata_precision, musicbrainz_birth_date, musicbrainz_precision, birth_date, status, needs_review)
      values (1, 'Q1', '1996-02-29', 11, '1996-02-29', 11, '1996-02-29', 'verified', false)`);
    expect((await rows<{ d: string }>(d, `select on_date::text as d from public.idol_birthdays_upcoming('2027-02-27', 3)`)).map((x) => x.d)).toEqual(['2027-02-28']);
    expect((await rows<{ d: string }>(d, `select on_date::text as d from public.idol_birthdays_upcoming('2028-02-27', 3)`)).map((x) => x.d)).toEqual(['2028-02-29']);
  });

  it('the rollback drops the table and the functions, twice without harm', async () => {
    const d = await db([F2], true);
    await d.exec(rd(R2));
    expect(await one(d, `select count(*)::int from information_schema.tables where table_name='idol_birth_facts'`)).toBe(0);
    expect(await one(d, `select count(*)::int from pg_proc where proname in ('idol_birthdays_upcoming','idol_birth_facts_touch')`)).toBe(0);
    await d.exec(rd(R2));
    expect(await one(d, 'select count(*)::int from public.idols')).toBe(7);
  });
});
