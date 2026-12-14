// quiz-corrections-schema.sql (#140) and community/C06-notifications.sql widen the same CHECK and the same gate. C06 goes first (COMMUNITY-1, open point 1), and the
// owner pastes community/QC-quiz-corrections-schema.sql instead of the old file: it runs after C06 only (before C06 it raises and writes nothing, CM-1b CMB6), keeps what it finds, and its rollback gives it back byte for byte. The stand-in of the harness has production's own md5 values.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { failure, freshDb, one, readSql, rollbackOf } from '../community/sql/harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 }); // each fresh PGlite takes a few seconds

const OLD = readFileSync(path.resolve(__dirname, '../../../../../docs/pending-migrations/quiz-corrections-schema.sql'), 'utf8');
const UP = readSql('QC-quiz-corrections-schema.sql');
const DOWN = readSql(rollbackOf('QC-quiz-corrections-schema.sql'));
const C06 = readSql('C06-notifications.sql');
const U = '00000000-0000-4000-8000-0000000000a1';

const state = (db: PGlite): Promise<string> => one<string>(db, `select md5((select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') from pg_constraint where conname = 'creator_notifications_type_check') || pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))`);
const put = async (db: PGlite, type: string): Promise<number> => {
  await db.exec(`insert into public.creator_notifications (user_id, type, title) values ('${U}', '${type}', 'n')`);
  return one<number>(db, `select count(*) from public.creator_notifications where user_id = '${U}' and type = '${type}'`);
};

describe('the quiz corrections schema next to C06', () => {
  for (const after of [true, false]) {
    it(`${after ? 'after C06: adds its type, keeps every other rule, and the rollback gives the exact definitions back' : 'before C06: refuses with a message that says C06 comes first, and writes nothing'}`, async () => {
      const db = await freshDb();
      if (after) await db.exec(C06);
      const was = await state(db);
      if (!after) {
        // CM-1b CMB6: before C06 the file raises a clear message and writes nothing (it used to accept the base before C06).
        expect(await failure(db, UP)).toMatch(/C06 is not applied yet.*nothing applied.*C06-notifications\.sql first/);
        expect(await state(db)).toBe(was);
        expect(await one(db, `select to_regclass('public.quiz_correction_requests') is null`)).toBe(true);
        expect(await failure(db, C06)).toBeNull(); // and C06 still runs
        return;
      }
      await db.exec(UP);
      await db.exec(`insert into auth.users (id) values ('${U}'); insert into public.notification_prefs (user_id, categories) values ('${U}', '{"community": false, "social": false}')`);
      expect(await put(db, 'quiz_correction')).toBe(1); // never muted
      expect(await put(db, 'community_reply')).toBe(0); // the old mapping is untouched
      expect(await put(db, 'cm_mention')).toBe(0); // C06: the fan turned the category off
      expect(await put(db, 'cm_mod')).toBe(1); // C06: a service notice
      await db.exec(`delete from public.creator_notifications where type like 'cm\\_%'`);
      expect(await one(db, `select count(*) from public.quiz_correction_requests`)).toBe(0);
      expect(await one(db, `select has_table_privilege('anon', 'public.quiz_correction_requests', 'select') or has_table_privilege('authenticated', 'public.quiz_correction_requests', 'select')`)).toBe(false);
      const applied = await state(db);
      expect(await failure(db, UP)).toMatch(/nothing applied/); // a second run
      expect(await state(db)).toBe(applied);
      expect(await failure(db, readSql(rollbackOf('C06-notifications.sql')))).toMatch(/C06 rollback/); // C06 comes off only after this file
      await db.exec(DOWN);
      expect(await state(db)).toBe(was);
      expect(await one(db, `select to_regclass('public.quiz_correction_requests') is null`)).toBe(true);
      expect(await failure(db, C06)).toBeNull(); // C06 runs on what the rollback left
    });
  }

  it('CM-1b SEC3: QC after a C06 that was not validated works, leaves the check NOT VALID, and C06v validates it; the rollbacks work in that state', async () => {
    const valid = (db: PGlite): Promise<boolean> => one<boolean>(db, `select convalidated from pg_constraint where conname = 'creator_notifications_type_check'`);
    const db = await freshDb();
    await db.exec(C06);
    expect(await valid(db)).toBe(false);
    await db.exec(UP);
    expect(await valid(db)).toBe(false);
    await db.exec(readSql('C06v-validate.sql'));
    expect(await valid(db)).toBe(true);
    expect(await one(db, `select pg_get_constraintdef(oid) like '%quiz_correction%' from pg_constraint where conname = 'creator_notifications_type_check'`)).toBe(true);
    const again = await freshDb();
    await again.exec(C06);
    await again.exec(UP); // still NOT VALID here
    await again.exec(DOWN);
    expect(await valid(again)).toBe(false); // CMB7: the rollback leaves the restored check NOT VALID and stops
    await again.exec(readSql('C06v-validate.sql')); // the separate paste
    expect(await valid(again)).toBe(true);
    expect(await failure(again, C06)).toBeNull();
  });

  it('the old file of #140 applied before C06: C06 refuses and writes nothing', async () => {
    const db = await freshDb();
    await db.exec(OLD);
    const was = await state(db);
    expect(await failure(db, C06)).toMatch(/is not the one this file was written against/);
    expect(await state(db)).toBe(was);
  });

  it('the old file of #140 still refuses after C06 (so the guide points to this one), and this rollback undoes the old file too', async () => {
    const db = await freshDb();
    const was = await state(db);
    await db.exec(C06);
    expect(await failure(db, OLD)).toMatch(/is not the one of 2026-10-27/);
    const db2 = await freshDb();
    await db2.exec(OLD);
    await db2.exec(DOWN);
    expect(await state(db2)).toBe(was);
  });

  it('refuses any other gate, and writes nothing', async () => {
    const db = await freshDb();
    await db.exec(C06); // the gate is checked once C06 is there
    await db.exec(`create or replace function public.gate_notification_prefs() returns trigger language plpgsql as $$ begin return new; end $$`);
    const was = await state(db);
    expect(await failure(db, UP)).toMatch(/gate_notification_prefs\(\) is not the one C06 leaves/);
    expect(await state(db)).toBe(was);
    expect(await one(db, `select to_regclass('public.quiz_correction_requests') is null`)).toBe(true);
  });
});
