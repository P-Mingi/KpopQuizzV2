// AM08 (lane S-APPOINT): an appointment answers one generic refusal, and a non-owner appoints only from an approved application. PGlite, on top of C01 to C06.
// The SQL files are private (docs/community/sql of the main checkout, never in git): the suite is skipped when they are absent.
// The three probes of a non-owner admin (an adult member with no approved application, a member of 15 to 17 with no application, a member of 15 to 17 with an approved one)
// and the other refusals that depend on the person must give the same error to the byte; the owner keeps the detailed reasons and the direct appointment by name.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { APPOINT_CASES, runCase, seedWorld } from '../contract-cases';

import { SqlDriver } from './driver';
import { freshDb, one } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const DIRS = [path.join(REPO, 'docs/community/sql'), path.resolve(REPO, '../../../docs/community/sql')];
const DIR = DIRS.find((d) => ['AM08-appoint.sql', 'AM08-appoint.rollback.sql'].every((f) => existsSync(path.join(d, f))));
const priv = (f: string): string => readFileSync(path.join(DIR!, f), 'utf8');

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql'] as const;
const SIG = 'public.cm_grant_role(uuid,bigint,uuid,text)';
const T_DAY = '2026-12-14T11:00:00Z';

interface Refusal { message: string; detail: string | null; code: string | null; hint: string | null }
type Outcome = { ok: true; role: string } | { ok: false; err: Refusal };

