// COMMUNITY-1 S2, lane A: C01-core.sql on PGlite. Idempotency, rollback, grants, the helpers, the RPCs of identity, membership and space
// administration, and the SQL mirrors of types.ts (matrix, limits, sizes). Cases that need the rows of C02 and later files are not here.

import { beforeAll, describe, expect, it } from 'vitest';

import { LIMITS, MIN_ROLE, ROLE_RANK, SIZES } from '../types';

import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

const FILE = 'C01-core.sql';
let n = 0;
const id = (): string => `10000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

async function user(db: PGlite, name: string, opts: { stamps?: boolean; team?: boolean } = {}): Promise<string> {
  const u = id();
  await db.query('insert into auth.users (id) values ($1)', [u]);
  await db.query(`insert into public.profiles (id, username, display_name, created_at) values ($1, $2, $3, now() - interval '400 days')`, [u, name, name]);
  for (const s of opts.stamps === false ? [] : ['kpop', 'anime', 'hub']) await db.query('insert into public.world_memberships (user_id, site_id) values ($1, $2)', [u, s]);
  if (opts.team) await db.query('insert into public.editorial_accounts (user_id, display_name, beat) values ($1, $2, $2)', [u, name]);
  return u;
}
const born = (yearsAgo: number): string => `${new Date().getUTCFullYear() - yearsAgo}-01-01`;
const q = async <T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
async function as(db: PGlite, role: 'service_role' | 'authenticated' | 'anon', sql: string, params: unknown[] = [], uid?: string): Promise<{ r?: unknown; err?: string; code?: string; detail?: string }> {
  try {
    await db.exec(`set role ${role}`);
    if (uid) await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
    const res = await db.query<{ r: unknown }>(sql, params);
    return { r: res.rows[0]?.r };
  } catch (e) {
    const x = e as { message: string; code?: string; detail?: string };
    return { err: x.message, code: x.code ?? '', detail: x.detail ?? '' };
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}
const svc = (db: PGlite, sql: string, params: unknown[] = []): ReturnType<typeof as> => as(db, 'service_role', sql, params);

describe('C01-core: the file', () => {
  it('applies, applies again without a change, rolls back, applies again', async () => {
    const db = await freshDb([FILE]);
    const before = await catalogue(db);
    expect(before.length).toBeGreaterThan(5000);
    await apply(db, [FILE]);
    expect(await catalogue(db)).toBe(before);
    expect(await failure(db, readSql(rollbackOf(FILE)))).toBeNull();
    expect(await one(db, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname like 'cm\\_%'`)).toBe(0);
    expect(await one(db, `select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\\_%'`)).toBe(0);
    expect(await failure(db, readSql(rollbackOf(FILE)))).toBeNull();
    await apply(db, [FILE]);
    expect(await catalogue(db)).toBe(before);
  }, 60000);

  it('the rollback refuses while a row exists, and while a later file is applied', async () => {
    const db = await freshDb([FILE]);
    const o = await user(db, 'owner_x');
    await db.query(`insert into public.cm_staff (user_id, role) values ($1, 'owner')`, [o]);
    expect(await failure(db, readSql(rollbackOf(FILE)))).toMatch(/refused: cm_staff holds 1 row/);
    await db.exec('delete from public.cm_staff where true');
    await db.exec('create table public.cm_messages (id int)');
    expect(await failure(db, readSql(rollbackOf(FILE)))).toMatch(/cm_messages exists/);
    await db.exec('drop table public.cm_messages');
    expect(await failure(db, readSql(rollbackOf(FILE)))).toBeNull();
  }, 60000);

  it('refuses to run when a precondition is missing', async () => {
    const db = await freshDb();
    await db.exec('drop function public.is_editorial(uuid)');
    expect(await failure(db, readSql(FILE))).toMatch(/is_editorial/);
  }, 60000);
});

