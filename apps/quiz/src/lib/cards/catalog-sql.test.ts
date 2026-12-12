// Bunnyverse Cards, lane DATA: pglite proof of docs/pending-migrations/cards/101 (the bucket file 100 is gone: 003 creates the bucket, review 1
// finding 15). The real schema files 001 to 003 are run, then
// 101-catalog.sql on fixture groups and idols rows, and the rules of the brief are checked: adult rule (decision 17), group line (18),
// contiguous numbers in the order of decision 2, 4 cards per subject, the Verify notices, idempotence, the rollback.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { vi, beforeAll, describe, expect, it } from 'vitest';

// pglite runs every SQL file per test: slow under a full suite on a busy machine (the dle pglite proofs do the same).
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

import { CARDS_SQL, freshCardsDb, one, readCardsSql, rows } from './sql-harness';

import type { PGlite } from '@electric-sql/pglite';

const FIXTURE = `
create table public.groups (id serial primary key, name text not null unique, slug text not null unique, inception_date date);
create table public.idols (
  id serial primary key, group_id integer not null references public.groups(id), name text not null, birth_date date,
  wikidata_qid text, active boolean not null default true, ord integer not null default 0);

-- a soloist, adult (own group row, one idol)
insert into public.groups (name, slug, inception_date) values ('IU', 'iu', '2008-09-18');
insert into public.idols (group_id, name, birth_date, wikidata_qid) values (currentval_g('iu'), 'IU', current_date - interval '30 years', 'Q1');
-- a member of another group: the person's own group row has no idol, the idol sits in BLACKPINK (not a subject)
insert into public.groups (name, slug, inception_date) values ('BLACKPINK', 'blackpink', '2016-08-08');
insert into public.groups (name, slug, inception_date) values ('Jennie', 'jennie', '2018-11-12');
insert into public.idols (group_id, name, birth_date) values (currentval_g('blackpink'), 'Jennie', current_date - interval '29 years');
insert into public.idols (group_id, name, birth_date) values (currentval_g('blackpink'), 'Lisa', current_date - interval '29 years');
-- exactly 18 years old today: in; one day younger: out
insert into public.groups (name, slug, inception_date) values ('Jimin', 'jimin', '2013-06-13');
insert into public.idols (group_id, name, birth_date) values (currentval_g('jimin'), 'Jimin', current_date - interval '18 years');
insert into public.groups (name, slug, inception_date) values ('Rose', 'rose', '2016-08-08');
insert into public.idols (group_id, name, birth_date) values (currentval_g('rose'), 'Rose', current_date - interval '18 years' + interval '1 day');
-- a soloist with a groups row and no idols row
insert into public.groups (name, slug, inception_date) values ('PSY', 'psy', '2001-01-01');
-- a group of adults, in; a group with one minor, out; a group with one unknown birth date, out; a group with no member, out
insert into public.groups (name, slug, inception_date) values ('BTOB', 'btob', '2012-03-21');
insert into public.idols (group_id, name, birth_date, ord) values
  (currentval_g('btob'), 'Eunkwang', current_date - interval '33 years', 1), (currentval_g('btob'), 'Minhyuk', current_date - interval '32 years', 2);
insert into public.idols (group_id, name, birth_date, ord, active) values (currentval_g('btob'), 'Gone Member', null, 3, false);
insert into public.groups (name, slug, inception_date) values ('ILLIT', 'illit', '2024-03-25');
insert into public.idols (group_id, name, birth_date) values
  (currentval_g('illit'), 'Adult One', current_date - interval '22 years'), (currentval_g('illit'), 'Minor One', current_date - interval '16 years');
insert into public.groups (name, slug, inception_date) values ('TWS', 'tws', '2024-01-22');
insert into public.idols (group_id, name, birth_date) values (currentval_g('tws'), 'Known', current_date - interval '21 years'), (currentval_g('tws'), 'Unknown', null);
insert into public.groups (name, slug, inception_date) values ('AKMU', 'akmu', '2014-04-07');
-- a member of MAMAMOO (a section after IU in A to Z)
insert into public.groups (name, slug, inception_date) values ('MAMAMOO', 'mamamoo', '2014-06-19');
insert into public.groups (name, slug, inception_date) values ('Hwasa', 'hwasa', '2019-07-29');
insert into public.idols (group_id, name, birth_date) values (currentval_g('mamamoo'), 'Hwasa', current_date - interval '31 years');
`;
const SETUP = `create function currentval_g(s text) returns integer language plpgsql as $$ declare r integer; begin select id into r from public.groups where slug = s; return r; end $$;`;

