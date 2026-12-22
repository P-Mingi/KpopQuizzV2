// AUTOMOD-1 (lane CMA): AM01-automod.sql, AM01v-validate.sql and the rollbacks, on PGlite on top of C01 to C06 (C06v included).
// The file: its Verify lines, a second run, the NOT VALID checks and their validation, the objects of the contract, the grants, the append-only journal, the
// purge at 729 and 731 days, the console reads, MOD11 (a queue row for every category), MOD12, MOD9, MOD8, MOD2, the rollback and the refusals of C04 and C05.
// PGlite reads now() from Date: the report cases fake Date with a day, then a night, then a morning, and only ever move it forward.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { doc, nonce, seedWorld, uniqueText } from '../contract-cases';
import { CmError } from '../types';

import { SqlDriver } from './driver';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql'] as const;
const FILE = 'AM01-automod.sql';
const VALIDATE = 'AM01v-validate.sql';
const CHECKS = ['cm_filter_terms_category_check', 'cm_filter_hits_category_check', 'cm_reports_filter_category_check', 'cm_filter_proposals_category_check'];
const NEW_CATEGORIES = ['grooming', 'doxxing', 'scam', 'rumour'];
const T_DAY = '2026-12-14T11:00:00Z'; // 12:00 in Paris
const T_NIGHT = '2026-12-15T00:30:00Z'; // 01:30 in Paris
const T_MORNING = '2026-12-15T07:30:00Z'; // 08:30 in Paris
const SETTINGS = `insert into public.cm_automod_settings (key, value) values ('night', '{"day_start": "08:00", "day_end": "24:00", "tz": "Europe/Paris"}'::jsonb), ('report_tenure_days', '7'::jsonb), ('minor_risk_reports_per_day', '3'::jsonb)
  on conflict (key) do update set value = excluded.value`;