describe('C01-core: tables, policies, grants', () => {
  let db: PGlite;
  beforeAll(async () => { db = await freshDb([FILE]); }, 60000);

  it('the nine tables have row level security, the policies of 11.3, and no write grant for the browser roles', async () => {
    expect(await one(db, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_staff','cm_spaces','cm_channels','cm_members','cm_profiles','cm_age','cm_mod_actions','cm_sanctions','cm_member_notes') and relrowsecurity`)).toBe(9);
    const pol = await rows<{ tablename: string }>(db, `select tablename from pg_policies where schemaname = 'public' and tablename like 'cm\\_%' order by tablename`);
    expect(pol.map((p) => p.tablename)).toEqual(['cm_channels', 'cm_members', 'cm_profiles', 'cm_sanctions', 'cm_spaces', 'cm_staff']);
    for (const t of ['cm_spaces', 'cm_members', 'cm_age', 'cm_mod_actions']) {
      expect(await one(db, `select has_table_privilege('anon', 'public.${t}', 'insert') or has_table_privilege('authenticated', 'public.${t}', 'update') or has_table_privilege('authenticated', 'public.${t}', 'delete')`), t).toBe(false);
    }
    expect(await one(db, `select has_table_privilege('anon', 'public.cm_age', 'select') or has_table_privilege('authenticated', 'public.cm_mod_actions', 'select')`)).toBe(false);
  });

  it('every foreign key to profiles or auth.users is cascade or set null, never no action', async () => {
    const bad = await rows(db, `select conrelid::regclass::text as t, conname from pg_constraint where contype = 'f' and conrelid::regclass::text like 'cm\\_%' and confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and confdeltype not in ('c', 'n')`);
    expect(bad).toEqual([]);
    expect(await one(db, `select count(*) from pg_constraint where contype = 'f' and conrelid = 'public.cm_mod_actions'::regclass`)).toBe(0);
  });

  it('anon and authenticated cannot execute a write RPC or an internal helper; service_role can; the public reads are open', async () => {
    const u = await user(db, 'grant_a');
    for (const role of ['anon', 'authenticated'] as const) {
      for (const sql of [
        `select public.cm_onboard(p_actor => '${u}', p_birth_ym => date '2000-01-01', p_rules_version => 1::smallint) as r`,
        `select public.cm_join(p_actor => '${u}', p_space => 1) as r`,
        `select public.cm_space_create(p_actor => '${u}', p_site => 'kpop', p_kind => 'lounge', p_slug => 'lounge', p_name => 'x') as r`,
        `select public.cm_raise('forbidden') as r`,
        `select public.cm_notify('${u}', 'cm_role', 'kpop', 'g', null, 'r', '{}') as r`,
      ]) {
        const res = await as(db, role, sql, [], u);
        expect(res.code, `${role}: ${sql}`).toBe('42501');
      }
    }
    expect((await as(db, 'anon', 'select public.cm_list_spaces() as r')).err).toBeUndefined();
    expect((await as(db, 'anon', `select public.cm_get_space('kpop', 'nope') as r`)).r ?? null).toBeNull();
    expect((await as(db, 'anon', 'select public.cm_viewer_state(\'kpop\') as r')).code).toBe('42501');
    expect((await as(db, 'authenticated', `select public.cm_viewer_state('kpop') as r`, [], u)).err).toBeUndefined();
    const guest = await as(db, 'authenticated', `select public.cm_viewer_state('kpop') as r`);
    expect(guest.err).toBe('cm:unauthorized');
  });

  it('cm_mod_actions refuses UPDATE and DELETE, and allows them only while cm.purge is on', async () => {
    const o = await user(db, 'audit_a');
    await db.query(`select public.cm_audit_write(p_actor => $1, p_role => 'owner', p_site => 'kpop', p_space => null, p_action => 'space_create', p_target_type => 'space', p_target_id => '1')`, [o]);
    expect(await failure(db, `update public.cm_mod_actions set reason = 'x' where true`)).toBe('cm:forbidden');
    expect(await failure(db, `delete from public.cm_mod_actions where true`)).toBe('cm:forbidden');
    await db.exec(`select set_config('cm.purge', 'on', false); update public.cm_mod_actions set reason = 'ok' where true; select set_config('cm.purge', '', false)`);
    expect(await one(db, `select reason from public.cm_mod_actions limit 1`)).toBe('ok');
    const a = await rows<{ bundle_id: string }>(db, 'select bundle_id from public.cm_mod_actions');
    expect(Number(a[0]!.bundle_id)).toBeGreaterThan(0);
    await db.exec(`select set_config('cm.purge', 'on', false); delete from public.cm_mod_actions where true; select set_config('cm.purge', '', false)`);
  });
});

describe('C01-core: the SQL mirrors of types.ts', () => {
  let db: PGlite;
  beforeAll(async () => { db = await freshDb([FILE]); }, 60000);

  it('cm_min_rank equals MIN_ROLE for every key, cm_rank equals ROLE_RANK', async () => {
    for (const [k, role] of Object.entries(MIN_ROLE)) expect(await one(db, 'select public.cm_min_rank($1)', [k]), k).toBe(ROLE_RANK[role as keyof typeof ROLE_RANK]);
    expect(await one(db, `select public.cm_min_rank('nope')`)).toBeNull();
    for (const [r, v] of Object.entries(ROLE_RANK)) expect(await one(db, 'select public.cm_rank($1)', [r]), r).toBe(v);
    expect(await one(db, 'select public.cm_rank(null)')).toBe(-1);
  });

  it('cm_const equals every number of SIZES and the scalars of LIMITS', async () => {
    for (const [k, v] of Object.entries(SIZES)) expect(await one(db, 'select public.cm_const($1)', [k]), k).toBe(v);
    for (const [k, v] of Object.entries(LIMITS)) {
      if (typeof v === 'number') expect(await one(db, 'select public.cm_const($1)', [k]), k).toBe(v);
      else if (['trusted', 'raid', 'autoHide'].includes(k)) for (const [kk, vv] of Object.entries(v as Record<string, number>)) expect(await one(db, 'select public.cm_const($1)', [`${k}_${kk}`]), `${k}_${kk}`).toBe(vv);
    }
  });

  it('cm_limit_windows and cm_limit_num equal LIMITS', async () => {
    for (const kind of ['chat', 'comment', 'gif'] as const) {
      for (const tier of ['new', 'member', 'trusted', 'staff'] as const) {
        expect(await one(db, 'select public.cm_limit_windows($1, $2)', [kind, tier]), `${kind}:${tier}`).toEqual(LIMITS[kind][tier].map((w) => ({ seconds: w.seconds, max: w.max })));
      }
    }
    for (const kind of ['postsPerDay', 'reactionsPerMinute', 'reportsPerDay', 'mentions'] as const) {
      for (const tier of ['new', 'member', 'trusted', 'staff'] as const) expect(await one(db, 'select public.cm_limit_num($1, $2)', [kind, tier]), `${kind}:${tier}`).toBe(LIMITS[kind][tier]);
    }
  });

  it('cm_window_retry: free, refused with the seconds to wait, the strictest window wins', async () => {
    const w = JSON.stringify([{ seconds: 10, max: 5 }, { seconds: 600, max: 60 }]);
    expect(await one(db, `select public.cm_window_retry(array[]::timestamptz[], $1::jsonb)`, [w])).toBe(0);
    expect(await one(db, `select public.cm_window_retry(array(select now() - make_interval(secs => g) from generate_series(1, 4) g), $1::jsonb)`, [w])).toBe(0);
    // 5 in the last 10 s: the 5th newest was 5 s ago, so wait about 5 s
    expect(await one(db, `select public.cm_window_retry(array(select now() - make_interval(secs => g) from generate_series(1, 5) g), $1::jsonb)`, [w])).toBe(5);
    expect(await one(db, `select public.cm_window_retry(array(select now() - make_interval(secs => g) from generate_series(1, 5) g), $1::jsonb)`, [JSON.stringify([{ seconds: 15, max: 1 }])])).toBe(14);
  });
});

describe('C01-core: identity, membership, roles, spaces', () => {
  let db: PGlite;
  type UKey = 'owner' | 'sa' | 'mod' | 'mod2' | 'fan' | 'fan2' | 'teen' | 'kid' | 'young' | 'late' | 'team';
  const U = {} as Record<UKey, string>;
  let stay = 0;
  let lounge = 0;
  beforeAll(async () => {
    db = await freshDb([FILE]);
    // C06 widens the type list of creator_notifications; these tests run on C01 alone, so the check is lifted.
    await db.exec('alter table public.creator_notifications drop constraint creator_notifications_type_check');
    for (const k of ['owner', 'sa', 'mod', 'mod2', 'fan', 'fan2', 'teen', 'kid', 'young', 'late'] as const) U[k] = await user(db, `u_${k}`, k === 'late' ? { stamps: false } : {});
    U.team = await user(db, 'u_team', { team: true });
    await db.query(`insert into public.cm_staff (user_id, role) values ($1, 'owner')`, [U.owner]);
    await db.exec(`insert into public.groups (name, slug, site_id) values ('Stray Kids', 'stray-kids', 'kpop'), ('General K-pop', 'general-kpop', 'kpop')`);
    const gid = await one<number>(db, `select id from public.groups where slug = 'stray-kids'`);
    const g2 = await one<number>(db, `select id from public.groups where slug = 'general-kpop'`);
    lounge = (await q<{ space: { id: number } }>(db, `select public.cm_space_create(p_actor => $1, p_site => 'kpop', p_kind => 'lounge', p_slug => 'lounge', p_name => 'K-pop Lounge', p_group_id => $2) as r`, [U.owner, g2])).space.id;
    stay = (await q<{ space: { id: number } }>(db, `select public.cm_space_create(p_actor => $1, p_site => 'kpop', p_kind => 'fandom', p_slug => 'stray-kids', p_name => 'Stray Kids', p_group_id => $2) as r`, [U.owner, gid])).space.id;
    for (const [k, years] of [['owner', 38], ['sa', 36], ['mod', 33], ['mod2', 30], ['fan', 26], ['fan2', 25], ['teen', 16], ['kid', 13], ['young', 8]] as const) {
      await q(db, `select public.cm_onboard(p_actor => $1, p_birth_ym => $2::date, p_rules_version => 1::smallint) as r`, [U[k], born(years)]);
    }
  }, 60000);

  const call = (sql: string, params: unknown[] = []): ReturnType<typeof svc> => svc(db, sql, params);

  it('onboarding: the band, the lock, the age lock on a second call, bad dates, stale rules', async () => {
    const r = await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => $2::date, p_rules_version => 1::smallint, p_bell_mentions => false, p_digest_weekly => true) as r`, [U.late, born(30)]);
    expect(r.r).toEqual({ band: '18p', locked: false, start_deletion: false });
    expect((await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => date '2012-06-01', p_rules_version => 1::smallint) as r`, [U.late])).err).toBe('cm:age_locked');
    expect(await one(db, `select age_band from public.cm_profiles where user_id = $1`, [U.kid])).toBe('13_14');
    expect(await one(db, `select age_band from public.cm_profiles where user_id = $1`, [U.young])).toBe('u13');
    expect(await one(db, `select age_band from public.cm_profiles where user_id = $1`, [U.teen])).toBe('15_17');
    const t = await user(db, 'u_tmp');
    expect((await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => date '2004-06-15', p_rules_version => 1::smallint) as r`, [t])).err).toBe('cm:age_invalid');
    expect((await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => date '2090-01-01', p_rules_version => 1::smallint) as r`, [t])).err).toBe('cm:age_invalid');
    expect((await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => date '1899-01-01', p_rules_version => 1::smallint) as r`, [t])).err).toBe('cm:age_invalid');
    const stale = await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => date '2004-06-01', p_rules_version => 0::smallint) as r`, [t]);
    expect([stale.err, JSON.parse(stale.detail ?? '{}')]).toEqual(['cm:rules_stale', { current: 1 }]);
    const kid = await call(`select public.cm_onboard(p_actor => $1, p_birth_ym => $2::date, p_rules_version => 1::smallint) as r`, [t, born(5)]);
    expect(kid.r).toEqual({ band: 'u13', locked: true, start_deletion: true });
  });

  it('accept_rules and set_prefs', async () => {
    const t = await user(db, 'u_prefs');
    expect((await call(`select public.cm_accept_rules(p_actor => $1, p_version => 1::smallint) as r`, [t])).err).toBe('cm:not_onboarded');
    expect((await call(`select public.cm_set_prefs(p_actor => $1, p_digest_weekly => true) as r`, [t])).err).toBe('cm:not_onboarded');
    expect((await call(`select public.cm_accept_rules(p_actor => $1, p_version => 7::smallint) as r`, [U.fan])).err).toBe('cm:rules_stale');
    expect((await call(`select public.cm_accept_rules(p_actor => $1, p_version => 1::smallint) as r`, [U.fan])).r).toEqual({ rules_version: 1 });
    expect((await call(`select public.cm_set_prefs(p_actor => $1, p_bell_mentions => false, p_gif_autoplay => false) as r`, [U.fan])).r).toEqual({ bell_mentions: false, digest_weekly: false, gif_autoplay: false });
    expect((await call(`select public.cm_set_prefs(p_actor => $1, p_space => $2, p_space_notif => 'none') as r`, [U.fan, stay])).err).toBe('cm:not_member');
    await call(`select public.cm_set_prefs(p_actor => $1, p_bell_mentions => true, p_gif_autoplay => true) as r`, [U.fan]);
  });

  it('Team accounts and platform-banned fans are refused by every write RPC of C01, an unknown actor is unauthorized', async () => {
    const calls = [
      `cm_onboard(p_actor => $1, p_birth_ym => date '2000-01-01', p_rules_version => 1::smallint)`, `cm_accept_rules(p_actor => $1, p_version => 1::smallint)`, `cm_set_prefs(p_actor => $1)`,
      `cm_join(p_actor => $1, p_space => ${stay})`, `cm_leave(p_actor => $1, p_space => ${stay})`, `cm_channel_create(p_actor => $1, p_space => ${stay}, p_kind => 'chat', p_slug => 'x1', p_name => 'x')`,
      `cm_channel_update(p_actor => $1, p_channel => 1, p_patch => '{}')`, `cm_space_update(p_actor => $1, p_space => ${stay}, p_patch => '{}')`,
      `cm_grant_role(p_actor => $1, p_space => ${stay}, p_target => $1, p_role => 'moderator')`, `cm_revoke_role(p_actor => $1, p_space => ${stay}, p_target => $1)`,
      `cm_space_create(p_actor => $1, p_site => 'kpop', p_kind => 'lounge', p_slug => 'lounge', p_name => 'x')`, `cm_space_set_status(p_actor => $1, p_space => ${stay}, p_status => 'open')`,
      `cm_staff_set(p_actor => $1, p_user => $1)`, `cm_rules_extra_approve(p_actor => $1, p_space => ${stay}, p_approve => true)`,
    ];
    for (const c of calls) expect((await call(`select public.${c} as r`, [U.team])).err, c).toBe('cm:team_account');
    const banned = await user(db, 'u_banned');
    await db.query('update public.profiles set banned_at = now() where id = $1', [banned]);
    for (const c of calls) expect((await call(`select public.${c} as r`, [banned])).err, c).toBe('cm:platform_banned');
    for (const c of calls) expect((await call(`select public.${c} as r`, ['99999999-0000-4000-8000-000000000000'])).err, c).toBe('cm:unauthorized');
  });

  it('space creation: owner only, slugs, groups, the channels it makes', async () => {
    const g = await one<number>(db, `select id from public.groups where slug = 'stray-kids'`);
    const create = (actor: string, slug: string, kind = 'fandom', group: number | null = g): ReturnType<typeof svc> =>
      call(`select public.cm_space_create(p_actor => $1, p_site => 'kpop', p_kind => $2, p_slug => $3, p_name => 'N', p_group_id => $4) as r`, [actor, kind, slug, group]);
    expect((await create(U.sa, 'zzz')).err).toBe('cm:forbidden');
    expect((await create(U.owner, 'rules')).err).toBe('cm:slug_reserved');
    expect((await create(U.owner, 'B T S')).err).toBe('cm:slug_invalid');
    expect((await create(U.owner, 'other', 'lounge')).err).toBe('cm:slug_invalid');
    expect((await create(U.owner, 'skz')).err).toBe('cm:group_taken');
    expect((await create(U.owner, 'stray-kids')).err).toBe('cm:slug_taken');
    expect((await create(U.owner, 'wrong', 'fandom', 99999)).err).toBe('cm:target_unknown');
    expect(await rows(db, `select kind, read_role from public.cm_channels where space_id = $1 order by sort`, [stay])).toEqual([{ kind: 'board', read_role: 'public' }, { kind: 'chat', read_role: 'member' }]);
    expect(await rows(db, `select kind, read_role, min_write_role from public.cm_channels where space_id = $1 and kind = 'mod'`, [lounge])).toEqual([{ kind: 'mod', read_role: 'staff', min_write_role: 'moderator' }]);
    expect(await one(db, `select status || '/' || access from public.cm_spaces where id = $1`, [stay])).toBe('planned/invite');
  });

  it('the first volunteers are appointed without a join; probation lasts 30 days; limits on roles', async () => {
    const grant = (actor: string, target: string, role = 'moderator', space = stay): ReturnType<typeof svc> =>
      call(`select public.cm_grant_role(p_actor => $1, p_space => $2, p_target => $3, p_role => $4) as r`, [actor, space, target, role]);
    expect((await grant(U.mod, U.fan)).err).toBe('cm:forbidden');
    expect((await grant(U.owner, U.team)).err).toBe('cm:team_account');
    expect((await grant(U.owner, U.teen)).err).toBe('cm:not_eligible');
    expect((await grant(U.owner, U.late)).err).toBe('cm:no_stamp');
    expect((await grant(U.owner, U.fan, 'boss')).err).toBe('cm:action_invalid');
    const sa = await grant(U.owner, U.sa, 'space_admin');
    expect((sa.r as { member: { role: string } }).member.role).toBe('space_admin');
    expect((await grant(U.sa, U.fan)).err).toBe('cm:not_member');
    const m = (await grant(U.owner, U.mod)).r as { member: { role: string; probation_until: string; joined_via: string } };
    expect(m.member.role).toBe('moderator');
    expect(m.member.joined_via).toBe('owner');
    expect(Math.abs(Date.parse(m.member.probation_until) - Date.now() - 30 * 86400_000)).toBeLessThan(10_000);
    expect(await one(db, `select public.cm_role_in($1, $2)`, [stay, U.mod])).toBe('probation');
    expect(await one(db, `select public.cm_role_in($1, $2)`, [stay, U.sa])).toBe('space_admin');
    expect(await one(db, `select public.cm_role_in($1, $2)`, [stay, U.owner])).toBe('owner');
    expect(await one(db, `select public.cm_role_in($1, $2)`, [stay, U.fan])).toBeNull();
    expect(await one(db, `select public.cm_tier($1, $2)`, [stay, U.mod])).toBe('staff');
    // a sole space admin cannot leave; a second space admin elsewhere is refused for the same person
    expect((await call(`select public.cm_leave(p_actor => $1, p_space => $2) as r`, [U.sa, stay])).err).toBe('cm:last_admin');
    expect((await grant(U.owner, U.sa, 'space_admin', lounge)).err).toBe('cm:not_eligible');
    expect((await call(`select public.cm_revoke_role(p_actor => $1, p_space => $2, p_target => $3) as r`, [U.mod, stay, U.mod])).err).toBe('cm:forbidden');
    expect((await call(`select public.cm_revoke_role(p_actor => $1, p_space => $2, p_target => $3) as r`, [U.sa, stay, U.fan])).err).toBe('cm:not_member');
    await grant(U.owner, U.mod2);
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'role_grant'`)).toBe(3);
    // a moderator of two spaces is the limit
    await grant(U.owner, U.mod, 'moderator', lounge);
    const third = await call(`select public.cm_space_create(p_actor => $1, p_site => 'hub', p_kind => 'lounge', p_slug => 'lounge', p_name => 'Hub') as r`, [U.owner]);
    expect(third.err).toBeUndefined();
    const hub = (third.r as { space: { id: number } }).space.id;
    const lim = await grant(U.owner, U.mod, 'moderator', hub);
    expect([lim.err, JSON.parse(lim.detail ?? '{}')]).toEqual(['cm:not_eligible', { reason: 'max_spaces' }]);
  });

  it('opening needs 2 moderators (1 for a kpop Lounge); statuses move one way; the owner only', async () => {
    const st = (actor: string, space: number, status: string, access: string | null = null): ReturnType<typeof svc> =>
      call(`select public.cm_space_set_status(p_actor => $1, p_space => $2, p_status => $3, p_access => $4) as r`, [actor, space, status, access]);
    expect((await st(U.sa, stay, 'open')).err).toBe('cm:forbidden');
    expect((await st(U.owner, stay, 'resting')).err).toBe('cm:action_invalid');
    const lone = await call(`select public.cm_space_create(p_actor => $1, p_site => 'kpop', p_kind => 'fandom', p_slug => 'bts', p_name => 'BTS', p_group_id => $2) as r`, [U.owner, await one(db, `insert into public.groups (name, slug, site_id) values ('BTS', 'bts', 'kpop') returning id`)]);
    const bts = (lone.r as { space: { id: number } }).space.id;
    const missing = await st(U.owner, bts, 'open');
    expect([missing.err, JSON.parse(missing.detail ?? '{}')]).toEqual(['cm:unlock_incomplete', { missing: ['moderators:0/2'] }]);
    // CM-1b: the volunteers count (probation too) only with a verified two-step factor in auth.mfa_factors
    const vols = (await db.query<{ user_id: string }>(`select user_id from public.cm_members where space_id = $1 and status = 'active' and role <> 'member' and not exists (select 1 from public.cm_staff s where s.user_id = cm_members.user_id) order by id`, [stay])).rows.map((r) => r.user_id);
    expect(vols.length).toBeGreaterThanOrEqual(2);
    const noFactor = await st(U.owner, stay, 'open', 'open');
    expect([noFactor.err, JSON.parse(noFactor.detail ?? '{}')]).toEqual(['cm:unlock_incomplete', { missing: [`moderators:0/2`] }]);
    await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified'), ($2, 'unverified')`, [vols[0], vols[1]]);
    expect(JSON.parse((await st(U.owner, stay, 'open', 'open')).detail ?? '{}')).toEqual({ missing: ['moderators:1/2'] }); // an unverified factor is no fact
    await db.query(`update auth.mfa_factors set status = 'verified' where user_id = $1`, [vols[1]]);
    const open = (await st(U.owner, stay, 'open', 'open')).r as { space: { status: string; access: string; opened_at: string } };
    expect([open.space.status, open.space.access, typeof open.space.opened_at]).toEqual(['open', 'open', 'string']);
    expect((await st(U.owner, lounge, 'open')).err).toBeUndefined();
    expect((await st(U.owner, stay, 'planned')).err).toBe('cm:action_invalid');
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'space_open'`)).toBe(2);
    expect((await st(U.owner, stay, 'resting')).err).toBeUndefined();
    expect((await st(U.owner, stay, 'open')).err).toBeUndefined();
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'space_reopen'`)).toBe(1);
  });

  it('join: age, rules, stamp, status, invite, twice, raid guard; leave; bans', async () => {
    const join = (u: string, space = stay): ReturnType<typeof svc> => call(`select public.cm_join(p_actor => $1, p_space => $2) as r`, [u, space]);
    expect((await join(U.kid)).err).toBe('cm:under_age');
    expect((await join(U.young)).err).toBe('cm:under_age');
    expect((await join(await user(db, 'u_noonb'))).err).toBe('cm:not_onboarded');
    expect((await join(U.fan, 99999)).err).toBe('cm:space_not_found');
    expect((await join(U.late)).err).toBe('cm:no_stamp');
    const r = await join(U.fan);
    expect(r.r).toMatchObject({ space_id: stay, joined: true, role: 'member', raid_guard: false });
    expect((await join(U.fan)).r).toMatchObject({ joined: false });
    expect(await one(db, `select member_count from public.cm_spaces where id = $1`, [stay])).toBe(1 + 3);
    // an invite-only open space needs an invite
    await db.query(`update public.cm_spaces set access = 'invite' where id = $1`, [stay]);
    expect((await join(U.fan2)).err).toBe('cm:invite_required');
    expect((await join(U.owner)).err).toBeUndefined();
    await db.query(`update public.cm_spaces set access = 'open' where id = $1`, [stay]);
    // leave then join again
    expect((await call(`select public.cm_leave(p_actor => $1, p_space => $2) as r`, [U.fan, stay])).r).toEqual({ left: true });
    expect((await call(`select public.cm_leave(p_actor => $1, p_space => $2) as r`, [U.fan, stay])).err).toBe('cm:not_member');
    expect((await join(U.fan)).r).toMatchObject({ joined: true });
    // sanctions: a ban refuses a join (the audit row and the sanction are made by hand here; C04 makes them)
    const a = await one<number>(db, `select public.cm_audit_write(p_actor => $1, p_role => 'space_admin', p_site => 'kpop', p_space => $2, p_action => 'ban', p_target_type => 'member', p_target_id => $3::text, p_target_user => $3::uuid, p_rule => 'R5', p_reason => 'x', p_bundle => 77)`, [U.sa, stay, U.fan2]);
    await db.query(`insert into public.cm_sanctions (site_id, scope, space_id, user_id, kind, ends_at, action_id) values ('kpop', 'space', $1, $2, 'ban', now() + interval '7 days', $3)`, [stay, U.fan2, a]);
    const banned = await join(U.fan2);
    expect([banned.err, JSON.parse(banned.detail ?? '{}').notice]).toEqual(['cm:space_banned', 77]);
    // raid guard: 10 joins in 10 minutes slow every chat room for new members
    await db.query(`update public.cm_spaces set access = 'open' where id = $1`, [lounge]);
    for (let i = 0; i < 10; i++) {
      const x = await user(db, `u_raid${i}`);
      await q(db, `select public.cm_onboard(p_actor => $1, p_birth_ym => $2::date, p_rules_version => 1::smallint) as r`, [x, born(24)]);
      const j = await join(x, lounge);
      if (i === 9) {
        expect(j.r).toMatchObject({ joined: true, raid_guard: true });
        expect((j.r as { effects: { alerts: Array<{ kind: string }> } }).effects.alerts[0]!.kind).toBe('raid');
      }
    }
    expect(await rows(db, `select slow_temp_s, slow_temp_new_only from public.cm_channels where space_id = $1 and kind = 'chat'`, [lounge])).toEqual([{ slow_temp_s: 30, slow_temp_new_only: true }]);
  });

  it('a planned space refuses a join; a resting one too; the owner joins any', async () => {
    const hub = await one<number>(db, `select id from public.cm_spaces where site_id = 'hub'`);
    expect((await call(`select public.cm_join(p_actor => $1, p_space => $2) as r`, [U.fan, hub])).err).toBe('cm:space_not_open');
    expect((await call(`select public.cm_join(p_actor => $1, p_space => $2) as r`, [U.owner, hub])).err).toBeUndefined();
  });

  it('cm_tier: new until 72 hours and 5 visible messages, then member, then trusted', async () => {
    const t = U.fan2;
    await q(db, `select public.cm_accept_rules(p_actor => $1, p_version => 1::smallint) as r`, [t]);
    await db.query(`update public.cm_sanctions set lifted_at = now() where user_id = $1`, [t]);
    expect((await call(`select public.cm_join(p_actor => $1, p_space => $2) as r`, [t, stay])).err).toBeUndefined();
    expect(await one(db, `select public.cm_tier($1, $2)`, [stay, t])).toBe('new');
    await db.query(`update public.cm_profiles set onboarded_at = now() - interval '4 days' where user_id = $1`, [t]);
    expect(await one(db, `select public.cm_tier($1, $2)`, [stay, t])).toBe('new');
    await db.query(`update public.cm_members set visible_messages = 5 where user_id = $1 and space_id = $2`, [t, stay]);
    expect(await one(db, `select public.cm_tier($1, $2)`, [stay, t])).toBe('member');
    await db.query(`update public.cm_members set trusted_at = now() where user_id = $1 and space_id = $2`, [t, stay]);
    expect(await one(db, `select public.cm_tier($1, $2)`, [stay, t])).toBe('trusted');
    expect(await one(db, `select public.cm_tier($1, $2)`, [stay, U.team])).toBe('new');
  });

  it('cm_active_sanction and cm_assert_not_restricted: strongest first, mute allowed when asked', async () => {
    const t = U.fan;
    const act = async (action: string, bundle: number): Promise<number> => one<number>(db, `select public.cm_audit_write(p_actor => $1, p_role => 'moderator', p_site => 'kpop', p_space => $2, p_action => $3, p_target_type => 'member', p_target_id => $4::text, p_target_user => $4::uuid, p_rule => 'R2', p_reason => 'x', p_bundle => $5)`, [U.sa, stay, action, t, bundle]);
    const mute = await act('mute', 101);
    await db.query(`insert into public.cm_sanctions (site_id, scope, space_id, user_id, kind, ends_at, action_id) values ('kpop', 'space', $1, $2, 'mute', now() + interval '1 hour', $3)`, [stay, t, mute]);
    const direct = async (sql: string, params: unknown[]): Promise<{ err?: string; detail?: string }> => {
      try { await db.query(sql, params); return {}; } catch (e) { return { err: (e as Error).message, detail: (e as { detail?: string }).detail ?? '' }; }
    };
    const m = await direct(`select public.cm_assert_not_restricted($1, $2) as r`, [t, stay]);
    expect([m.err, JSON.parse(m.detail ?? '{}').rule, JSON.parse(m.detail ?? '{}').notice]).toEqual(['cm:muted', 'R2', 101]);
    expect((await direct(`select public.cm_assert_not_restricted($1, $2, true) as r`, [t, stay])).err).toBeUndefined();
    expect((await direct(`select public.cm_assert_not_restricted($1, $2) as r`, [t, lounge])).err).toBeUndefined();
    const ban = await act('community_ban', 102);
    await db.query(`insert into public.cm_sanctions (site_id, scope, user_id, kind, action_id) values ('kpop', 'community', $1, 'ban', $2)`, [t, ban]);
    const b = await direct(`select public.cm_assert_not_restricted($1, $2, true) as r`, [t, lounge]);
    expect([b.err, JSON.parse(b.detail ?? '{}')]).toEqual(['cm:community_banned', { until: null, notice: 102 }]);
    expect(await one(db, `select public.cm_active_sanction($1, $2) = (select id from public.cm_sanctions where kind = 'ban' and user_id = $1)`, [t, stay])).toBe(true);
    expect(await one(db, `select public.cm_eligible_voter($1)`, [t])).toBe('sanction');
    expect(await one(db, `select public.cm_eligible_voter($1)`, [U.team])).toBe('team');
    expect(await one(db, `select public.cm_eligible_voter($1)`, [U.kid])).toBe('age');
    expect(await one(db, `select public.cm_eligible_voter($1)`, [U.mod2])).toBeNull();
    expect(await one(db, `select public.cm_has_played($1)`, [U.mod2])).toBe(false);
    await db.query('insert into public.plays (player_id) values ($1)', [U.mod2]);
    expect(await one(db, `select public.cm_has_played($1)`, [U.mod2])).toBe(true);
    await db.query(`update public.cm_sanctions set lifted_at = now() where user_id = $1`, [t]);
  });

  it('channels: create, limits, update, archive', async () => {
    const mk = (actor: string, kind: string, slug: string, extra = ''): ReturnType<typeof svc> =>
      call(`select public.cm_channel_create(p_actor => $1, p_space => ${stay}, p_kind => $2, p_slug => $3, p_name => $3${extra}) as r`, [actor, kind, slug]);
    expect((await mk(U.mod, 'chat', 'comebacks')).err).toBe('cm:forbidden');
    expect((await mk(U.sa, 'chat', 'comebacks')).err).toBe('cm:limit_reached');
    expect((await mk(U.sa, 'chat', 'Bad Slug')).err).toBe('cm:slug_invalid');
    expect((await mk(U.sa, 'chat', 'general')).err).toBe('cm:slug_taken');
    expect((await mk(U.sa, 'event', 'comeback-week')).err).toBe('cm:body_invalid');
    const ev = await mk(U.sa, 'event', 'comeback-week', `, p_starts_at => now(), p_ends_at => now() + interval '1 day'`);
    expect(ev.err).toBeUndefined();
    const evId = (ev.r as { channel: { id: number } }).channel.id;
    expect((await mk(U.sa, 'event', 'second', `, p_starts_at => now(), p_ends_at => now() + interval '1 day'`)).detail).toBe('{"limit": 1}');
    expect((await mk(U.sa, 'event', 'long', `, p_starts_at => now(), p_ends_at => now() + interval '9 days'`)).err).toBe('cm:duration_invalid');
    const upd = (actor: string, ch: number, patch: object): ReturnType<typeof svc> => call(`select public.cm_channel_update(p_actor => $1, p_channel => $2, p_patch => $3::jsonb) as r`, [actor, ch, JSON.stringify(patch)]);
    const general = await one<number>(db, `select id from public.cm_channels where space_id = ${stay} and kind = 'chat' and slug = 'general'`);
    const board = await one<number>(db, `select id from public.cm_channels where space_id = ${stay} and kind = 'board'`);
    expect((await upd(U.fan, general, { slow_mode_s: 30 })).err).toBe('cm:forbidden');
    expect((await upd(U.sa, general, { slow_mode_s: 7 })).err).toBe('cm:body_invalid');
    expect((await upd(U.sa, board, { slow_mode_s: 30 })).err).toBe('cm:action_invalid');
    expect((await upd(U.sa, general, { starts_at: new Date().toISOString() })).err).toBe('cm:duration_invalid');
    expect((await upd(U.sa, general, { slow_mode_s: 30, topic: 'Everything Stray Kids' })).r).toMatchObject({ channel: { slow_mode_s: 30, topic: 'Everything Stray Kids' }, effects: { room_state: [{ channel_id: general }] } });
    await upd(U.sa, general, { slow_mode_s: 0, topic: null });
    expect(await one(db, `select topic from public.cm_channels where id = $1`, [general])).toBeNull();
    await upd(U.sa, evId, { status: 'archived' });
    expect(await one(db, `select count(*) from public.cm_mod_actions where action = 'channel_archive'`)).toBe(1);
    const modRoom = await one<number>(db, `select id from public.cm_channels where kind = 'mod' limit 1`);
    expect((await upd(U.owner, modRoom, { status: 'archived' })).err).toBe('cm:action_invalid');
  });

  it('space_update, the rules of the space and the owner approval', async () => {
    const up = (actor: string, patch: object): ReturnType<typeof svc> => call(`select public.cm_space_update(p_actor => $1, p_space => ${stay}, p_patch => $2::jsonb) as r`, [actor, JSON.stringify(patch)]);
    expect((await up(U.mod, { welcome: 'x' })).err).toBe('cm:forbidden');
    expect((await up(U.sa, { welcome: 'x'.repeat(281) })).err).toBe('cm:body_invalid');
    expect((await up(U.sa, { rules_extra: ['1', '2', '3', '4'] })).err).toBe('cm:rules_extra_invalid');
    expect((await up(U.sa, { rules_extra: [' '] })).err).toBe('cm:rules_extra_invalid');
    const r = (await up(U.sa, { welcome: 'Welcome to STAY space.', join_notices: false, default_tab: 'chat', rules_extra: ['Keep stream party links in the pinned post.'] })).r as { space: { rules_extra: unknown[]; rules_extra_pending: unknown[]; settings: object; welcome: string } };
    expect([r.space.rules_extra, r.space.rules_extra_pending.length, r.space.settings, r.space.welcome]).toEqual([[], 1, { join_notices: false, default_tab: 'chat' }, 'Welcome to STAY space.']);
    const ap = (actor: string, ok: boolean): ReturnType<typeof svc> => call(`select public.cm_rules_extra_approve(p_actor => $1, p_space => ${stay}, p_approve => $2) as r`, [actor, ok]);
    expect((await ap(U.sa, true)).err).toBe('cm:forbidden');
    expect(((await ap(U.owner, true)).r as { space: { rules_extra: unknown[] } }).space.rules_extra.length).toBe(1);
    expect((await ap(U.owner, true)).err).toBe('cm:action_invalid');
  });

  it('staff_set: owner only, never Team, one owner', async () => {
    const set = (actor: string, user: string, role: string | null): ReturnType<typeof svc> => call(`select public.cm_staff_set(p_actor => $1, p_user => $2, p_role => $3) as r`, [actor, user, role]);
    expect((await set(U.sa, U.fan, 'global_admin')).err).toBe('cm:forbidden');
    expect((await set(U.owner, U.team, 'global_admin')).err).toBe('cm:team_account');
    expect((await set(U.owner, U.fan, 'owner')).err).toBe('cm:forbidden');
    expect((await set(U.owner, U.fan, 'global_admin')).r).toEqual({ ok: true });
    expect(await one(db, `select public.cm_global_role($1)`, [U.fan])).toBe('global_admin');
    expect((await set(U.owner, U.owner, null)).err).toBe('cm:forbidden');
    expect((await set(U.owner, U.fan, null)).r).toEqual({ ok: true });
    expect(await one(db, `select public.cm_global_role($1)`, [U.fan])).toBeNull();
    expect((await set(U.owner, U.fan, null)).r).toEqual({ ok: true });
  });

  it('reads: list_spaces and get_space give the view, hide the staff room from a guest, show it to staff', async () => {
    const list = (await as(db, 'anon', `select public.cm_list_spaces('kpop') as r`)).r as { spaces: Array<{ slug: string; staff: Array<{ role: string }>; chat_channel_id: number; board_channel_id: number }> };
    expect(list.spaces.map((s) => s.slug)).toEqual(['lounge', 'stray-kids', 'bts']);
    const stayView = list.spaces.find((s) => s.slug === 'stray-kids')!;
    expect(stayView.staff.map((s) => s.role).sort()).toEqual(['Admin', 'Mod', 'Mod', 'Owner']);
    expect(stayView.chat_channel_id).toBeGreaterThan(0);
    const guest = (await as(db, 'anon', `select public.cm_get_space('kpop', 'lounge') as r`)).r as { channels: Array<{ kind: string }> };
    expect(guest.channels.map((c) => c.kind)).toEqual(['board', 'chat']);
    const staff = (await as(db, 'authenticated', `select public.cm_get_space('kpop', 'lounge') as r`, [], U.mod)).r as { channels: Array<{ kind: string }> };
    expect(staff.channels.map((c) => c.kind)).toEqual(['board', 'chat', 'mod']);
    expect(((await as(db, 'anon', `select public.cm_get_space('kpop', 'nope') as r`)).r ?? null)).toBeNull();
    // the browser reads through RLS: a guest sees no staff channel row and no non-staff member row
    await db.exec('set role anon');
    const chans = await rows(db, `select kind from public.cm_channels order by id`);
    const mem = await rows(db, `select role from public.cm_members`);
    await db.exec('reset role');
    expect(chans.some((c) => c.kind === 'mod')).toBe(false);
    expect(mem.every((m) => m.role !== 'member')).toBe(true);
    expect(await as(db, 'anon', 'select count(*) as r from public.cm_age').then((x) => x.code)).toBe('42501');
  });

  it('viewer_state: onboarded, age lock, rules, sanctions, spaces with tier and dot, unread count', async () => {
    const vs = async (u: string): Promise<Record<string, any>> => (await as(db, 'authenticated', `select public.cm_viewer_state('kpop') as r`, [], u)).r as Record<string, any>;
    const fan = await vs(U.fan);
    expect(fan).toMatchObject({ onboarded: true, age_lock: 'none', rules: { version: 1, accepted_version: 1, current: true }, staff_role: null, is_staff: false });
    // R-C-21: the two dates of "Your record" are the stored ones, as ISO UTC text with milliseconds.
    const accepted = await one<string>(db, `select public.cm_iso(rules_accepted_at) from public.cm_profiles where user_id = $1`, [U.fan]);
    const declared = await one<string>(db, `select public.cm_iso(declared_at) from public.cm_age where user_id = $1`, [U.fan]);
    expect(accepted).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(declared).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect([fan.rules_accepted_at, fan.age_declared_at]).toEqual([accepted, declared]);
    expect(fan.spaces.map((s: { slug: string }) => s.slug)).toEqual(['stray-kids']);
    expect(fan.spaces[0]).toMatchObject({ role: 'member', tier: 'new', unread_dot: false, notif: 'mentions', gif_can: false, probation: false });
    expect((await vs(U.kid)).age_lock).toBe('under_15');
    expect((await vs(U.young)).age_lock).toBe('under_13');
    expect((await vs(U.owner))).toMatchObject({ staff_role: 'owner', is_staff: true });
    expect((await vs(U.mod)).spaces[0]).toMatchObject({ role: 'moderator', probation: true, tier: 'staff', gif_can: true });
    const none = await vs(await user(db, 'u_nostate'));
    expect(none).toMatchObject({ onboarded: false, age_lock: 'none', rules_accepted_at: null, age_declared_at: null, rules: { accepted_version: null, current: false }, prefs: { bell_mentions: true, digest_weekly: false, gif_autoplay: true }, spaces: [] });
    const a = await one<number>(db, `select public.cm_audit_write(p_actor => $1, p_role => 'moderator', p_site => 'kpop', p_space => $2, p_action => 'mute', p_target_type => 'member', p_target_id => $3::text, p_target_user => $3::uuid, p_rule => 'R5', p_reason => 'x', p_bundle => 201)`, [U.sa, stay, U.fan]);
    await db.query(`insert into public.cm_sanctions (site_id, scope, space_id, user_id, kind, ends_at, action_id) values ('kpop', 'space', $1, $2, 'mute', now() + interval '1 hour', $3)`, [stay, U.fan, a]);
    expect((await vs(U.fan)).sanctions).toMatchObject([{ kind: 'mute', scope: 'space', rule: 'R5', notice_id: 201, space_id: stay }]);
    expect((await as(db, 'authenticated', `select public.cm_viewer_state('kpop') as r`)).detail).toContain('{}');
  });

  it('cm_notify: coalesces replies, respects the two alerts, never to self or a Team account', async () => {
    const note = async (to: string, type: string, actor: string | null, community = true): Promise<boolean> =>
      one<boolean>(db, `select public.cm_notify($1, $2, 'kpop', 'reply:message:1', $3, 'message:9', '{"space_id": 1}'::jsonb, $4, $5)`, [to, type, actor, community, stay]);
    const fan2 = U.fan2;
    expect(await note(fan2, 'cm_reply', U.fan)).toBe(true);
    expect(await note(fan2, 'cm_reply', U.mod)).toBe(true);
    expect(await one(db, `select count(*) from public.creator_notifications where user_id = $1 and type = 'cm_reply'`, [fan2])).toBe(1);
    expect(await one(db, `select jsonb_array_length(sources) from public.creator_notifications where user_id = $1`, [fan2])).toBe(2);
    expect(await note(fan2, 'cm_mention', U.fan)).toBe(true);
    expect(await note(fan2, 'cm_mention', U.fan)).toBe(true);
    expect(await one(db, `select count(*) from public.creator_notifications where user_id = $1 and type = 'cm_mention'`, [fan2])).toBe(2);
    expect(await note(fan2, 'cm_reply', fan2)).toBe(false);
    expect(await note(U.team, 'cm_reply', U.fan)).toBe(false);
    await db.query(`update public.cm_profiles set bell_mentions = false where user_id = $1`, [fan2]);
    expect(await note(fan2, 'cm_reply', U.fan)).toBe(false);
    expect(await note(fan2, 'cm_role', U.fan, false)).toBe(true);
    await db.query(`update public.cm_profiles set bell_mentions = true where user_id = $1`, [fan2]);
    await db.query(`update public.cm_members set notif = 'none' where user_id = $1 and space_id = $2`, [fan2, stay]);
    expect(await note(fan2, 'cm_comment', U.fan)).toBe(false);
  });

  it('cm_fx_add, cm_iso, cm_raise, cm_author, cm_can_read_channel, cm_is_staff_of_site, cm_global_role', async () => {
    expect(await one(db, `select public.cm_fx_add(public.cm_fx_add('{}'::jsonb, 'pings', '{"a":1}'), 'pings', '{"a":2}')`)).toEqual({ pings: [{ a: 1 }, { a: 2 }] });
    expect(await one(db, `select public.cm_iso('2026-11-24 12:00:00+00'::timestamptz)`)).toBe('2026-11-24T12:00:00.000Z');
    expect(await one(db, `select public.cm_iso(null)`)).toBeNull();
    const e = await failure(db, `select public.cm_raise('slow_mode', '{"retry_after": 18}')`);
    expect(e).toBe('cm:slow_mode');
    expect(await one(db, `select public.cm_author($1, $2)`, [U.mod, stay])).toMatchObject({ handle: 'u_mod', name: 'u_mod', flair: 'Mod', avatar: null });
    expect(await one(db, `select public.cm_author($1, $2) ->> 'flair'`, [U.owner, stay])).toBe('Owner');
    expect(await one(db, `select public.cm_author($1, $2)`, ['99999999-0000-4000-8000-000000000000', stay])).toBeNull();
    const general = await one<number>(db, `select id from public.cm_channels where space_id = ${stay} and kind = 'chat' and slug = 'general'`);
    const board = await one<number>(db, `select id from public.cm_channels where space_id = ${stay} and kind = 'board'`);
    const mods = await one<number>(db, `select id from public.cm_channels where kind = 'mod' limit 1`);
    expect(await one(db, `select public.cm_can_read_channel($1, null)`, [board])).toBe(true);
    expect(await one(db, `select public.cm_can_read_channel($1, null)`, [general])).toBe(false);
    expect(await one(db, `select public.cm_can_read_channel($1, $2)`, [general, U.owner])).toBe(true);
    expect(await one(db, `select public.cm_can_read_channel($1, $2)`, [general, U.late])).toBe(false);
    expect(await one(db, `select public.cm_can_read_channel($1, $2)`, [mods, U.mod])).toBe(true);
    expect(await one(db, `select public.cm_can_read_channel($1, $2)`, [mods, U.fan2])).toBe(false);
    expect(await one(db, `select public.cm_is_staff_of_site('kpop', $1)`, [U.mod])).toBe(true);
    expect(await one(db, `select public.cm_is_staff_of_site('anime', $1)`, [U.mod])).toBe(false);
    expect(await one(db, `select public.cm_global_role($1)`, [U.owner])).toBe('owner');
  });

  it('public reads of staff and member rows leave out the private columns (security review F2)', async () => {
    const r = await as(db, 'anon', 'select role from public.cm_staff');
    expect(r.err).toBeUndefined();
    for (const col of ['note', 'granted_by']) expect((await as(db, 'anon', `select ${col} from public.cm_staff`)).err, col).toMatch(/permission denied/);
    for (const col of ['last_seen_at', 'probation_until', 'last_staff_action_at']) expect((await as(db, 'authenticated', `select ${col} from public.cm_members`)).err, col).toMatch(/permission denied/);
    expect((await as(db, 'authenticated', 'select role, joined_at from public.cm_members')).err).toBeUndefined();
  });
});