async function fixtureDb(): Promise<PGlite> {
  const db = await freshCardsDb();
  await db.exec(SETUP);
  await db.exec(FIXTURE);
  return db;
}

async function run101(db: PGlite): Promise<string[]> {
  const notices: string[] = [];
  await db.exec(readCardsSql('101-catalog.sql'), { onNotice: (n) => notices.push(n.message ?? '') });
  return notices;
}

describe('101-catalog.sql on fixture groups and idols', () => {
  let db: PGlite;
  let notices: string[];
  beforeAll(async () => {
    db = await fixtureDb();
    notices = await run101(db);
  });

  it('puts in the adult soloist, the adult member (group line), the boundary 18th birthday and the adult groups', async () => {
    const subj = await rows<{ entity_id: string }>(db, `select distinct entity_id from cards_catalog order by entity_id`);
    expect(subj.map((r) => r.entity_id)).toEqual(['group:btob', 'idol:hwasa', 'idol:iu', 'idol:jennie', 'idol:jimin']);
  });

  it('leaves out minors, unknown birth dates, empty groups, missing idol rows and missing slugs, each with a reason', () => {
    const left = notices.filter((m) => m.startsWith('101-catalog: left out '));
    const has = (slug: string, reason: string) => expect(left).toContain(`101-catalog: left out ${slug} (${reason})`);
    has('rose', 'minor');
    has('psy', 'no_idol_row');
    has('illit', 'minor_member');
    has('tws', 'unknown_birth_date');
    has('akmu', 'no_active_member');
    has('nct', 'no_groups_row');
    expect(left.length).toBe(59 - 5);
  });

  it('gives each subject 4 cards, C U R UR, contiguous from BV1-0001, in the order of decision 2', async () => {
    const r = await rows<{ num: string; entity_id: string; rarity: string; edition: string }>(
      db, `select num, entity_id, rarity, edition from cards_catalog order by card_no`);
    expect(r.length).toBe(20);
    expect(r.map((x) => x.num)).toEqual(Array.from({ length: 20 }, (_, k) => `BV1-${String(k + 1).padStart(4, '0')}`));
    // sections: BLACKPINK (Jennie), BTOB (group), Jimin, IU... sorted by section name; Hwasa sits in MAMAMOO.
    const order = [...new Set(r.map((x) => x.entity_id))];
    expect(order).toEqual(['idol:jennie', 'group:btob', 'idol:iu', 'idol:jimin', 'idol:hwasa']);
    for (let s = 0; s < 5; s++) {
      expect(r.slice(s * 4, s * 4 + 4).map((x) => `${x.rarity}/${x.edition}`)).toEqual(['C/std', 'U/stage', 'R/holo', 'UR/gold']);
      expect(new Set(r.slice(s * 4, s * 4 + 4).map((x) => x.entity_id)).size).toBe(1);
    }
  });

  it('resolves names, debut years and the group line from the database', async () => {
    const e = await rows<{ id: string; name: string; group_id: string | null; debut_year: number | null; kind: string; qid: string | null }>(
      db, `select id, name, group_id, debut_year, kind, qid from cards_entities order by id`);
    const by = Object.fromEntries(e.map((x) => [x.id, x]));
    expect(by['idol:jennie']).toMatchObject({ name: 'Jennie', group_id: 'group:blackpink', debut_year: 2016, kind: 'idol' });
    expect(by['idol:hwasa']).toMatchObject({ group_id: 'group:mamamoo', debut_year: 2014 });
    expect(by['idol:iu']).toMatchObject({ group_id: null, debut_year: 2008, qid: 'Q1' });
    expect(by['group:btob']).toMatchObject({ name: 'BTOB', debut_year: 2012, kind: 'group' });
    // the group lines carry no card
    expect(by['group:blackpink']).toMatchObject({ kind: 'group', name: 'BLACKPINK' });
    expect(await one(db, `select count(*) from cards_catalog where entity_id in ('group:blackpink', 'group:mamamoo')`)).toBe(0);
  });

  it('writes one approved photo per subject with its credit, focal point and source', async () => {
    const p = await rows<Record<string, unknown>>(db, `select * from cards_photos order by entity_id`);
    expect(p.length).toBe(5);
    for (const x of p) {
      expect(x).toMatchObject({ slot: 1, source: 'commons', status: 'approved' });
      expect(String(x.author).length).toBeGreaterThan(0);
      expect(String(x.licence_url)).toMatch(/^https:\/\/creativecommons\.org\//);
      expect(String(x.source_page)).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(String(x.source_path)).toMatch(/^images\/group-photos\/[a-z0-9-]+\.jpg$/);
      expect(x.storage_path).toBeNull();
    }
    const by = Object.fromEntries(p.map((x) => [x.entity_id as string, x]));
    expect(by['group:btob']).toMatchObject({ focal_x: 50, focal_y: 50, share_alike: true });
    expect(by['idol:iu']).toMatchObject({ focal_x: 50, focal_y: 30, share_alike: false });
    expect(await one(db, `select count(*) from cards_catalog where photo_id is null`)).toBe(0);
  });

  it('locks Era and Full Art with the reason "one" and keeps every card in packs', async () => {
    expect(await one(db, `select count(*) from cards_entities e where e.id in (select entity_id from cards_catalog) and e.lock_reasons = '{"SR":"one","L":"one"}'::jsonb`)).toBe(5);
    expect(await one(db, `select count(*) from cards_catalog where in_packs`)).toBe(20);
    expect(await one(db, `select count(*) from cards_catalog where rarity in ('SR', 'L')`)).toBe(0);
  });

  it('prints the Verify counts', () => {
    expect(notices).toContain('101-catalog: 5 subjects in, 54 left out, 0 already there');
    for (const r of ['C', 'U', 'R', 'UR']) expect(notices).toContain(`101-catalog: 5 cards ${r} in the catalog`);
    expect(notices).toContain('101-catalog: highest number BV1-0020');
  });

  it('is idempotent: a second run adds nothing', async () => {
    const second = await run101(db);
    expect(await one(db, `select count(*) from cards_catalog`)).toBe(20);
    expect(await one(db, `select count(*) from cards_photos`)).toBe(5);
    expect(second).toContain('101-catalog: 0 subjects in, 54 left out, 5 already there');
  });

  // Lot 2 (integrator brief 2026-11-12, points 1 and 4): 099 (the members of the subjects that had none) and 102 (the rebuild) join the set.
  it('review 1 finding 15: the file set is 001, 002, 003, 099, 101 and 102, each with its rollback (no bucket file 100)', async () => {
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(CARDS_SQL).filter((f) => f.endsWith('.sql')).sort()).toEqual([
      '001-schema.rollback.sql', '001-schema.sql', '002-functions.rollback.sql', '002-functions.sql', '003-rls.rollback.sql', '003-rls.sql',
      '099-idols-members.rollback.sql', '099-idols-members.sql', '099b-idols-returning.rollback.sql', '099b-idols-returning.sql',
      '101-catalog.rollback.sql', '101-catalog.sql',
      '102-catalog-rebuild.rollback.sql', '102-catalog-rebuild.sql', '103-catalog-photos.rollback.sql', '103-catalog-photos.sql',
      '104-economy.rollback.sql', '104-economy.sql', '105-goals.rollback.sql', '105-goals.sql', '106-demo.rollback.sql', '106-demo.sql',
      '107-prefs.rollback.sql', '107-prefs.sql', '108-push.rollback.sql', '108-push.sql', '110-core.rollback.sql', '110-core.sql',
      '111-group-types.rollback.sql', '111-group-types.sql', '112-social.rollback.sql', '112-social.sql', '113-moment.rollback.sql', '113-moment.sql',
      '114-catalog-append.rollback.sql', '114-catalog-append.sql', '115-quiz-of-day-bonus.rollback.sql', '115-quiz-of-day-bonus.sql',
      // lot 6 brief (integrator, 2026-11-16): the photo harvest and its rollback
      '116-photos-harvest.rollback.sql', '116-photos-harvest.sql',
      // integrator, 2026-11-16: the optional approval of the photos pending for the personality rights warning alone
      '116c-approve-personality-rights.rollback.sql', '116c-approve-personality-rights.sql',
      // integrator, 2026-11-17: cards_build_catalog() with a WHERE on its DELETE (safeupdate refuses it through the API)
      '117-catalog-safeupdate.rollback.sql', '117-catalog-safeupdate.sql',
      // lot 7 (orchestrator's contract, 2026-11-17): 118 and its rollback, written by gen-parts-sql.mts from the data lane's parts.json, so they
      // are in the folder from the day parts.json is committed
      ...(existsSync(path.join(CARDS_SQL, '../../design/cards/data/lot7/parts.json')) ? ['118-group-parts.rollback.sql', '118-group-parts.sql'] : []),
      // lots LAUNCH-PREP and REFILL (integrator, 2026-11-17 and 18): each lane's file and its rollback, as soon as the file is in the folder; the
      // same lines in every branch of these lots, so the branches merge in any order
      ...['119-photocheck', '120-cap-7', '121-ad-packs', '122-pulls-feed', '123-refill', '124-photoless-owned', '125-cap-5', '126-dup-bias']
        .filter((f) => existsSync(path.join(CARDS_SQL, `${f}.sql`)))
        .flatMap((f) => [`${f}.rollback.sql`, `${f}.sql`]),
      // ADS-READY-1 (2026-12-07): 127 kept shards and kept copies (a rewarded ad gives 50 kept shards), sorted between 126 and 127n
      ...(existsSync(path.join(CARDS_SQL, '127-trade-provenance.sql')) ? ['127-trade-provenance.rollback.sql', '127-trade-provenance.sql'] : []),
      // owner, 2026-11-23: the one-off "KpopCards is here" notification to every account (a data file, lettered like 116c: no cards function)
      ...(existsSync(path.join(CARDS_SQL, '127n-kpopcards-launch-notice.sql')) ? ['127n-kpopcards-launch-notice.rollback.sql', '127n-kpopcards-launch-notice.sql'] : []),
      // owner, 2026-11-23: the per-player figures of the KpopCards tab of the admin (one read only function, cards_admin_stats)
      ...(existsSync(path.join(CARDS_SQL, '128-admin-stats.sql')) ? ['128-admin-stats.rollback.sql', '128-admin-stats.sql'] : []),
      ...(existsSync(path.join(CARDS_SQL, '129-push-zone.sql')) ? ['129-push-zone.rollback.sql', '129-push-zone.sql'] : []),
      ...(existsSync(path.join(CARDS_SQL, '130-ranking-optout.sql')) ? ['130-ranking-optout.rollback.sql', '130-ranking-optout.sql'] : []),
      // CARDS-UPGRADE-1 (2026-12-09): 131 to 138 (lane A) and their rollbacks; 141 is lane E's new-types file; 139 and 140 are the spares (names not fixed here: any file of those numbers)
      ...['131-zone-and-group', '132-open-upgrade', '133-craft-prices', '134-convert-once', '135-welcome-week', '136-wait-game', '137-invites', '138-collector', '141-new-types']
        .filter((f) => existsSync(path.join(CARDS_SQL, `${f}.sql`)))
        .flatMap((f) => [`${f}.rollback.sql`, `${f}.sql`]),
      ...readdirSync(CARDS_SQL).filter((f) => /^(139|140)-.+\.sql$/.test(f)),
      // PHOTO-DATA-1 (owner, 2026-12-09): 142, one stem one row, and the card whose Commons file names another member (RELEASE-1: 142 is this file, not a CU1 spare)
      ...(existsSync(path.join(CARDS_SQL, '142-photo-data-1.sql')) ? ['142-photo-data-1.rollback.sql', '142-photo-data-1.sql'] : []),
      // CARDS-LADDER-6 (owner, 2026-12-10): 143, every active idol its six editions, every active group its Gold
      ...(existsSync(path.join(CARDS_SQL, '143-ladder6.sql')) ? ['143-ladder6.rollback.sql', '143-ladder6.sql'] : []),
      // 143b (2026-12-12): the two subjects 143 left alone because 142 had refused a pending photo of each
      ...(existsSync(path.join(CARDS_SQL, '143b-ladder6.sql')) ? ['143b-ladder6.rollback.sql', '143b-ladder6.sql'] : []),
      // 143c (2026-12-13): the photos of Yeosang and Mingi that Cards publish #5 refused
      ...(existsSync(path.join(CARDS_SQL, '143c-photo-swap.sql')) ? ['143c-photo-swap.rollback.sql', '143c-photo-swap.sql'] : []),
      'ALL-099-115.sql', 'ALL-rollback.sql', 'ALL-verify.sql']);
  });
  it('the rollback removes it all, and refuses while a player owns a card', async () => {
    const d2 = await fixtureDb();
    await run101(d2);
    await d2.exec(`insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001');
      insert into cards_owned (user_id, card_no) values ('00000000-0000-0000-0000-000000000001', 1);`);
    await expect(d2.exec(readCardsSql('101-catalog.rollback.sql'))).rejects.toThrow(/a player owns/);
    await d2.exec(`delete from cards_owned`);
    await d2.exec(readCardsSql('101-catalog.rollback.sql'));
    expect(await one(d2, `select count(*) from cards_catalog`)).toBe(0);
    expect(await one(d2, `select count(*) from cards_photos`)).toBe(0);
    expect(await one(d2, `select count(*) from cards_entities`)).toBe(0);
  });
});