type Role = 'service_role' | 'anon' | 'authenticated';
/** Runs one statement as a Postgres role and returns its rows, or the error message. */
async function asRole(db: PGlite, role: Role, sql: string, params: unknown[] = [], sub = ''): Promise<{ rows: Array<Record<string, unknown>>; error: string | null }> {
  await db.exec(`set role ${role}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [sub]);
  try { return { rows: (await db.query<Record<string, unknown>>(sql, params)).rows, error: null }; } catch (e) { return { rows: [], error: (e as Error).message }; } finally { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claim.sub', '', false)`); }
}
const svc = async (db: PGlite, sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> => {
  const r = await asRole(db, 'service_role', sql, params);
  if (r.error) throw new Error(r.error);
  return r.rows;
};
const svcErr = async (db: PGlite, sql: string, params: unknown[] = []): Promise<string> => (await asRole(db, 'service_role', sql, params)).error ?? 'no error';

// ------------------------------------------------------------------------------------------------------------------------------------------------
describe('AM01 file', () => {
  let db: PGlite;
  beforeAll(async () => { db = await freshDb([...PRIOR, FILE]); });

  it('every Verify line holds and the file is one DO block with its own tag', async () => {
    const sql = readSql(FILE);
    const lines = verifyLines(sql);
    expect(lines.length).toBeGreaterThanOrEqual(8);
    for (const v of lines) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    expect(sql.match(/^do \$am01\$$/gm)?.length).toBe(1);
    expect(sql.match(/^end \$am01\$;$/gm)?.length).toBe(1);
    expect(sql).toMatch(/perform set_config\('lock_timeout', '5s', true\);/);
    expect(sql).toContain('-- o1-transaction: single, ONE DO block');
    expect(sql).not.toMatch(/create (temp|temporary) table/i);
    // every UPDATE and DELETE of a function body has a WHERE (the API refuses one without, even inside a function)
    for (const st of sql.split(';')) if (/\b(update|delete from)\s+public\.\w+/i.test(st) && !/\bset_config\b/.test(st) && /^\s*(update|delete)/i.test(st.trim())) expect(st, st.slice(0, 60)).toMatch(/\bwhere\b/i);
  });

  it('creates the four tables with row level security and no policy, and revokes them from the browser roles', async () => {
    for (const t of ['cm_automod_rules', 'cm_automod_settings', 'cm_automod_decisions', 'cm_legacy_screen']) {
      expect(await one(db, `select relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = $1`, [t]), t).toBe(true);
      expect(await one(db, `select count(*) from pg_policies where tablename = $1`, [t]), t).toBe(0);
      for (const role of ['anon', 'authenticated'] as const) expect((await asRole(db, role, `select * from public.${t}`)).error, `${role} ${t}`).toMatch(/permission denied/);
    }
    expect(await rows(db, `select key from public.cm_automod_settings order by key`)).toEqual([{ key: 'minor_risk_reports_per_day' }, { key: 'night' }, { key: 'report_tenure_days' }]);
    expect(await one(db, `select value from public.cm_automod_settings where key = 'report_tenure_days'`)).toBe(7);
    expect(await one(db, `select value from public.cm_automod_settings where key = 'minor_risk_reports_per_day'`)).toBe(3);
  });

  it('a second run changes nothing, and the foreign keys to profiles are set null or cascade', async () => {
    const before = await catalogue(db);
    await db.exec(`update public.cm_automod_settings set value = '9'::jsonb where key = 'report_tenure_days'`);
    await apply(db, [FILE]);
    expect(await catalogue(db)).toBe(before);
    expect(await one(db, `select value from public.cm_automod_settings where key = 'report_tenure_days'`)).toBe(9); // the owner's value is kept
    await db.exec(`update public.cm_automod_settings set value = '7'::jsonb where key = 'report_tenure_days'`);
    expect(await rows(db, `select conrelid::regclass::text t, conname from pg_constraint where contype = 'f' and confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and confdeltype not in ('c', 'n') and conrelid::regclass::text like 'cm\\_%'`)).toEqual([]);
  });

  it('refuses without C04', async () => {
    expect(await failure(await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql']), readSql(FILE))).toMatch(/AM01: C04 is not applied/);
    expect(await failure(await freshDb(), readSql(FILE))).toMatch(/AM01: C04 is not applied/);
  });

  it('the four category checks are added NOT VALID, a second run keeps them, AM01v validates them in its own paste, AM01 after AM01v keeps them valid', async () => {
    const d = await freshDb([...PRIOR]);
    const state = async (): Promise<string[]> => (await rows<{ v: boolean; conname: string }>(d, `select convalidated v, conname from pg_constraint where conname = any ($1) order by conname`, [CHECKS])).map((r) => `${r.conname}:${r.v}`);
    expect(await state()).toEqual(CHECKS.slice().sort().map((c) => `${c}:true`)); // C04's own checks are valid
    expect(await failure(d, readSql(VALIDATE))).toMatch(/AM01v: .* missing or not widened \(apply AM01 first\)/);
    await apply(d, [FILE]);
    expect(await state()).toEqual(CHECKS.slice().sort().map((c) => `${c}:false`));
    expect(await one(d, `select bool_and(pg_get_constraintdef(oid) like '%NOT VALID') from pg_constraint where conname = any ($1)`, [CHECKS])).toBe(true);
    await apply(d, [FILE]); // a second run on unvalidated checks: no error, no change
    expect(await state()).toEqual(CHECKS.slice().sort().map((c) => `${c}:false`));
    // the lock the add takes is short: AM01 itself never validates
    expect(readSql(FILE)).not.toContain('validate constraint');
    expect(readSql(VALIDATE)).toContain('validate constraint');
    expect(readSql(VALIDATE)).toMatch(/perform set_config\('lock_timeout', '5s', true\);/);
    for (const v of verifyLines(readSql(VALIDATE))) expect(await evalVerify(d, v), v.sql).not.toBe(v.expect); // not yet: 0 validated
    await apply(d, [VALIDATE]);
    expect(await state()).toEqual(CHECKS.slice().sort().map((c) => `${c}:true`));
    for (const v of verifyLines(readSql(VALIDATE))) expect(await evalVerify(d, v), v.sql).toBe(v.expect);
    await apply(d, [VALIDATE]); // twice: nothing
    await d.exec(readSql(rollbackOf(VALIDATE))); // the rollback changes nothing
    expect(await state()).toEqual(CHECKS.slice().sort().map((c) => `${c}:true`));
    const cat = await catalogue(d);
    await apply(d, [FILE]); // AM01 after AM01v: the guard sees 'rumour' and leaves the validated checks alone
    expect(await state()).toEqual(CHECKS.slice().sort().map((c) => `${c}:true`));
    expect(await catalogue(d)).toBe(cat);
  });

  it('a row of each new category is accepted by the four tables, and refused before AM01', async () => {
    const before = await freshDb([...PRIOR]);
    const uid = '00000000-0000-4000-8000-0000000000b1';
    const seed = `insert into auth.users (id) values ('${uid}'); insert into public.profiles (id, username) values ('${uid}', 'am_fixture');`;
    await before.exec(seed);
    expect(await failure(before, `insert into public.cm_filter_terms (term, lang, category, action) values ('x', 'en', 'grooming', 'hold')`)).toMatch(/cm_filter_terms_category_check/);
    expect(await failure(before, `insert into public.cm_filter_hits (user_id, category, channel_kind) values ('${uid}', 'scam', 'chat')`)).toMatch(/cm_filter_hits_category_check/);
    const after = await freshDb([...PRIOR, FILE]);
    await after.exec(seed);
    for (const c of NEW_CATEGORIES) {
      await after.exec(`insert into public.cm_filter_terms (term, lang, category, action) values ('${c} term', 'en', '${c}', 'hold')`);
      await after.exec(`insert into public.cm_filter_hits (user_id, category, channel_kind) values ('${uid}', '${c}', 'chat')`);
      await after.exec(`insert into public.cm_reports (site_id, target_type, target_id, reason, priority, source, filter_category) values ('kpop', 'member', '${uid}', 'other', 2, 'filter', '${c}')`);
      await after.exec(`insert into public.cm_filter_proposals (kind, term, lang, category, action) values ('term', '${c} p', 'en', '${c}', 'hold')`);
    }
    expect(await failure(after, `insert into public.cm_filter_terms (term, lang, category, action) values ('x', 'en', 'nonsense', 'hold')`)).toMatch(/cm_filter_terms_category_check/);
    expect(await failure(after, `insert into public.cm_filter_hits (user_id, category, channel_kind) values ('${uid}', 'nonsense', 'chat')`)).toMatch(/cm_filter_hits_category_check/);
    expect(await one(after, `select count(*) from public.cm_filter_hits where category in ('link', 'gif_term')`)).toBe(0);
    await after.exec(`insert into public.cm_filter_hits (user_id, category, channel_kind) values ('${uid}', 'gif_term', 'gif_search'), ('${uid}', 'link', 'chat')`); // the old extras still pass
  });

  it('cm_filter_terms.mode: on, shadow and off pass, anything else is refused, existing rows are on, the default is on', async () => {
    const d = await freshDb([...PRIOR]);
    const n = await one<number>(d, `select count(*) from public.cm_filter_terms`);
    expect(n).toBe(238);
    await apply(d, [FILE]);
    expect(await one(d, `select count(*) from public.cm_filter_terms where mode = 'on'`)).toBe(238);
    for (const m of ['shadow', 'off', 'on']) await d.exec(`insert into public.cm_filter_terms (term, lang, category, action, mode) values ('t ${m}', 'en', 'abuse', 'flag', '${m}')`);
    expect(await failure(d, `insert into public.cm_filter_terms (term, lang, category, action, mode) values ('t bad', 'en', 'abuse', 'flag', 'maybe')`)).toMatch(/cm_filter_terms_mode_check/);
    await d.exec(`insert into public.cm_filter_terms (term, lang, category, action) values ('t default', 'en', 'abuse', 'flag')`);
    expect(await one(d, `select mode from public.cm_filter_terms where term = 't default'`)).toBe('on');
    expect(await failure(d, `insert into public.cm_filter_terms (term, lang, category, action, mode) values ('t null', 'en', 'abuse', 'flag', null)`)).toMatch(/null value/);
  });
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
describe('AM01 functions, journal and console', () => {
  let db: PGlite;
  let d: SqlDriver;
  const U = (k: string): string => d.world.user[k]!;
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR, FILE]);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    await db.exec(SETTINGS);
    await db.exec(`insert into public.cm_staff (user_id, role, granted_at) values ('${U('kenji')}', 'global_admin', now())`);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  it('cm_automod_is_night: 08:00 to 24:00 in Paris is day, winter and summer, and the boundaries', async () => {
    const q = async (ts: string): Promise<boolean> => one<boolean>(db, `select public.cm_automod_is_night($1::timestamptz)`, [ts]);
    const cases: Array<[string, boolean]> = [
      ['2026-12-14T06:59:00Z', true], ['2026-12-14T07:00:00Z', false], ['2026-12-14T12:00:00Z', false], ['2026-12-14T22:59:00Z', false], ['2026-12-14T23:00:00Z', true], ['2026-12-15T00:30:00Z', true], // CET, UTC+1
      ['2026-07-14T05:59:00Z', true], ['2026-07-14T06:00:00Z', false], ['2026-07-14T21:59:00Z', false], ['2026-07-14T22:00:00Z', true], // CEST, UTC+2
    ];
    for (const [ts, night] of cases) expect(await q(ts), ts).toBe(night);
    expect(await one(db, `select public.cm_automod_is_night()`)).toBe(false); // the faked clock: 12:00 in Paris
  });

  it('cm_automod_is_night follows the setting: another window, another zone, a window across midnight, a broken or missing value', async () => {
    const set = (v: string): Promise<unknown> => db.exec(`update public.cm_automod_settings set value = '${v}'::jsonb where key = 'night'`);
    const q = (ts: string): Promise<boolean> => one<boolean>(db, `select public.cm_automod_is_night($1::timestamptz)`, [ts]);
    await set('{"day_start": "09:00", "day_end": "18:00", "tz": "Europe/Paris"}');
    expect([await q('2026-12-14T07:59:00Z'), await q('2026-12-14T08:00:00Z'), await q('2026-12-14T16:59:00Z'), await q('2026-12-14T17:00:00Z')]).toEqual([true, false, false, true]);
    await set('{"day_start": "08:00", "day_end": "24:00", "tz": "Asia/Seoul"}'); // UTC+9: 12:00Z is 21:00 there, 15:30Z is 00:30 there
    expect([await q('2026-12-14T12:00:00Z'), await q('2026-12-14T15:30:00Z')]).toEqual([false, true]);
    await set('{"day_start": "22:00", "day_end": "06:00", "tz": "UTC"}'); // the day runs across midnight
    expect([await q('2026-12-14T23:00:00Z'), await q('2026-12-14T12:00:00Z'), await q('2026-12-14T05:59:00Z'), await q('2026-12-14T06:00:00Z')]).toEqual([false, true, false, true]);
    await set('{"day_start": "nonsense", "tz": "Mars/Base"}'); // broken: the default window
    expect([await q('2026-12-14T12:00:00Z'), await q('2026-12-14T00:30:00Z')]).toEqual([false, true]);
    await db.exec(`delete from public.cm_automod_settings where key = 'night'`); // missing: the default window
    expect([await q('2026-12-14T12:00:00Z'), await q('2026-12-14T00:30:00Z')]).toEqual([false, true]);
    await db.exec(SETTINGS);
  });

  it('the automod functions are executable by the service role only', async () => {
    const sigs = ['cm_automod_is_night(timestamptz)', 'cm_automod_log(jsonb)', 'cm_automod_escalate(text,bigint,uuid,text,text,text,jsonb)', 'cm_automod_purge()', 'cm_automod_rule_set(uuid,text,text,text)', 'cm_automod_overview(uuid)'];
    for (const s of sigs) {
      expect(await rows(db, `select has_function_privilege('anon', 'public.${s}', 'execute') a, has_function_privilege('authenticated', 'public.${s}', 'execute') u, has_function_privilege('service_role', 'public.${s}', 'execute') s`), s).toEqual([{ a: false, u: false, s: true }]);
    }
    for (const s of ['cm_automod_int(text,integer)', 'cm_automod_decisions_append_only()']) expect(await one(db, `select has_function_privilege('service_role', 'public.${s}', 'execute')`), s).toBe(false);
    const row = JSON.stringify([{ surface: 'chat', verdict: 'pass' }]);
    for (const role of ['anon', 'authenticated'] as const) {
      expect((await asRole(db, role, `select public.cm_automod_log($1::jsonb)`, [row], U('mira'))).error, role).toMatch(/permission denied for function cm_automod_log/);
      expect((await asRole(db, role, `select public.cm_automod_purge()`, [], U('mira'))).error, role).toMatch(/permission denied for function cm_automod_purge/);
      expect((await asRole(db, role, `select public.cm_automod_escalate('kpop', null, $1, 'grooming', 'minor_risk', 'chat', '{}'::jsonb)`, [U('sol')], U('mira'))).error, role).toMatch(/permission denied/);
      expect((await asRole(db, role, `select public.cm_automod_rule_set($1, 'abuse_term', 'on')`, [U('mingi')], U('mingi'))).error, role).toMatch(/permission denied/);
      expect((await asRole(db, role, `select public.cm_automod_overview($1)`, [U('mingi')], U('mingi'))).error, role).toMatch(/permission denied/);
    }
  });

  it('cm_automod_log writes the rows, refuses a bad batch as a whole, and the journal is append only for everyone', async () => {
    const rule = { id: 'contact_email', version: 1, mode: 'on', category: 'contact' };
    const rowsIn = [
      { site_id: 'kpop', space_id: d.world.space.stay, surface: 'chat', target_type: 'message', target_id: '5', author_id: U('yuna'), verdict: 'block', effect: 'blocked', rules: [rule], engine_version: 'am1-0', night: false, spans: [{ start: 0, end: 5, role: 'pattern' }], legal_hold: false },
      { surface: 'board', verdict: 'pass' },
    ];
    expect((await svc(db, `select public.cm_automod_log($1::jsonb) n`, [JSON.stringify(rowsIn)]))[0]!.n).toBe(2);
    expect(await rows(db, `select surface, verdict, night, legal_hold, rules, spans, author_id is not null as a from public.cm_automod_decisions order by id`)).toEqual([
      { surface: 'chat', verdict: 'block', night: false, legal_hold: false, rules: [rule], spans: [{ start: 0, end: 5, role: 'pattern' }], a: true },
      { surface: 'board', verdict: 'pass', night: false, legal_hold: false, rules: [], spans: [], a: false },
    ]);
    expect((await svc(db, `select public.cm_automod_log('[]'::jsonb) n`))[0]!.n).toBe(0);
    // a bad row refuses the whole batch with cm:body_invalid
    const bad: unknown[] = [
      { surface: 'chat', verdict: 'maybe' }, { verdict: 'pass' }, { surface: 'chat', verdict: 'pass', rules: 'x' }, { surface: 'chat', verdict: 'pass', spans: {} },
      { surface: 'chat', verdict: 'pass', author_id: 'not-a-uuid' }, { surface: 'x'.repeat(41), verdict: 'pass' }, { surface: 'chat', verdict: 'pass', night: 'perhaps' }, 'text',
      { surface: 'chat', verdict: 'pass', rules: [{ id: 'x'.repeat(5000) }] },
    ];
    for (const b of bad) expect(await svcErr(db, `select public.cm_automod_log($1::jsonb)`, [JSON.stringify([{ surface: 'chat', verdict: 'pass' }, b])]), JSON.stringify(b).slice(0, 40)).toMatch(/cm:body_invalid/);
    expect(await svcErr(db, `select public.cm_automod_log('{}'::jsonb)`)).toMatch(/cm:body_invalid/);
    expect(await svcErr(db, `select public.cm_automod_log(null)`)).toMatch(/cm:body_invalid/);
    expect(await svcErr(db, `select public.cm_automod_log($1::jsonb)`, [JSON.stringify(Array.from({ length: 501 }, () => ({ surface: 'chat', verdict: 'pass' })))])).toMatch(/cm:body_invalid/);
    expect(await one(db, `select count(*) from public.cm_automod_decisions`)).toBe(2); // nothing of the refused batches
    // append only: UPDATE and DELETE are refused for the owner of the table, the service role and everyone else
    expect(await failure(db, `update public.cm_automod_decisions set verdict = 'pass' where true`)).toMatch(/cm:forbidden/);
    expect(await failure(db, `delete from public.cm_automod_decisions where true`)).toMatch(/cm:forbidden/);
    expect(await svcErr(db, `delete from public.cm_automod_decisions where true`)).toMatch(/cm:forbidden/);
    expect(await svcErr(db, `update public.cm_automod_decisions set legal_hold = false where true`)).toMatch(/cm:forbidden/);
    // the generic purge flag of the audit log does not open this journal
    expect(await failure(db, `select set_config('cm.purge', 'on', true); delete from public.cm_automod_decisions where true;`)).toMatch(/cm:forbidden/);
    expect(await one(db, `select count(*) from public.cm_automod_decisions`)).toBe(2);
    expect((await asRole(db, 'authenticated', `insert into public.cm_automod_decisions (surface, verdict) values ('chat', 'pass')`, [], U('mira'))).error).toMatch(/permission denied/);
    expect((await asRole(db, 'anon', `delete from public.cm_automod_decisions where true`)).error).toMatch(/permission denied/);
  });

  it('cm_automod_purge deletes at 731 days, keeps 729 days, and keeps a legal hold at any age', async () => {
    await db.exec(`insert into public.cm_automod_decisions (at, surface, verdict, legal_hold, target_id) values
      (now() - interval '729 days', 'chat', 'block', false, 'keep729'), (now() - interval '731 days', 'chat', 'block', false, 'drop731'), (now() - interval '900 days', 'chat', 'block', true, 'hold900'),
      (now() - interval '731 days', 'chat', 'pass', false, 'drop731b'), (now() - interval '1 day', 'chat', 'pass', false, 'keep1')`);
    const r = (await svc(db, `select public.cm_automod_purge() r`))[0]!.r as { deleted: number; kept_legal_hold: number };
    expect(r).toEqual({ deleted: 2, kept_legal_hold: 1 });
    expect((await rows<{ target_id: string }>(db, `select target_id from public.cm_automod_decisions where target_id is not null order by target_id`)).map((x) => x.target_id)).toEqual(['5', 'hold900', 'keep1', 'keep729']);
    expect((await svc(db, `select public.cm_automod_purge() r`))[0]!.r).toEqual({ deleted: 0, kept_legal_hold: 1 }); // a second run: nothing more
    // the flag is closed again afterwards: a plain delete is still refused
    expect(await failure(db, `delete from public.cm_automod_decisions where true`)).toMatch(/cm:forbidden/);
    await db.exec(`select set_config('cm.automod_purge', 'on', true); delete from public.cm_automod_decisions where target_id <> '5';`);
  });

  it('cm_automod_rule_set: the owner and a global admin may, a moderator, a space admin and a fan may not; it is logged; the input is checked', async () => {
    const set = (who: string, id: string, mode: string, note: string | null = null): Promise<Array<Record<string, unknown>>> => svc(db, `select public.cm_automod_rule_set($1, $2, $3, $4) r`, [U(who), id, mode, note]);
    for (const who of ['lucie', 'dawoon', 'mira', 'teo']) expect(await svcErr(db, `select public.cm_automod_rule_set($1, 'abuse_term', 'on')`, [U(who)]), who).toMatch(/cm:forbidden/);
    expect(await svcErr(db, `select public.cm_automod_rule_set($1, 'abuse_term', 'on')`, [U('team')])).toMatch(/cm:team_account/);
    expect(await one(db, `select count(*) from public.cm_automod_rules`)).toBe(0);
    const r1 = (await set('mingi', 'grooming_term', 'on', 'Reviewed on the corpus.'))[0]!.r as { ok: boolean; rule: { id: string; mode: string; note: string; updated_at: string } };
    expect([r1.ok, r1.rule.id, r1.rule.mode, r1.rule.note]).toEqual([true, 'grooming_term', 'on', 'Reviewed on the corpus.']);
    expect(r1.rule.updated_at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
    await set('kenji', 'grooming_term', 'shadow'); // a global admin, the same rule again
    await set('kenji', ' Doxxing_Term ', 'off', 'x'); // the id is trimmed and lower cased
    expect(await rows(db, `select id, mode, note, updated_by from public.cm_automod_rules order by id`)).toEqual([
      { id: 'doxxing_term', mode: 'off', note: 'x', updated_by: U('kenji') }, { id: 'grooming_term', mode: 'shadow', note: null, updated_by: U('kenji') }]);
    const log = await rows<{ action: string; target_type: string; target_id: string; actor_id: string; detail: Record<string, string> }>(db, `select action, target_type, target_id, actor_id, detail from public.cm_mod_actions where target_id like 'rule:%' order by id`);
    expect(log.map((x) => [x.action, x.target_type, x.target_id, x.detail.mode, x.detail.previous ?? null])).toEqual([
      ['filter_update', 'filter', 'rule:grooming_term', 'on', null], ['filter_update', 'filter', 'rule:grooming_term', 'shadow', 'on'], ['filter_update', 'filter', 'rule:doxxing_term', 'off', null]]);
    expect(log.map((x) => x.actor_id)).toEqual([U('mingi'), U('kenji'), U('kenji')]);
    for (const [id, mode] of [['', 'on'], ['Bad Id', 'on'], ['1abc', 'on'], ['x'.repeat(64), 'on'], ['ok_id', 'maybe'], ['ok_id', '']]) expect(await svcErr(db, `select public.cm_automod_rule_set($1, $2, $3)`, [U('mingi'), id, mode]), `${id}/${mode}`).toMatch(/cm:body_invalid/);
    expect(await svcErr(db, `select public.cm_automod_rule_set($1, 'ok_id', null)`, [U('mingi')])).toMatch(/cm:body_invalid/);
    expect(await svcErr(db, `select public.cm_automod_rule_set($1, 'ok_id', 'on', $2)`, [U('mingi'), 'n'.repeat(501)])).toMatch(/cm:too_long/);
    expect(await one(db, `select count(*) from public.cm_automod_rules`)).toBe(2);
  });

  it('cm_automod_overview: the overrides and the counts of the last 7 days per rule and mode, for the owner and a global admin only', async () => {
    const mk = (rules: Array<[string, string]>): Record<string, unknown> => ({ surface: 'chat', verdict: 'hold', rules: rules.map(([id, mode]) => ({ id, version: 1, mode, category: 'grooming' })) });
    await svc(db, `select public.cm_automod_log($1::jsonb)`, [JSON.stringify([mk([['grooming_term', 'on']]), mk([['grooming_term', 'on'], ['doxxing_term', 'shadow']]), mk([['grooming_term', 'shadow']]), mk([['grooming_term', 'on'], ['grooming_term', 'on']]), mk([])])]);
    await db.exec(`insert into public.cm_automod_decisions (at, surface, verdict, rules) values (now() - interval '8 days', 'chat', 'hold', '[{"id": "grooming_term", "version": 1, "mode": "on", "category": "grooming"}]'::jsonb)`);
    for (const who of ['lucie', 'dawoon', 'sol']) expect(await svcErr(db, `select public.cm_automod_overview($1)`, [U(who)]), who).toMatch(/cm:forbidden/);
    const o = (await svc(db, `select public.cm_automod_overview($1) r`, [U('mingi')]))[0]!.r as { rules: Array<Record<string, unknown>>; counts: Array<Record<string, unknown>> };
    expect(o.rules.map((r) => [r.id, r.mode])).toEqual([['doxxing_term', 'off'], ['grooming_term', 'shadow']]);
    expect(Object.keys(o.rules[0]!).sort()).toEqual(['id', 'mode', 'note', 'updated_at']);
    expect(o.counts).toEqual([{ rule_id: 'contact_email', mode: 'on', n_7d: 1 }, { rule_id: 'doxxing_term', mode: 'shadow', n_7d: 1 }, { rule_id: 'grooming_term', mode: 'on', n_7d: 3 }, { rule_id: 'grooming_term', mode: 'shadow', n_7d: 1 }]); // the 8 day old row is out; a decision counts once per rule
    expect((await svc(db, `select public.cm_automod_overview($1) r`, [U('kenji')]))[0]!.r).toEqual(o);
  });

  it('cm_automod_escalate files a P0 report under legal hold with the alert, and refuses what it cannot file', async () => {
    const esc = (cat: string, reason = 'minor_risk', author: string | null = U('yuna'), site = 'kpop', space: number | null = d.world.space.stay, snap: unknown = { body: 'evidence text' }): Promise<Array<Record<string, unknown>>> =>
      svc(db, `select public.cm_automod_escalate($1, $2, $3, $4, $5, 'chat', $6::jsonb) r`, [site, space, author, cat, reason, JSON.stringify(snap)]);
    const r = (await esc('grooming'))[0]!.r as { report_id: number; effects: { alerts: Array<Record<string, unknown>> } };
    const row = (await rows<Record<string, unknown>>(db, `select * from public.cm_reports where id = $1`, [r.report_id]))[0]!;
    expect([row.priority, row.legal_hold, row.source, row.filter_category, row.reason, row.status, row.reporter_id, row.target_type, row.target_id, row.target_author, row.space_id, row.site_id])
      .toEqual([0, true, 'filter', 'grooming', 'minor_risk', 'open', null, 'member', U('yuna'), U('yuna'), d.world.space.stay, 'kpop']);
    expect(row.snapshot).toEqual({ kind: 'escalation', surface: 'chat', body: 'evidence text' });
    expect(r.effects.alerts).toEqual([{ kind: 'p0', space_id: d.world.space.stay, ref: `report:${r.report_id}` }]);
    expect((await esc('contact', 'other', U('sol'), 'kpop', null, null))[0]).toBeTruthy(); // no space, no snapshot
    expect(await esc('grooming', 'minor_risk', U('yuna'))).toHaveLength(1); // a second escalation of the same author is a second row: each text is its own evidence
    expect(await one(db, `select count(*) from public.cm_reports where target_author = $1 and filter_category = 'grooming'`, [U('yuna')])).toBe(2);
    for (const [cat, reason, author, site, space] of [['nonsense', 'minor_risk', U('yuna'), 'kpop', null], ['grooming', 'nonsense', U('yuna'), 'kpop', null], ['grooming', 'minor_risk', null, 'kpop', null], ['grooming', 'minor_risk', U('yuna'), 'nowhere', null]] as const) {
      expect(await svcErr(db, `select public.cm_automod_escalate($1, $2, $3, $4, $5, 'chat', '{}'::jsonb)`, [site, space, author, cat, reason]), `${cat}/${reason}/${site}`).toMatch(/cm:body_invalid/);
    }
    expect(await svcErr(db, `select public.cm_automod_escalate('kpop', 999999, $1, 'grooming', 'minor_risk', 'chat', '{}'::jsonb)`, [U('yuna')])).toMatch(/cm:space_not_found/);
    // the report reaches the queue of the staff like any filter report
    const q = (await d.call('service', 'cm_queue', { p_actor: U('mingi'), p_site: 'kpop' })) as { items: Array<{ priority: number; source: string }> };
    expect(q.items.some((i) => i.priority === 0)).toBe(true);
  });

  it('MOD11 and MOD9: a hold or a flag of every category files a queue row; P0 rows (sasaeng, grooming) are under legal hold, self_harm (AM1-05) is not', async () => {
    const want: Record<string, [string, number, boolean]> = {
      private_life: ['private_life', 2, false], sasaeng: ['sasaeng', 0, true], contact: ['other', 1, false], self_harm: ['self_harm', 0, false], lyrics: ['lyrics', 3, false], spam: ['spam', 2, false],
      abuse: ['insult', 1, false], sexual_idol: ['sexual', 1, false], grooming: ['minor_risk', 0, true], doxxing: ['private_life', 1, false], scam: ['spam', 2, false], rumour: ['other', 2, false],
    };
    const authors = ['hanbyul', 'mira', 'sol', 'yuna', 'noor', 'pablo'];
    let i = 0;
    for (const [cat, [reason, prio, hold]] of Object.entries(want)) {
      for (const how of ['p_hold', 'p_flag'] as const) {
        await d.advance(20_000);
        const res = (await d.call('service', 'cm_send', { p_actor: U(authors[i++ % authors.length]!), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(cat), p_nonce: nonce(), [how]: cat })) as { message: { id: number; status?: string }; effects?: { alerts?: unknown[] } };
        const rep = await rows<Record<string, unknown>>(db, `select reason, priority, legal_hold, source, filter_category, status from public.cm_reports where target_type = 'message' and target_id = $1`, [String(res.message.id)]);
        expect(rep, `${cat} ${how}`).toEqual([{ reason, priority: prio, legal_hold: hold, source: 'filter', filter_category: cat, status: 'open' }]);
        expect(res.effects?.alerts?.length ?? 0, `${cat} ${how} alert`).toBe(prio === 0 ? 1 : 0);
      }
    }
  });

  it('MOD11 through posts and comments (cm_c03_filter_row): the same mapping, P0 under legal hold, and the held young account row is not', async () => {
    const mk = async (who: string, over: Record<string, unknown>): Promise<number> => {
      await d.advance(20_000);
      const t = uniqueText('post');
      return ((await d.call('service', 'cm_post_create', { p_actor: U(who), p_space: d.world.space.stay, p_flair: 'Discussion', p_title: `A fine title ${Math.random().toString(36).slice(2, 8)}`, p_slug: `a-fine-${Math.random().toString(36).slice(2, 8)}`, p_body: doc(t), p_body_text: t, ...over })) as { post: { id: number } }).post.id;
    };
    const rep = (type: string, id: number): Promise<Array<Record<string, unknown>>> => rows(db, `select reason, priority, legal_hold, filter_category from public.cm_reports where target_type = $1 and target_id = $2`, [type, String(id)]);
    expect(await rep('post', await mk('mira', { p_hold: 'grooming' }))).toEqual([{ reason: 'minor_risk', priority: 0, legal_hold: true, filter_category: 'grooming' }]);
    expect(await rep('post', await mk('sol', { p_flag: 'abuse' }))).toEqual([{ reason: 'insult', priority: 1, legal_hold: false, filter_category: 'abuse' }]);
    expect(await rep('post', await mk('yuna', { p_hold: 'rumour' }))).toEqual([{ reason: 'other', priority: 2, legal_hold: false, filter_category: 'rumour' }]);
    expect(await rep('post', await mk('noor', { p_hold: 'sasaeng' }))).toEqual([{ reason: 'sasaeng', priority: 0, legal_hold: true, filter_category: 'sasaeng' }]);
    const post = await mk('hanbyul', {});
    for (const [who, how, cat, reason, prio, hold] of [['sol', 'p_hold', 'doxxing', 'private_life', 1, false], ['mira', 'p_flag', 'scam', 'spam', 2, false], ['pablo', 'p_hold', 'self_harm', 'self_harm', 0, false], ['noor', 'p_flag', 'sexual_idol', 'sexual', 1, false]] as const) {
      await d.advance(20_000);
      const res = (await d.call('service', 'cm_comment', { p_actor: U(who), p_post: post, p_body: uniqueText('c'), [how]: cat })) as { comment: { id: number } };
      expect(await rep('comment', res.comment.id), `${cat}`).toEqual([{ reason, priority: prio, legal_hold: hold, filter_category: cat }]);
    }
  });

  it('cm_filter_propose accepts the four new categories and still refuses an unknown one', async () => {
    for (const c of NEW_CATEGORIES) {
      const r = (await svc(db, `select public.cm_filter_propose($1, 'term', $2, 'en', $3, 'hold') r`, [U('lucie'), `proposal ${c}`, c]))[0]!.r as { proposal: { category: string } };
      expect(r.proposal.category).toBe(c);
    }
    expect(await svcErr(db, `select public.cm_filter_propose($1, 'term', 'x term', 'en', 'nonsense', 'hold')`, [U('lucie')])).toMatch(/cm:body_invalid/);
    // an approved proposal of a new category reaches cm_filter_terms (the check accepts it) with mode on
    const pid = (await rows<{ id: number }>(db, `select id from public.cm_filter_proposals where category = 'scam'`))[0]!.id;
    await svc(db, `select public.cm_filter_decide($1, $2, true)`, [U('mingi'), pid]);
    expect(await rows(db, `select category, mode from public.cm_filter_terms where term = 'proposal scam'`)).toEqual([{ category: 'scam', mode: 'on' }]);
  });

  it('AM1-05: a self-harm help card is journalled without legal hold whatever the caller sends, and is purged like any other decision; a P0 of another category keeps it', async () => {
    const mk = (target: string, cats: string[], hold: boolean): Record<string, unknown> => ({
      surface: 'chat', verdict: 'care', effect: 'care', target_id: target, legal_hold: hold, rules: cats.map((c) => ({ id: `${c}_term`, version: 1, mode: 'on', category: c })),
    });
    await svc(db, `select public.cm_automod_log($1::jsonb)`, [JSON.stringify([
      mk('care-a', ['self_harm'], true), mk('care-b', ['self_harm', 'self_harm'], true), mk('mixed', ['self_harm', 'grooming'], true), mk('groom', ['grooming'], true), mk('norules', [], true), mk('plain', ['abuse'], false),
    ])]);
    const held = await rows<{ target_id: string; legal_hold: boolean }>(db, `select target_id, legal_hold from public.cm_automod_decisions where target_id in ('care-a', 'care-b', 'mixed', 'groom', 'norules', 'plain') order by target_id`);
    expect(held.map((x) => [x.target_id, x.legal_hold])).toEqual([['care-a', false], ['care-b', false], ['groom', true], ['mixed', true], ['norules', true], ['plain', false]]);
    // retention: the purge keeps only what is under legal hold, so the care card is deleted at 731 days with the others
    await db.exec(`insert into public.cm_automod_decisions (at, surface, verdict, legal_hold, target_id, rules) values (now() - interval '731 days', 'chat', 'care', false, 'care-old', '[{"id": "self_harm_term", "version": 1, "mode": "on", "category": "self_harm"}]'::jsonb)`);
    const r = (await svc(db, `select public.cm_automod_purge() r`))[0]!.r as { deleted: number };
    expect(r.deleted).toBeGreaterThanOrEqual(1);
    expect(await one(db, `select count(*) from public.cm_automod_decisions where target_id = 'care-old'`)).toBe(0);
  });

  it('AM1-05: an escalation or a filter report of the self_harm category is never under legal hold, the others are', async () => {
    const esc = async (cat: string, reason: string): Promise<boolean> => {
      const id = ((await svc(db, `select public.cm_automod_escalate('kpop', null, $1, $2, $3, 'chat', '{}'::jsonb) r`, [U('yuna'), cat, reason]))[0]!.r as { report_id: number }).report_id;
      return one<boolean>(db, `select legal_hold from public.cm_reports where id = $1`, [id]);
    };
    expect(await esc('self_harm', 'self_harm')).toBe(false);
    expect(await esc('grooming', 'self_harm')).toBe(false); // a self_harm reason is never held either
    expect(await esc('grooming', 'minor_risk')).toBe(true);
    expect(await esc('sasaeng', 'sasaeng')).toBe(true);
  });
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
describe('AM01 cm_report: MOD12, MOD9, MOD8, MOD2', () => {
  let db: PGlite;
  let d: SqlDriver;
  const U = (k: string): string => d.world.user[k]!;
  const send = async (k = 'yuna'): Promise<number> => {
    await d.advance(20_000);
    return ((await d.call('service', 'cm_send', { p_actor: U(k), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })) as { message: { id: number } }).message.id;
  };
  type Rep = { report_id: number; hidden: boolean; effects: { alerts?: unknown[] } };
  const report = (k: string, id: number, reason: string): Promise<Rep> =>
    d.call('service', 'cm_report', { p_actor: U(k), p_site: 'kpop', p_target_type: 'message', p_target_id: String(id), p_reason: reason }) as Promise<Rep>;
  const code = async (p: Promise<unknown>): Promise<string> => { try { await p; } catch (e) { if (e instanceof CmError) return e.code; throw e; } return 'no error'; };
  const status = (id: number): Promise<string> => one<string>(db, `select status from public.cm_messages where id = $1`, [id]);
  const joined = (who: string[], days: number): Promise<unknown> => db.exec(`update public.cm_members set joined_at = now() - interval '${days} days' where user_id = any ('{${who.map(U).join(',')}}'::uuid[])`);

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR, FILE]);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    await db.exec(SETTINGS);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  it('MOD12: a fan of 13 or 14 may report; under 13 is still refused; 15 and over as before', async () => {
    expect(await one(db, `select age_band from public.cm_profiles where user_id = $1`, [U('bean')])).toBe('13_14');
    expect(await one(db, `select age_band from public.cm_profiles where user_id = $1`, [U('kai')])).toBe('15_17');
    const rep = (k: string): Promise<Rep> => d.call('service', 'cm_report', { p_actor: U(k), p_site: 'kpop', p_target_type: 'member', p_target_id: U('sol'), p_reason: 'spam' }) as Promise<Rep>;
    const r = await rep('bean');
    expect(r.report_id).toBeGreaterThan(0);
    expect(await one(db, `select reporter_id from public.cm_reports where id = $1`, [r.report_id])).toBe(U('bean'));
    await db.exec(`update public.cm_profiles set age_band = 'u13' where user_id = '${U('bean')}'`);
    expect(await code(d.call('service', 'cm_report', { p_actor: U('bean'), p_site: 'kpop', p_target_type: 'member', p_target_id: U('mira'), p_reason: 'spam' }))).toBe('under_age');
    await db.exec(`update public.cm_profiles set age_band = '13_14' where user_id = '${U('bean')}'`);
    expect((await rep('kai')).report_id).toBeGreaterThan(0);
    // not onboarded is still refused first
    expect(await code(d.call('service', 'cm_report', { p_actor: U('jae'), p_site: 'kpop', p_target_type: 'member', p_target_id: U('mira'), p_reason: 'spam' }))).toBe('not_onboarded');
  });

  it('MOD9: a P0 fan report (minor_risk, sasaeng) is under legal hold; self_harm (AM1-05) and the others are not', async () => {
    const who = ['noor', 'sol', 'mira', 'pablo', 'hanbyul', 'kai'];
    let i = 0;
    for (const [reason, hold] of [['minor_risk', true], ['sasaeng', true], ['self_harm', false], ['spam', false], ['insult', false], ['other', false]] as const) {
      const id = await send();
      const r = await report(who[i++]!, id, reason);
      expect(await one(db, `select legal_hold from public.cm_reports where id = $1`, [r.report_id]), reason).toBe(hold);
    }
    // the public notice form: illegal is P1, no hold, as before
    const n = (await d.call('service', 'cm_report', { p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'https://kpopquiz.org/community/x', p_reason: 'illegal', p_notifier: { explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: 'f'.repeat(64) })) as { report_id: number };
    expect(await one(db, `select legal_hold from public.cm_reports where id = $1`, [n.report_id])).toBe(false);
  });

  it('by day, one sasaeng or minor_risk report from a plain member hides nothing (as before); three reporters hide', async () => {
    expect(await one(db, `select public.cm_automod_is_night()`)).toBe(false);
    const a = await send();
    expect((await report('sol', a, 'sasaeng')).hidden).toBe(false);
    expect(await status(a)).toBe('visible');
    const b = await send();
    expect((await report('noor', b, 'minor_risk')).hidden).toBe(false);
    const c = await send();
    expect((await report('noor', c, 'insult')).hidden).toBe(false);
    expect((await report('sol', c, 'insult')).hidden).toBe(false);
    expect((await report('mira', c, 'insult')).hidden).toBe(true);
    expect(await status(c)).toBe('hidden');
  });

  it('MOD8 tenure: a reporter counts only when a member of the space for report_tenure_days, not by the age of the quiz account', async () => {
    const reporters = ['noor', 'sol', 'mira'];
    await joined(reporters, 2); // members for 2 days: not counted at 7
    const a = await send();
    for (const k of reporters) expect((await report(k, a, 'insult')).hidden, k).toBe(false);
    expect(await status(a)).toBe('visible');
    await joined(reporters, 30);
    const b = await send();
    for (const k of reporters.slice(0, 2)) expect((await report(k, b, 'insult')).hidden, k).toBe(false);
    expect((await report('mira', b, 'insult')).hidden).toBe(true); // members for 30 days count
    // a young quiz account that has been a member for 30 days counts: the account age no longer matters
    await db.exec(`update public.profiles set created_at = now() - interval '1 day' where id = any ('{${reporters.map(U).join(',')}}'::uuid[])`);
    const c = await send();
    for (const k of reporters.slice(0, 2)) await report(k, c, 'insult');
    expect((await report('mira', c, 'insult')).hidden).toBe(true);
    await db.exec(`update public.profiles set created_at = now() - interval '400 days' where id = any ('{${reporters.map(U).join(',')}}'::uuid[])`);
    // the setting is read: tenure 1 day counts a 2 day member, tenure 40 days counts nobody
    await joined(reporters, 2);
    await db.exec(`update public.cm_automod_settings set value = '1'::jsonb where key = 'report_tenure_days'`);
    const e = await send();
    for (const k of reporters.slice(0, 2)) await report(k, e, 'insult');
    expect((await report('mira', e, 'insult')).hidden).toBe(true);
    await joined(reporters, 30);
    await db.exec(`update public.cm_automod_settings set value = '40'::jsonb where key = 'report_tenure_days'`);
    const f = await send();
    for (const k of reporters.slice(0, 2)) await report(k, f, 'insult');
    expect((await report('mira', f, 'insult')).hidden).toBe(false);
    await db.exec(SETTINGS);
    // a reporter who left the space (not active) does not count either, as before
    const g = await send();
    for (const k of reporters.slice(0, 2)) await report(k, g, 'insult');
    await db.exec(`update public.cm_members set status = 'left' where user_id = '${U('noor')}' and space_id = ${d.world.space.stay}`);
    expect((await report('mira', g, 'insult')).hidden).toBe(false); // two counted reporters, the one who left is not counted
    await db.exec(`update public.cm_members set status = 'active' where user_id = '${U('noor')}' and space_id = ${d.world.space.stay}`);
  });

  it('MOD8 daily cap: only the first minor_risk_reports_per_day minor_risk reports of one reporter count toward a hide', async () => {
    // noor files minor_risk reports on four messages; only the first three count, so a second reporter hides the third but not the fourth
    await d.advance(25 * 3600_000); // earlier tests filed minor_risk reports for noor: start a clean day
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) { ids.push(await send()); await report('noor', ids[i]!, 'minor_risk'); }
    expect((await report('sol', ids[3]!, 'minor_risk')).hidden).toBe(false); // noor's 4th report of the day does not count: one counted reporter
    expect(await status(ids[3]!)).toBe('visible');
    expect((await report('sol', ids[2]!, 'minor_risk')).hidden).toBe(true); // noor's 3rd counts: two counted reporters
    expect(await status(ids[2]!)).toBe('hidden');
    // a day later the count starts again
    await d.advance(25 * 3600_000);
    const later = await send();
    await report('noor', later, 'minor_risk');
    expect((await report('mira', later, 'minor_risk')).hidden).toBe(true);
    // the cap is a setting
    await d.advance(25 * 3600_000);
    await db.exec(`update public.cm_automod_settings set value = '1'::jsonb where key = 'minor_risk_reports_per_day'`);
    const x = await send(); const y = await send();
    await report('noor', x, 'minor_risk'); await report('noor', y, 'minor_risk');
    expect((await report('sol', y, 'minor_risk')).hidden).toBe(false);
    expect((await report('mira', x, 'minor_risk')).hidden).toBe(true); // noor's only counted report is x
    await db.exec(SETTINGS);
    // the cap counts minor_risk only: any number of other reasons by the same reporter count
    await d.advance(25 * 3600_000);
    const w = await send();
    const spamIds = [await send(), await send(), await send(), await send()];
    for (const s of spamIds) await report('noor', s, 'spam');
    await report('noor', w, 'spam');
    await report('sol', w, 'spam');
    expect((await report('mira', w, 'spam')).hidden).toBe(true); // three counted reporters
  });

  it('MOD2 at night: ONE counted minor_risk or sasaeng report hides at once; self_harm, other, insult and spam never do on one report', async () => {
    vi.setSystemTime(new Date(T_NIGHT));
    expect(await one(db, `select public.cm_automod_is_night()`)).toBe(true);
    const a = await send();
    const ra = await report('sol', a, 'sasaeng');
    expect(ra.hidden).toBe(true);
    expect(await status(a)).toBe('hidden');
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'hide' and automated and target_id = $1 and rule = 'R3'`, [String(a)])).toBe(1);
    expect(await one(db, `select action_id is not null from public.cm_reports where id = $1`, [ra.report_id])).toBe(true);
    const b = await send();
    expect((await report('noor', b, 'minor_risk')).hidden).toBe(true);
    expect(await status(b)).toBe('hidden');
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'hide' and automated and target_id = $1 and rule = 'R4'`, [String(b)])).toBe(1);
    expect(await d.bell('yuna')).toContain('cm_mod'); // the author is told, as with the day hide
    for (const [who, reason] of [['mira', 'self_harm'], ['pablo', 'other'], ['hanbyul', 'insult'], ['kai', 'spam'], ['sol', 'hate'], ['noor', 'spoiler']] as const) {
      const id = await send();
      expect((await report(who, id, reason)).hidden, reason).toBe(false);
      expect(await status(id), reason).toBe('visible');
    }
    // the same author is hidden by a night report, then a second reporter on a hidden item adds nothing and raises nothing
    expect(await code(report('mira', a, 'sasaeng'))).toBe('no error');
  });

  it('MOD2 at night: the reporter must count (tenure, daily cap, left the space); the P0 alert and the report are filed either way', async () => {
    await joined(['sol'], 2);
    const a = await send();
    const r = await report('sol', a, 'minor_risk');
    expect(r.hidden).toBe(false); // sol is a member for 2 days only
    expect(r.effects.alerts?.length).toBe(1);
    expect(await one(db, `select legal_hold and priority = 0 from public.cm_reports where id = $1`, [r.report_id])).toBe(true);
    await joined(['sol'], 30);
    const b = await send();
    expect((await report('sol', b, 'minor_risk')).hidden).toBe(true);
    // the daily cap: the 4th minor_risk report of the day by one reporter does not hide at night
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) ids.push(await send());
    const hid = [];
    for (const id of ids) hid.push((await report('pablo', id, 'minor_risk')).hidden);
    expect(hid).toEqual([true, true, true, false]);
  });

  it('AM1-04 at night: a reporter over minor_risk_reports_per_day sasaeng reports no longer hides at once; one under the cap still does', async () => {
    await joined(['kai', 'hanbyul'], 30);
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) ids.push(await send());
    const hid: boolean[] = [];
    for (const id of ids) hid.push((await report('kai', id, 'sasaeng')).hidden);
    expect(hid).toEqual([true, true, true, false]); // the 4th sasaeng report of the day does not count
    expect(await status(ids[3]!)).toBe('visible');
    // the count is per reason: kai's three sasaeng reports do not use up the minor_risk cap
    const m = await send();
    expect((await report('kai', m, 'minor_risk')).hidden).toBe(true);
    // another reporter, under the cap, still hides the 4th message at once
    expect((await report('hanbyul', ids[3]!, 'sasaeng')).hidden).toBe(true);
    expect(await status(ids[3]!)).toBe('hidden');
  });

  it('MOD2 follows the clock: at 08:30 the same report hides nothing; a night setting of another zone moves the night', async () => {
    vi.setSystemTime(new Date(T_MORNING));
    expect(await one(db, `select public.cm_automod_is_night()`)).toBe(false);
    const a = await send();
    expect((await report('mira', a, 'sasaeng')).hidden).toBe(false);
    // 08:30 in Paris is 16:30 in Seoul: a day window of 17:00 to 24:00 there makes it night
    await db.exec(`update public.cm_automod_settings set value = '{"day_start": "17:00", "day_end": "24:00", "tz": "Asia/Seoul"}'::jsonb where key = 'night'`);
    const b = await send();
    expect((await report('mira', b, 'sasaeng')).hidden).toBe(true);
    await db.exec(SETTINGS);
  });

  it('an hidden item is not hidden twice and the report on a member or a space never hides', async () => {
    vi.setSystemTime(new Date('2026-12-16T00:30:00Z'));
    const a = await send();
    expect((await report('sol', a, 'sasaeng')).hidden).toBe(true);
    const second = await report('noor', a, 'sasaeng');
    expect(second.hidden).toBe(false);
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'hide' and target_id = $1`, [String(a)])).toBe(1);
    const m = (await d.call('service', 'cm_report', { p_actor: U('mira'), p_site: 'kpop', p_target_type: 'member', p_target_id: U('sol'), p_reason: 'minor_risk' })) as Rep;
    expect(m.hidden).toBe(false);
    expect(await one(db, `select legal_hold from public.cm_reports where id = $1`, [m.report_id])).toBe(true);
  });
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
describe('AM01 rollback', () => {
  const STAND = `alter table public.creator_notifications drop constraint if exists creator_notifications_type_check;`;
  void STAND;
  const bodyMd5 = (db: PGlite): Promise<Record<string, string>> => rows<{ n: string; m: string }>(db, `select p.proname n, md5(p.prosrc) m from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_report', 'cm_filter_report', 'cm_filter_propose', 'cm_c03_filter_row') order by 1`)
    .then((r) => Object.fromEntries(r.map((x) => [x.n, x.m])));

  it('restores the bodies of C04 and C03 exactly, the old checks, and drops everything AM01 added; a second rollback and a new apply work', async () => {
    const base = await freshDb([...PRIOR]);
    const baseBodies = await bodyMd5(base);
    const baseCat = await catalogue(base);
    const db = await freshDb([...PRIOR, FILE, VALIDATE]);
    expect(await bodyMd5(db)).not.toEqual(baseBodies);
    await db.exec(readSql(rollbackOf(FILE)));
    expect(await bodyMd5(db)).toEqual(baseBodies);
    expect(await catalogue(db)).toBe(baseCat); // columns, indexes, constraints, function bodies, policies, triggers: C01 to C06 as before AM01
    for (const c of NEW_CATEGORIES) expect(await failure(db, `insert into public.cm_filter_terms (term, lang, category, action) values ('x', 'en', '${c}', 'hold')`)).toMatch(/category_check/);
    expect(await rows(db, `select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\\_automod\\_%'`)).toEqual([]);
    expect(await rows(db, `select relname from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_automod_rules', 'cm_automod_settings', 'cm_automod_decisions', 'cm_legacy_screen')`)).toEqual([]);
    expect(await one(db, `select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode'`)).toBe(0);
    expect(await one(db, `select bool_and(convalidated) from pg_constraint where conname = any ($1)`, [CHECKS])).toBe(true);
    await db.exec(readSql(rollbackOf(FILE))); // idempotent
    await apply(db, [FILE]);
    expect(await one(db, `select count(*) from public.cm_automod_settings`)).toBe(3);
    await db.exec(readSql(rollbackOf(FILE)));
  });

  it('the bodies the rollback restores are the ones C03 and C04 contain, byte for byte', () => {
    const grab = (src: string, name: string): string => {
      const m = new RegExp(`  execute \\$f\\$\\s*create or replace function public\\.${name}\\(.*?\\n  \\$f\\$;\\n`, 's').exec(src);
      if (!m) throw new Error(name);
      return m[0];
    };
    const rb = readSql(rollbackOf(FILE));
    const c04 = readSql('C04-safety.sql');
    const c03 = readSql('C03-posts.sql');
    for (const n of ['cm_filter_report', 'cm_report', 'cm_filter_propose']) expect(rb, n).toContain(grab(c04, n));
    expect(rb).toContain(grab(c03, 'cm_c03_filter_row'));
  });

  it('refuses with data it would lose, and says what to do', async () => {
    const db = await freshDb([...PRIOR, FILE]);
    const uid = '00000000-0000-4000-8000-0000000000c1';
    await db.exec(`insert into auth.users (id) values ('${uid}'); insert into public.profiles (id, username) values ('${uid}', 'am_rb');`);
    const rb = readSql(rollbackOf(FILE));
    await db.exec(`insert into public.cm_filter_terms (term, lang, category, action, mode) values ('shadowed', 'en', 'abuse', 'flag', 'shadow')`);
    expect(await failure(db, rb)).toMatch(/AM01 rollback refused: 1 term rows have a mode other than on/);
    await db.exec(`delete from public.cm_filter_terms where term = 'shadowed'`);
    await db.exec(`insert into public.cm_automod_decisions (surface, verdict) values ('chat', 'pass')`);
    expect(await failure(db, rb)).toMatch(/AM01 rollback refused: cm_automod_decisions holds 1 rows/);
    await db.exec(`select set_config('cm.automod_purge', 'on', true); delete from public.cm_automod_decisions where true;`);
    await db.exec(`insert into public.cm_legacy_screen (source_table, source_id, verdict) values ('verse_threads', '1', 'pass')`);
    expect(await failure(db, rb)).toMatch(/AM01 rollback refused: cm_legacy_screen holds 1 rows/);
    await db.exec(`delete from public.cm_legacy_screen where true`);
    for (const [table, col, label] of [['cm_filter_terms', 'category', 'cm_filter_terms'], ['cm_filter_hits', 'category', 'cm_filter_hits'], ['cm_filter_proposals', 'category', 'cm_filter_proposals'], ['cm_reports', 'filter_category', 'cm_reports']] as const) {
      const ins: Record<string, string> = {
        cm_filter_terms: `insert into public.cm_filter_terms (term, lang, category, action) values ('g', 'en', 'grooming', 'hold')`,
        cm_filter_hits: `insert into public.cm_filter_hits (user_id, category, channel_kind) values ('${uid}', 'grooming', 'chat')`,
        cm_filter_proposals: `insert into public.cm_filter_proposals (kind, term, lang, category, action) values ('term', 'g', 'en', 'grooming', 'hold')`,
        cm_reports: `insert into public.cm_reports (site_id, target_type, target_id, reason, priority, source, filter_category) values ('kpop', 'member', '${uid}', 'other', 2, 'filter', 'grooming')`,
      };
      await db.exec(ins[table]!);
      expect(await failure(db, rb), table).toMatch(new RegExp(`AM01 rollback refused: ${label} holds 1 rows of a new category`));
      await db.exec(`delete from public.${table} where ${col} = 'grooming'`);
    }
    expect(await failure(db, rb)).toBeNull(); // nothing left in the way
  });

  it('C04 and C05 rollbacks refuse while AM01 is applied; once AM01 is rolled back they run', async () => {
    const db = await freshDb([...PRIOR, FILE]);
    expect(await failure(db, readSql(rollbackOf('C05-growth.sql')))).toMatch(/C05 rollback refused: AM01 is still applied, roll back AM01 first/);
    expect(await failure(db, readSql(rollbackOf('C04-safety.sql')))).toMatch(/C04 rollback refused: AM01 is still applied, roll back AM01 first/);
    expect(await one(db, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname = 'cm_reports'`)).toBe(1); // the refused rollback changed nothing
    await db.exec(readSql(rollbackOf(FILE)));
    expect(await failure(db, readSql(rollbackOf('C05-growth.sql')))).toBeNull();
    expect(await failure(db, readSql(rollbackOf('C04-safety.sql')))).toBeNull();
  });
});

// ------------------------------------------------------------------------------------------------------------------------------------------------
// AM1-11: the daily jobs run from 23:50 to 00:30 UTC. AM01, AM01v and AM02 refuse to run then, in code (a raise in the DO block), and run outside it.
// The clock only moves forward (PGlite reads now() from Date).
describe('AM1-11 the 23:50 to 00:30 UTC guard of AM01, AM01v and AM02', () => {
  const FILES = ['AM01-automod.sql', 'AM01v-validate.sql', 'AM02-terms.sql'] as const;
  const WINDOW = /refused between 23:50 and 00:30 UTC/;
  let db: PGlite;
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T23:49:00Z'));
    db = await freshDb([...PRIOR, 'AM01-automod.sql']);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  it('every file raises inside the window (first and last second included), and changes nothing', async () => {
    const before = await catalogue(db);
    const terms = await one(db, `select count(*) from public.cm_filter_terms`);
    for (const at of ['2026-12-14T23:50:00Z', '2026-12-14T23:59:59Z', '2026-12-15T00:00:00Z', '2026-12-15T00:29:59Z']) {
      vi.setSystemTime(new Date(at));
      for (const f of FILES) expect(await failure(db, readSql(f)), `${f} at ${at}`).toMatch(WINDOW);
    }
    expect(await catalogue(db)).toBe(before);
    expect(await one(db, `select count(*) from public.cm_filter_terms`)).toBe(terms);
    expect(await one(db, `select count(*) from public.cm_automod_settings where key = 'am02_terms_seed'`)).toBe(0);
  });

  it('names the file in the message, and the guard is code, not a comment', () => {
    for (const [f, tag] of [['AM01-automod.sql', 'AM01'], ['AM01v-validate.sql', 'AM01v'], ['AM02-terms.sql', 'AM02']] as const) {
      const code = readSql(f).split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
      expect(code, f).toMatch(new RegExp(`raise exception '${tag}: refused between 23:50 and 00:30 UTC`));
      expect(code, f).toContain("(now() at time zone 'UTC')::time");
    }
  });

  it('every file runs at 00:30:00 UTC and later, in the day and just before the window', async () => {
    for (const at of ['2026-12-15T00:30:00Z', '2026-12-15T12:00:00Z', '2026-12-15T23:49:59Z']) {
      vi.setSystemTime(new Date(at));
      for (const f of FILES) expect(await failure(db, readSql(f)), `${f} at ${at}`).toBeNull();
    }
    expect(await one(db, `select count(*) from public.cm_automod_settings where key = 'am02_terms_seed'`)).toBe(1);
  });
});