describe.skipIf(!DIR)('AM08 appointment from an approved application', () => {
  let db: PGlite;
  let d: SqlDriver;
  const U = (k: string): string => d.world.user[k]!;
  const failure = async (sql: string): Promise<string | null> => { try { await db.exec(sql); return null; } catch (e) { return (e as Error).message; } };
  const md5 = (): Promise<string> => one<string>(db, `select md5(prosrc) from pg_proc where oid = '${SIG}'::regprocedure`);

  /** Appoints through the service role and returns the raw database error, so two refusals can be compared to the byte. */
  async function grant(actor: string, space: number, target: string, role = 'moderator'): Promise<Outcome> {
    await db.exec('set role service_role');
    try {
      const r = await db.query<{ r: { member: { role: string } } }>('select public.cm_grant_role($1, $2, $3, $4) as r', [actor, space, target, role]);
      return { ok: true, role: r.rows[0]!.r.member.role };
    } catch (e) {
      const x = e as { message: string; detail?: string; code?: string; hint?: string };
      return { ok: false, err: { message: x.message, detail: x.detail ?? null, code: x.code ?? null, hint: x.hint ?? null } };
    } finally { await db.exec('reset role'); }
  }
  const refused = (o: Outcome): Refusal => { if (o.ok) throw new Error('expected a refusal, the appointment went through'); return o.err; };
  const app = (user: string, over: { site?: string; target?: string; status?: string } = {}): Promise<unknown> =>
    db.query(`insert into public.cm_mod_applications (user_id, site_id, target, status, adult_confirmed, code_accepted_at) values ($1, $2, $3, $4, true, now())`,
      [U(user), over.site ?? 'kpop', over.target ?? 'stray-kids', over.status ?? 'accepted']);
  const clear = async (): Promise<void> => {
    await db.exec('delete from public.cm_mod_applications');
    await db.query(`update public.cm_members set role = 'member', probation_until = null where space_id = $1 and user_id = any($2::uuid[])`, [d.world.space.stay, [U('mira'), U('noor'), U('kai'), U('sol')]]);
  };
  const roleOf = (user: string, space: number): Promise<string | undefined> => db.query<{ role: string }>('select role from public.cm_members where space_id = $1 and user_id = $2', [space, U(user)]).then((r) => r.rows[0]?.role);

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR]);
    d = await SqlDriver.create(db);
    await seedWorld(d);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  let before = '';
  let after = '';

  it('the file: ONE DO block, the guard, no dash or ellipsis character, the rollback is the C01 body, the body it expects is the body of production (the C01 text)', async () => {
    const sql = priv('AM08-appoint.sql');
    const rb = priv('AM08-appoint.rollback.sql');
    expect(sql.match(/^do \$am08\$$/gm)?.length).toBe(1);
    expect(sql.match(/^end \$am08\$;$/gm)?.length).toBe(1);
    expect(rb.match(/^do \$am08r\$$/gm)?.length).toBe(1);
    for (const t of [sql, rb]) { expect(t).not.toMatch(/[\u2013\u2014\u2026]/); expect(t).toContain('23:50'); }
    before = await md5();
    expect(sql).toContain(before); // the old body is the C01 body that production runs
    expect(rb).toContain(before);
    const c01 = readFileSync(path.join(REPO, 'docs/pending-migrations/community/C01-core.sql'), 'utf8');
    const body = /create or replace function public\.cm_grant_role[\s\S]*?\nend \$\$;/.exec(c01)![0];
    expect(rb).toContain(body);
  });

  it('before AM08 (control): an admin appoints an adult member with no application, and a 16 year old gets the age reason', async () => {
    const stay = d.world.space.stay;
    expect((await grant(U('dawoon'), stay, U('mira'))).ok).toBe(true);
    const kai = refused(await grant(U('dawoon'), stay, U('kai')));
    expect(kai.message).toBe('cm:not_eligible');
    expect(kai.detail).toContain('age');
    await clear();
  });

  it('refuses between 23:50 and 00:30 UTC, file and rollback, and changes nothing', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:55:00Z'));
    expect(await failure(priv('AM08-appoint.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    expect(await failure(priv('AM08-appoint.rollback.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    vi.setSystemTime(new Date('2026-12-14T00:10:00Z'));
    expect(await failure(priv('AM08-appoint.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    vi.setSystemTime(new Date(T_DAY));
    expect(await md5()).toBe(before);
  });

  it('applies: every Verify line holds, the body is pinned, a second run changes nothing', async () => {
    expect(await failure(priv('AM08-appoint.sql'))).toBeNull();
    for (const v of verifyLines(priv('AM08-appoint.sql'))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    after = await md5();
    expect(after).not.toBe(before);
    expect(await failure(priv('AM08-appoint.sql'))).toBeNull();
    expect(await md5()).toBe(after);
    const anyOpen = await one<boolean>(db, `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.oid = '${SIG}'::regprocedure`);
    expect(anyOpen).toBe(false);
  });

  it('a non-owner admin: the three probes of the brief give the same error to the byte', async () => {
    const stay = d.world.space.stay;
    const a = refused(await grant(U('dawoon'), stay, U('mira'))); // (a) an adult member, no application
    const b = refused(await grant(U('dawoon'), stay, U('kai'))); // (b) a member of 15 to 17, no application
    await app('kai'); // (c) a member of 15 to 17 with an approved application (it should not exist, it is tested all the same)
    const c = refused(await grant(U('dawoon'), stay, U('kai')));
    expect(a.message).toBe('cm:not_eligible');
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(JSON.stringify(c)).toBe(JSON.stringify(a));
    expect(a.detail).toBe('{}');
    await clear();
  });

  it('every other refusal about the person is the same error: not a member, an unknown id, a Team account, no stamp, not onboarded, a submitted, declined or withdrawn application, another site, another space, too many spaces', async () => {
    const stay = d.world.space.stay;
    const ref = refused(await grant(U('dawoon'), stay, U('mira')));
    const same = async (label: string, o: Outcome): Promise<void> => { expect(refused(o), label).toEqual(ref); };
    // an approved application, but the person never joined the space
    await app('rin');
    await same('not a member', await grant(U('dawoon'), stay, U('rin')));
    await same('unknown id', await grant(U('dawoon'), stay, '00000000-0000-4000-8000-00000000ffff'));
    await app('team');
    await same('team account', await grant(U('dawoon'), stay, U('team')));
    // a member with an approved application, but no stamp on the site
    await app('mira');
    await db.query(`delete from public.world_memberships where user_id = $1 and site_id = 'kpop'`, [U('mira')]);
    await same('no stamp', await grant(U('dawoon'), stay, U('mira')));
    await db.query(`insert into public.world_memberships (user_id, site_id) values ($1, 'kpop')`, [U('mira')]);
    // not onboarded
    await db.query(`update public.cm_profiles set onboarded_at = null where user_id = $1`, [U('mira')]);
    await same('not onboarded', await grant(U('dawoon'), stay, U('mira')));
    await db.query(`update public.cm_profiles set onboarded_at = now() where user_id = $1`, [U('mira')]);
    // the application is not an approved one for this space
    for (const status of ['submitted', 'interview', 'declined', 'withdrawn']) {
      await db.exec('delete from public.cm_mod_applications');
      await app('mira', { status });
      await same(`status ${status}`, await grant(U('dawoon'), stay, U('mira')));
    }
    await db.exec('delete from public.cm_mod_applications');
    await app('mira', { site: 'anime' });
    await same('another site', await grant(U('dawoon'), stay, U('mira')));
    await db.exec('delete from public.cm_mod_applications');
    await app('mira', { target: 'bts' });
    await same('another space', await grant(U('dawoon'), stay, U('mira')));
    // the cap of two moderator spaces: mira holds two other spaces
    await db.exec('delete from public.cm_mod_applications');
    await app('mira');
    await db.query(`update public.cm_members set role = 'moderator' where user_id = $1 and space_id = any($2::bigint[])`, [U('mira'), [d.world.space.lounge, d.world.space.anime]]);
    await db.query(`insert into public.cm_members (space_id, user_id, role, joined_via) values ($1, $2, 'moderator', 'join') on conflict do nothing`, [d.world.space.anime, U('mira')]);
    await db.query(`update public.cm_members set role = 'moderator' where user_id = $1 and space_id = $2`, [U('mira'), d.world.space.anime]);
    await same('max spaces', await grant(U('dawoon'), stay, U('mira')));
    await db.query(`update public.cm_members set role = 'member' where user_id = $1 and space_id = any($2::bigint[])`, [U('mira'), [d.world.space.lounge, d.world.space.anime]]);
    await clear();
    expect(await roleOf('mira', stay)).toBe('member');
  });

  it('the refusals that do not depend on the person stay: unknown space, a bad role, the rank', async () => {
    const stay = d.world.space.stay;
    expect(refused(await grant(U('dawoon'), 999999, U('mira'))).message).toBe('cm:space_not_found');
    expect(refused(await grant(U('dawoon'), stay, U('mira'), 'owner')).message).toBe('cm:action_invalid');
    expect(refused(await grant(U('lucie'), stay, U('mira'))).message).toBe('cm:forbidden'); // a moderator cannot appoint
    expect(refused(await grant(U('dawoon'), stay, U('mira'), 'space_admin')).message).toBe('cm:forbidden'); // a space admin cannot make a space admin
    expect(refused(await grant(U('mira'), stay, U('noor'))).message).toBe('cm:forbidden');
  });

  it('a non-owner admin with an approved adult application appoints (probation starts, audit row, notice); the match is on the site and the space', async () => {
    const stay = d.world.space.stay;
    const grants = await one<number>(db, `select count(*)::int from public.cm_mod_actions where action = 'role_grant' and target_user = $1 and space_id = $2`, [U('mira'), stay]);
    await app('mira');
    const r = await grant(U('dawoon'), stay, U('mira'));
    expect(r).toEqual({ ok: true, role: 'moderator' });
    expect(await one<boolean>(db, `select probation_until > now() + interval '29 days' from public.cm_members where space_id = $1 and user_id = $2`, [stay, U('mira')])).toBe(true);
    expect(await one<number>(db, `select count(*)::int from public.cm_mod_actions where action = 'role_grant' and target_user = $1 and space_id = $2`, [U('mira'), stay])).toBe(grants + 1);
    await clear();
    // the target is read with the case ignored, and the slug of the group of the space counts too (the Lounge is the group general-kpop)
    await app('noor', { target: 'Stray-Kids' });
    expect((await grant(U('dawoon'), stay, U('noor'))).ok).toBe(true);
    await clear();
    await db.query(`insert into public.cm_staff (user_id, role) values ($1, 'global_admin')`, [U('kenji')]);
    await app('sol', { target: 'general-kpop' });
    expect((await grant(U('kenji'), d.world.space.lounge, U('sol'))).ok).toBe(true);
    await db.exec('delete from public.cm_mod_applications');
    await db.query(`update public.cm_members set role = 'member' where user_id = $1 and space_id = $2`, [U('sol'), d.world.space.lounge]);
    await app('sol', { target: 'lounge' });
    expect((await grant(U('kenji'), d.world.space.lounge, U('sol'))).ok).toBe(true);
    await db.query(`update public.cm_members set role = 'member' where user_id = $1 and space_id = $2`, [U('sol'), d.world.space.lounge]);
    await db.exec('delete from public.cm_mod_applications');
    await db.query(`delete from public.cm_staff where user_id = $1`, [U('kenji')]);
  });

  it('the owner keeps the direct appointment by name and the detailed reasons: an adult is appointed with no application, a 15 to 17 is refused with the age reason', async () => {
    const stay = d.world.space.stay;
    expect((await grant(U('mingi'), stay, U('mira'))).ok).toBe(true);
    const kai = refused(await grant(U('mingi'), stay, U('kai')));
    expect(kai.message).toBe('cm:not_eligible');
    expect(JSON.parse(kai.detail!)).toEqual({ reason: 'age' });
    // an approved application does not open the door to a 15 to 17 for the owner either
    await app('kai');
    expect(JSON.parse(refused(await grant(U('mingi'), stay, U('kai'))).detail!)).toEqual({ reason: 'age' });
    expect(refused(await grant(U('mingi'), stay, '00000000-0000-4000-8000-00000000ffff')).message).toBe('cm:not_found');
    expect(refused(await grant(U('mingi'), stay, U('team'))).message).toBe('cm:team_account');
    // before a space opens the owner names a volunteer who has not joined
    expect((await grant(U('mingi'), d.world.space.hub, U('mira'))).ok).toBe(true);
    await clear();
    await db.query(`update public.cm_members set role = 'member' where user_id = $1 and space_id = $2`, [U('mira'), d.world.space.hub]);
  });

  it('the rollback puts the C01 body back (same md5 as before), is idempotent, and the old behaviour returns', async () => {
    expect(await failure(priv('AM08-appoint.rollback.sql'))).toBeNull();
    expect(await md5()).toBe(before);
    for (const v of verifyLines(priv('AM08-appoint.rollback.sql'))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    expect(await failure(priv('AM08-appoint.rollback.sql'))).toBeNull();
    expect(await md5()).toBe(before);
    expect((await grant(U('dawoon'), d.world.space.stay, U('noor'))).ok).toBe(true);
    await clear();
  });

  it('applies again after the rollback, with the same body', async () => {
    expect(await failure(priv('AM08-appoint.sql'))).toBeNull();
    expect(await md5()).toBe(after);
  });

  it('the shared appointment cases of the fake store hold on the SQL with AM08 applied (one fresh database, one world per case)', async () => {
    const db2 = await freshDb([...PRIOR]);
    try {
      expect(await db2.exec(priv('AM08-appoint.sql')).then(() => null, (e: Error) => e.message)).toBeNull();
      for (const c of APPOINT_CASES) await runCase(await SqlDriver.create(db2), c);
    } finally { await db2.close(); }
  });

  // Last on purpose: it breaks the function.
  it('it stops, and changes nothing, when cm_grant_role is not the body of production, and so does the rollback', async () => {
    const original = await one<string>(db, `select pg_get_functiondef('${SIG}'::regprocedure)`);
    await failure(priv('AM08-appoint.rollback.sql'));
    const c01 = await md5();
    await db.exec(original.replace(/(AS \$function\$|AS \$\$)/, (m) => `${m}\n  -- altered by hand`));
    const tampered = await md5();
    expect(tampered).not.toBe(c01);
    expect(tampered).not.toBe(after);
    const err = await failure(priv('AM08-appoint.sql'));
    expect(err).toContain('is not the body of production');
    expect(await md5()).toBe(tampered);
    expect(await failure(priv('AM08-appoint.rollback.sql'))).toContain('neither the AM08 body nor the C01 body');
    expect(await md5()).toBe(tampered);
  });
});