describe('review 1 finding 11: 101 never guesses between two people', () => {
  it('prints which idols row each person of the run is', async () => {
    const d = await fixtureDb();
    const notices = await run101(d);
    const ids = Object.fromEntries((await rows<{ name: string; id: number }>(d, `select name, id from public.idols where active and name in ('IU', 'Jennie', 'Jimin', 'Hwasa')`)).map((r) => [r.name, r.id]));
    expect(notices.filter((n) => n.startsWith('101-catalog: person '))).toEqual([
      `101-catalog: person hwasa is idols.id ${ids.Hwasa}`, `101-catalog: person iu is idols.id ${ids.IU}`,
      `101-catalog: person jennie is idols.id ${ids.Jennie}`, `101-catalog: person jimin is idols.id ${ids.Jimin}`]);
  });
  it('two active idols under the name (another Jennie in another group) leave the person out as ambiguous', async () => {
    const d = await fixtureDb();
    await d.exec(`insert into public.groups (name, slug, inception_date) values ('OTHER', 'other', '2020-01-01');
      insert into public.idols (group_id, name, birth_date) values (currentval_g('other'), 'JENNIE ', current_date - interval '25 years');`);
    const notices = await run101(d);
    expect(notices).toContain('101-catalog: left out jennie (ambiguous)');
    expect(notices).toContain('101-catalog: 4 subjects in, 55 left out, 0 already there');
    expect(await one(d, `select count(*)::int from cards_entities where id = 'idol:jennie'`)).toBe(0);
  });
  it('two active rows in the person own group are ambiguous too; an inactive second row is not', async () => {
    const d = await fixtureDb();
    await d.exec(`insert into public.idols (group_id, name, birth_date, active) values (currentval_g('iu'), 'IU (old row)', current_date - interval '30 years', false);`);
    expect(await run101(d)).not.toContain('101-catalog: left out iu (ambiguous)');
    const d2 = await fixtureDb();
    await d2.exec(`insert into public.idols (group_id, name, birth_date) values (currentval_g('iu'), 'Another', current_date - interval '30 years');`);
    expect(await run101(d2)).toContain('101-catalog: left out iu (ambiguous)');
  });
});

