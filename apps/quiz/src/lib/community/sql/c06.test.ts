// C06 (notification types and gate): the guards, the new definitions, the gate behaviour, idempotency and the rollback.
// The stand-in of harness.ts is written from the live texts, but pg_get_*def of PGlite is not byte-identical to production's, so the
// tests swap the two production md5 constants of the file for the stand-in's own (the shipped file keeps the real ones).
import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 }); // each fresh PGlite takes a few seconds

import { failure, freshDb, one, readSql, rollbackOf } from './harness';

import type { PGlite } from '@electric-sql/pglite';

const PROD_CONSTRAINT_MD5 = '93713d79693d339a79f11c87aa819477';
const PROD_GATE_MD5 = 'fd52d5c972842a36df402f1a26f38fdd';
const FILE = 'C06-notifications.sql';

async function liveMd5(db: PGlite): Promise<{ c: string; g: string }> {
  return {
    c: await one<string>(db, `select md5(regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '')) from pg_constraint where conname = 'creator_notifications_type_check'`),
    g: await one<string>(db, `select md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))`),
  };
}
const forDb = (sql: string, m: { c: string; g: string }): string => sql.replaceAll(PROD_CONSTRAINT_MD5, m.c).replaceAll(PROD_GATE_MD5, m.g);

describe('C06 notifications', () => {
  it('keeps the production md5 values in the shipped files', () => {
    for (const f of [FILE, rollbackOf(FILE)]) { expect(readSql(f)).toContain(PROD_CONSTRAINT_MD5); expect(readSql(f)).toContain(PROD_GATE_MD5); }
  });

  it('CM-1b SEC3: C06 and QC add the check NOT VALID with no inline validate; C06v validates it; every guard reads the definition without the suffix', async () => {
    for (const f of [FILE, 'QC-quiz-corrections-schema.sql']) {
      const sql = readSql(f);
      for (const a of sql.split('add constraint creator_notifications_type_check').slice(1)) expect(a.slice(0, a.indexOf(';')), f).toMatch(/\)\s*not valid$/);
      expect(sql, f).not.toContain('validate constraint');
    }
    for (const f of [rollbackOf(FILE), 'QC-quiz-corrections-schema.rollback.sql']) {
      const sql = readSql(f);
      for (const a of sql.split('add constraint creator_notifications_type_check').slice(1)) expect(a.slice(0, a.indexOf(';')), f).toMatch(/\)\s*not valid$/);
      // CM-1b CMB7: the rollback stops at NOT VALID; the validation is the separate paste of C06v-validate.sql, named in its Verify lines
      expect(sql, f).not.toMatch(/validate constraint/i);
      expect(sql, f).toMatch(/-- Verify: .*convalidated.*C06v-validate\.sql/);
    }
    for (const f of [FILE, rollbackOf(FILE), 'QC-quiz-corrections-schema.sql', 'QC-quiz-corrections-schema.rollback.sql']) {
      for (const l of readSql(f).split('\n')) if (l.includes('pg_get_constraintdef(oid)') && !/^\s*if md5\(\(select pg_get_constraintdef/.test(l)) expect(l, f).toContain("regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '')");
    }
    const valid = (db: PGlite): Promise<boolean> => one<boolean>(db, `select convalidated from pg_constraint where conname = 'creator_notifications_type_check'`);
    const db = await freshDb();
    const m = await liveMd5(db);
    await db.exec(forDb(readSql(FILE), m));
    expect(await valid(db)).toBe(false);
    expect(await one(db, `select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') like '%cm_appeal%' and pg_get_constraintdef(oid) like '% NOT VALID' from pg_constraint where conname = 'creator_notifications_type_check'`)).toBe(true);
    await db.exec(forDb(readSql(FILE), m)); // C06 twice on an unvalidated check: no error
    expect(await valid(db)).toBe(false);
    await db.exec(readSql('C06v-validate.sql'));
    expect(await valid(db)).toBe(true);
    await db.exec(readSql('C06v-validate.sql')); // twice: nothing
    expect(await valid(db)).toBe(true);
    await db.exec(readSql(rollbackOf('C06v-validate.sql'))); // changes nothing
    expect(await valid(db)).toBe(true);
    await db.exec(forDb(readSql(FILE), m)); // C06 after C06v: still no error
    // the rollback in both states
    const down = await freshDb();
    const m2 = await liveMd5(down);
    await down.exec(forDb(readSql(FILE), m2));
    await down.exec(forDb(readSql(rollbackOf(FILE)), m2)); // unvalidated state
    expect(await valid(down)).toBe(false); // CMB7: the rollback leaves the restored check NOT VALID and stops
    await down.exec(readSql('C06v-validate.sql')); // the separate paste validates it
    expect(await valid(down)).toBe(true);
    await down.exec(forDb(readSql(FILE), m2));
    await down.exec(readSql('C06v-validate.sql'));
    await down.exec(forDb(readSql(rollbackOf(FILE)), m2)); // validated state
    expect(await valid(down)).toBe(false); // the rollback adds it back NOT VALID, whatever it found
    await down.exec(readSql('C06v-validate.sql'));
    expect(await valid(down)).toBe(true);
    // C06v refuses before C06
    expect(await failure(await freshDb(), readSql('C06v-validate.sql'))).toBeNull(); // production already has a validated check: a no-op
  });

  it('widens the type list, teaches the gate, and a second run changes nothing', async () => {
    const db = await freshDb();
    const m = await liveMd5(db);
    const uid = '00000000-0000-4000-8000-000000000001';
    await db.exec(`insert into auth.users (id) values ('${uid}')`);
    expect(await failure(db, `insert into public.creator_notifications (user_id, type, title) values ('${uid}', 'cm_mention', 'x')`)).toMatch(/type_check/);
    await db.exec(forDb(readSql(FILE), m));
    const after = await liveMd5(db);
    expect(after).not.toEqual(m);
    for (const t of ['cm_mention', 'cm_reply', 'cm_comment', 'cm_space', 'cm_role', 'cm_mod', 'cm_appeal', 'community_reply', 'milestone']) {
      expect(await failure(db, `insert into public.creator_notifications (user_id, type, title) values ('${uid}', '${t}', '${t}')`), t).toBeNull();
    }
    expect(await failure(db, `insert into public.creator_notifications (user_id, type, title) values ('${uid}', 'cm_other', 'x')`)).toMatch(/type_check/);
    await db.exec(forDb(readSql(FILE), m)); // second run: the guards accept the new definitions and nothing changes
    expect(await liveMd5(db)).toEqual(after);
    expect(await one(db, `select count(*) from pg_trigger where tgrelid = 'public.creator_notifications'::regclass and not tgisinternal`)).toBe(1);
  });

  it('the gate: cm_mention to cm_space follow the community category, cm_role, cm_mod and cm_appeal always pass', async () => {
    const db = await freshDb();
    const m = await liveMd5(db);
    await db.exec(forDb(readSql(FILE), m));
    const uid = '00000000-0000-4000-8000-000000000002';
    await db.exec(`insert into auth.users (id) values ('${uid}'); insert into public.notification_prefs (user_id, categories) values ('${uid}', '{"community": false, "social": false}');`);
    const put = async (t: string): Promise<number> => {
      await db.exec(`insert into public.creator_notifications (user_id, type, title) values ('${uid}', '${t}', 'n-${t}')`);
      return one<number>(db, `select count(*) from public.creator_notifications where user_id = '${uid}' and type = '${t}'`);
    };
    for (const t of ['cm_mention', 'cm_reply', 'cm_comment', 'cm_space']) expect(await put(t), t).toBe(0);
    for (const t of ['cm_role', 'cm_mod', 'cm_appeal']) expect(await put(t), t).toBe(1);
    expect(await put('community_reply')).toBe(0); // the old social mapping is untouched
    await db.exec(`update public.notification_prefs set categories = '{}' where user_id = '${uid}'`);
    expect(await put('cm_mention')).toBe(1);
  });

  it('refuses when production is not what the file was written against', async () => {
    const db = await freshDb();
    const m = await liveMd5(db);
    await db.exec(`create or replace function public.gate_notification_prefs() returns trigger language plpgsql as $$ begin return new; end $$;`);
    expect(await failure(db, forDb(readSql(FILE), m))).toMatch(/gate_notification_prefs\(\) is not the one this file was written against/);
    const db2 = await freshDb();
    const m2 = await liveMd5(db2);
    await db2.exec(`alter table public.creator_notifications drop constraint creator_notifications_type_check; alter table public.creator_notifications add constraint creator_notifications_type_check check (type in ('milestone','rating','extra'))`);
    expect(await failure(db2, forDb(readSql(FILE), m2))).toMatch(/creator_notifications_type_check is not the one this file was written against/);
    // nothing was changed by the refused run
    expect(await one(db2, `select pg_get_constraintdef(oid) like '%extra%' from pg_constraint where conname = 'creator_notifications_type_check'`)).toBe(true);
    // the stand-in is written from the live texts, so its md5 values are production's: the shipped file runs on it as it is
    const db3 = await freshDb();
    expect(await liveMd5(db3)).toEqual({ c: PROD_CONSTRAINT_MD5, g: PROD_GATE_MD5 });
    expect(await failure(db3, readSql(FILE))).toBeNull();
  });

  it('the rollback restores the live definitions exactly and refuses while community rows exist', async () => {
    const db = await freshDb();
    const m = await liveMd5(db);
    await db.exec(forDb(readSql(FILE), m));
    const uid = '00000000-0000-4000-8000-000000000003';
    await db.exec(`insert into auth.users (id) values ('${uid}'); insert into public.creator_notifications (user_id, type, title) values ('${uid}', 'cm_mod', 'a')`);
    expect(await failure(db, forDb(readSql(rollbackOf(FILE)), m))).toMatch(/community notification rows exist/);
    await db.exec(`delete from public.creator_notifications where user_id = '${uid}'`);
    await db.exec(forDb(readSql(rollbackOf(FILE)), m));
    expect(await liveMd5(db)).toEqual(m);
    await db.exec(forDb(readSql(rollbackOf(FILE)), m)); // a second rollback changes nothing
    expect(await liveMd5(db)).toEqual(m);
    await db.exec(forDb(readSql(FILE), m)); // and C06 applies again
    expect((await liveMd5(db)).g).not.toEqual(m.g);
  });
});
