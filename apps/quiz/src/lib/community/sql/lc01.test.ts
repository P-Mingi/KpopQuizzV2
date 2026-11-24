// COMMUNITY-1 S2, lane A: launch/LC01-launch-spaces.sql on PGlite, on top of C01. The tables of C02 to C05 that the file checks for are stubs here
// (their own tests run the real files).

import { beforeEach, describe, expect, it } from 'vitest';

import { apply, failure, freshDb, one, readSql, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

const LC01 = 'launch/LC01-launch-spaces.sql';
const ROLL = 'launch/LC01-launch-spaces.rollback.sql';
const OWNER = '20000000-0000-4000-8000-000000000001';

async function world(opts: { stubs?: boolean } = {}): Promise<PGlite> {
  const db = await freshDb(['C01-core.sql']);
  await db.exec('alter table public.creator_notifications drop constraint creator_notifications_type_check');
  await db.exec(`insert into auth.users (id) values ('${OWNER}'); insert into public.profiles (id, username) values ('${OWNER}', 'mingi');
    insert into public.groups (name, slug, site_id) values ('General K-pop', 'general-kpop', 'kpop'), ('BTS', 'bts', 'kpop'), ('Stray Kids', 'stray-kids', 'kpop'), ('Anime Mix', 'anime-mix', 'anime');`);
  if (opts.stubs !== false) await db.exec('create table public.cm_messages (space_id bigint); create table public.cm_posts (space_id bigint); create table public.cm_reports (id int); create table public.cm_space_requests (id int);');
  return db;
}
const counts = async (db: PGlite): Promise<Record<string, number>> => ({
  spaces: await one(db, `select count(*) from public.cm_spaces`),
  boards: await one(db, `select count(*) from public.cm_channels where kind = 'board'`),
  chats: await one(db, `select count(*) from public.cm_channels where kind = 'chat' and slug = 'general'`),
  mods: await one(db, `select count(*) from public.cm_channels where kind = 'mod'`),
  owners: await one(db, `select count(*) from public.cm_staff where role = 'owner'`),
  audit: await one(db, `select count(*) from public.cm_mod_actions`),
});

describe('LC01', () => {
  let db: PGlite;
  beforeEach(async () => { db = await world(); }, 60000);

  it('creates the 5 spaces, 5 boards, 5 chats, 3 mod rooms and the owner row; all planned and invite', async () => {
    await apply(db, [LC01]);
    expect(await counts(db)).toEqual({ spaces: 5, boards: 5, chats: 5, mods: 3, owners: 1, audit: 5 });
    expect(await one(db, `select count(*) from public.cm_spaces where status = 'planned' and access = 'invite'`)).toBe(5);
    expect(await rows(db, `select s.site_id, s.slug, s.kind, g.slug as g from public.cm_spaces s left join public.groups g on g.id = s.group_id order by s.id`)).toEqual([
      { site_id: 'kpop', slug: 'lounge', kind: 'lounge', g: 'general-kpop' }, { site_id: 'kpop', slug: 'bts', kind: 'fandom', g: 'bts' }, { site_id: 'kpop', slug: 'stray-kids', kind: 'fandom', g: 'stray-kids' },
      { site_id: 'anime', slug: 'lounge', kind: 'lounge', g: 'anime-mix' }, { site_id: 'hub', slug: 'lounge', kind: 'lounge', g: null },
    ]);
    expect(await rows(db, `select s.site_id from public.cm_channels c join public.cm_spaces s on s.id = c.space_id where c.kind = 'mod' order by s.id`)).toEqual([{ site_id: 'kpop' }, { site_id: 'anime' }, { site_id: 'hub' }]);
    expect(await one(db, `select user_id from public.cm_staff where role = 'owner'`)).toBe(OWNER);
    expect(await one(db, `select fandom_name from public.cm_spaces where slug = 'stray-kids'`)).toBe('STAY space');
  }, 60000);

  it('a second run changes nothing', async () => {
    await apply(db, [LC01]);
    const first = await counts(db);
    const ids = await rows(db, 'select id, slug from public.cm_spaces order by id');
    await apply(db, [LC01]);
    expect(await counts(db)).toEqual(first);
    expect(await rows(db, 'select id, slug from public.cm_spaces order by id')).toEqual(ids);
  }, 60000);

  it('a launch space cannot open without its volunteers', async () => {
    await apply(db, [LC01]);
    const stay = await one<number>(db, `select id from public.cm_spaces where slug = 'stray-kids'`);
    expect(await failure(db, `select public.cm_space_set_status(p_actor => '${OWNER}', p_space => ${stay}, p_status => 'open')`)).toBe('cm:unlock_incomplete');
  }, 60000);

  it('refuses without C02 to C05, without a group, with a Team mingi, with another owner', async () => {
    expect(await failure(await world({ stubs: false }), readSql(LC01))).toMatch(/C01 to C05 must be applied/);
    await db.exec(`delete from public.groups where slug = 'bts'`);
    expect(await failure(db, readSql(LC01))).toMatch(/group bts of site kpop is missing/);
    await db.exec(`insert into public.groups (name, slug, site_id) values ('BTS', 'bts', 'kpop'); insert into public.editorial_accounts (user_id) values ('${OWNER}')`);
    expect(await failure(db, readSql(LC01))).toMatch(/Team account/);
    await db.exec(`delete from public.editorial_accounts where true; insert into auth.users (id) values ('20000000-0000-4000-8000-000000000002'); insert into public.profiles (id, username) values ('20000000-0000-4000-8000-000000000002', 'other'); insert into public.cm_staff (user_id, role) values ('20000000-0000-4000-8000-000000000002', 'owner')`);
    expect(await failure(db, readSql(LC01))).toMatch(/another owner row/);
    expect(await one(db, 'select count(*) from public.cm_spaces')).toBe(0);
  }, 60000);

  it('the rollback removes the launch rows, refuses while a space has a member or a message, and the file applies again', async () => {
    await apply(db, [LC01]);
    expect(await failure(db, readSql(ROLL))).toBeNull();
    expect(await counts(db)).toEqual({ spaces: 0, boards: 0, chats: 0, mods: 0, owners: 0, audit: 0 });
    expect(await failure(db, readSql(ROLL))).toBeNull();
    await apply(db, [LC01]);
    const stay = await one<number>(db, `select id from public.cm_spaces where slug = 'stray-kids'`);
    await db.exec(`insert into public.cm_messages (space_id) values (${stay})`);
    expect(await failure(db, readSql(ROLL))).toMatch(/1 message/);
    await db.exec('delete from public.cm_messages where true');
    await db.exec(`insert into public.cm_members (space_id, user_id) values (${stay}, '${OWNER}')`);
    expect(await failure(db, readSql(ROLL))).toMatch(/1 member row/);
    await db.exec('delete from public.cm_members where true');
    expect(await failure(db, readSql(ROLL))).toBeNull();
    await apply(db, [LC01]);
    expect((await counts(db)).spaces).toBe(5);
  }, 60000);
});