describe('review 1 finding 2: 101 fills a catalog that holds its own subjects only', () => {
  it('refuses, with nothing changed, while cards_entities holds another id', async () => {
    const d = await fixtureDb();
    await d.exec(`insert into public.cards_entities (id, kind, name, sort_key) values ('idol:Q999', 'idol', 'Someone', 'x')`);
    await expect(run101(d)).rejects.toThrow(/cards_entities holds 1 rows that are not subjects of this file/);
    expect(await one(d, `select count(*)::int from cards_catalog`)).toBe(0);
    expect(await one(d, `select count(*)::int from cards_entities`)).toBe(1);
  });
  it('refuses while cards_photos holds a photo outside images/group-photos/, even for one of its subjects', async () => {
    const d = await fixtureDb();
    await d.exec(`insert into public.cards_entities (id, kind, name, sort_key) values ('idol:iu', 'idol', 'IU', 'iu|0|iu');
      insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, licence, licence_url, share_alike, checked_at, source_path, status)
      values ('idol:iu', 2, 'commons', 'https://commons.wikimedia.org/wiki/File:x.jpg', 'https://x/y.jpg', 'A', 'CC BY 4.0', 'https://creativecommons.org/', false, '2026-11-01', 'idols/iu.jpg', 'pending')`);
    await expect(run101(d)).rejects.toThrow(/cards_photos holds 1 photos of another subject or outside images\/group-photos\//);
    expect(await one(d, `select count(*)::int from cards_catalog`)).toBe(0);
  });
  it('a second run over its own rows (subjects and the group lines of its people) is not refused', async () => {
    const d = await fixtureDb();
    await run101(d);
    expect(await one(d, `select count(*)::int from cards_entities where kind = 'group' and id not in (select entity_id from cards_catalog)`)).toBe(2);
    await expect(run101(d)).resolves.toContain('101-catalog: 0 subjects in, 54 left out, 5 already there');
  });
});

describe('the new cards files are ONE DO block each', () => {
  it.each([['101-catalog.sql', 'c101'], ['101-catalog.rollback.sql', 'c101r']])('%s', (file, tag) => {
    const sql = readFileSync(path.join(CARDS_SQL, file), 'utf8');
    const outer = `$${tag}$`;
    const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
    expect(code.startsWith(`do ${outer}\ndeclare`) || code.startsWith(`do ${outer}\nbegin`)).toBe(true);
    expect(code.endsWith(`end ${outer};`)).toBe(true);
    expect(code.split(outer).length).toBe(3);
    expect(sql).not.toMatch(/\bcreate\s+(local\s+|global\s+)?temp(orary)?\b/i);
    expect(sql).not.toMatch(/[\u2013\u2014]/);
  });
});
