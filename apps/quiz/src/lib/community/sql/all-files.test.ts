// COMMUNITY-1 S2: the files C01 to C07 together. Applied in order, then again (a second run changes nothing), then rolled back in
// reverse order on the empty database: no cm_* object is left and the notification type check and gate are the live ones again.

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { apply, catalogue, freshDb, LIVE_GATE, LIVE_TYPE_CHECK, one, readSql, rollbackOf, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const ORDER = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql', 'C07-deletion.sql'] as const;
const PROD = { run: '6f3228ecfef0fbd97a8c9444494d5d82', purge: '476523d31dd35babb915b880dead29e9', admin: 'b166900ee8a1172bc9269135e9d83873' };
const STAND_INS = `
create function public.passport_run_deletion(p_user uuid, p_dry_run boolean) returns jsonb language plpgsql as $$ begin return public.admin_delete_account(p_user, false, p_dry_run); end $$;
create function public.passport_world_purge(p_user uuid, p_site text, p_keep boolean, p_dry boolean) returns jsonb language plpgsql as $$ begin return '{}'::jsonb; end $$;
create function public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean) returns jsonb language plpgsql as $$
begin if not p_dry_run then delete from auth.users where id = p_user; end if; return '{}'::jsonb; end $$;
`;

async function sqlFor(d: PGlite, file: string): Promise<string> {
  const md5 = async (sig: string): Promise<string> => one<string>(d, `select md5(pg_get_functiondef('${sig}'::regprocedure))`);
  return readSql(file).replaceAll(PROD.run, await md5('public.passport_run_deletion(uuid,boolean)')).replaceAll(PROD.purge, await md5('public.passport_world_purge(uuid,text,boolean,boolean)'))
    .replaceAll(PROD.admin, await md5('public.admin_delete_account(uuid,boolean,boolean)'));
}

/** The RPCs of the contract that AM01-automod.sql defines (the C01 to C07 chain does not have them; the AM chain below checks them). */
const AM01_RPCS: readonly string[] = ['cm_automod_log', 'cm_automod_escalate', 'cm_automod_rule_set', 'cm_automod_overview', 'cm_automod_purge'];

/** The three RPCs of CM-ST01 (stickers). Their SQL files are not in the chain of this test (they are applied in prod, not kept in the repository), so the chain cannot define them. */
const ST01_RPCS: readonly string[] = ['cm_sticker_list', 'cm_sticker_sync', 'cm_sticker_seen'];
/** The grants the contract gives them, checked below against the contract itself; in production they are checked by the Verify lines of CM-ST01 and by FINAL-VERIFY.sql. */
const ST01_GRANTS: Readonly<Record<string, string>> = { cm_sticker_list: 'public', cm_sticker_sync: 'service', cm_sticker_seen: 'service' };

async function expectContractRpcs(db: PGlite, names: (n: string) => boolean): Promise<number> {
  const { CM_RPC_GRANTS } = await import('../contract.types');
  let n = 0;
  for (const [name, grant] of Object.entries(CM_RPC_GRANTS)) {
    if (!names(name) || ST01_RPCS.includes(name)) continue;
    const r = await rows<{ s: boolean; a: boolean; n: boolean }>(db, `select has_function_privilege('service_role', p.oid, 'execute') s, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [name]);
    expect(r.length, name).toBeGreaterThan(0);
    for (const x of r) {
      if (grant === 'service') expect([x.s, x.a, x.n], name).toEqual([true, false, false]);
      else if (grant === 'authenticated') expect([x.a, x.n], name).toEqual([true, false]);
      else expect([x.a, x.n], name).toEqual([true, true]);
    }
    n += 1;
  }
  return n;
}

describe('C01 to C07 in order, twice, and rolled back', () => {
  let db: PGlite;
  let liveGateMd5 = '';
  beforeAll(async () => {
    db = await freshDb();
    await db.exec(STAND_INS);
    liveGateMd5 = await one<string>(db, `select md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))`);
    for (const f of ORDER) await db.exec(await sqlFor(db, f));
  });

  it('creates the 40 tables of the contract less the ones of C08, with RLS on', async () => {
    const t = await rows<{ relname: string; relrowsecurity: boolean }>(db, `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'cm\\_%' order by 1`);
    expect(t.length).toBe(40);
    expect(t.every((x) => x.relrowsecurity)).toBe(true);
  });

  it('defines every RPC of the contract but the five of AM01, with the grant the contract says', async () => {
    const { CM_RPC_GRANTS } = await import('../contract.types');
    for (const [name, grant] of Object.entries(CM_RPC_GRANTS)) {
      if (AM01_RPCS.includes(name) || ST01_RPCS.includes(name)) continue;
      const r = await rows<{ s: boolean; a: boolean; n: boolean }>(db, `select has_function_privilege('service_role', p.oid, 'execute') s, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [name]);
      expect(r.length, name).toBeGreaterThan(0);
      for (const x of r) {
        if (grant === 'service') expect([x.s, x.a, x.n], name).toEqual([true, false, false]);
        else if (grant === 'authenticated') expect([x.a, x.n], name).toEqual([true, false]);
        else expect([x.a, x.n], name).toEqual([true, true]);
      }
    }
  });

  it('the ST01 exclusion is exactly the 3 sticker RPCs of the contract, with their grants, and the chain defines none of them', async () => {
    const { CM_RPC_GRANTS } = await import('../contract.types');
    const three = ['cm_sticker_list', 'cm_sticker_seen', 'cm_sticker_sync'];
    expect([...ST01_RPCS].sort()).toEqual(three);
    expect(Object.keys(CM_RPC_GRANTS).filter((n) => n.startsWith('cm_sticker_')).sort()).toEqual(three);
    expect(ST01_RPCS.every((n) => ST01_GRANTS[n] === (CM_RPC_GRANTS as Record<string, string>)[n])).toBe(true);
    // If a file of the chain ever defines one of them, the exclusion must go and the grant check above applies to it.
    expect(await rows(db, `select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\\_sticker\\_%'`)).toEqual([]);
  });

  it('every file a second time changes nothing', async () => {
    const before = await catalogue(db);
    for (const f of ORDER) await db.exec(await sqlFor(db, f));
    expect(await catalogue(db)).toEqual(before);
  });

  it('tests/c07-erase.sql (o1-dev) passes here too, on a space made by the RPCs (own database: the audit log keeps its row)', async () => {
    const d = await freshDb();
    await d.exec(STAND_INS);
    for (const f of ORDER) await d.exec(await sqlFor(d, f));
    await d.exec(`
      insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000a1');
      insert into public.profiles (id, username) values ('00000000-0000-4000-8000-0000000000a1', 'cm_owner_fixture');
      insert into public.cm_staff (user_id, role) values ('00000000-0000-4000-8000-0000000000a1', 'owner');
      insert into public.groups (name, slug, site_id) values ('Fixture Group', 'fixture-group', 'kpop');
      select public.cm_space_create(p_actor => '00000000-0000-4000-8000-0000000000a1', p_site => 'kpop', p_kind => 'fandom', p_group_id => (select id from public.groups where slug = 'fixture-group'), p_slug => 'fixture-space', p_name => 'Fixture');
    `);
    try { await d.exec(readSql('tests/c07-erase.sql')); } finally { await d.exec('rollback').catch(() => undefined); }
  });

  it('the rollbacks in reverse order empty the database of the community', async () => {
    for (const f of [...ORDER].reverse()) await db.exec(readSql(rollbackOf(f)));
    expect(await rows(db, `select relname from pg_class where relnamespace = 'public'::regnamespace and relname like 'cm\\_%'`)).toEqual([]);
    expect(await rows(db, `select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\\_%'`)).toEqual([]);
    expect(await rows(db, `select policyname from pg_policies where policyname like 'cm\\_%'`)).toEqual([]);
    expect(await one<string>(db, `select pg_get_constraintdef(oid) from pg_constraint where conname = 'creator_notifications_type_check'`)).toBe(`${LIVE_TYPE_CHECK.trim()} NOT VALID`); // CM-1b CMB7: the rollbacks leave the check NOT VALID, C06v-validate.sql validates it
    expect(await one<string>(db, `select md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))`)).toBe(liveGateMd5);
    expect(LIVE_GATE.length).toBeGreaterThan(100);
  });

  it('and the files apply again after the rollbacks', async () => {
    // CM-1b CMB7: still NOT VALID here (no C06v paste in between): C06 reads the definition without the suffix and applies again.
    await apply(db, []);
    for (const f of ORDER) await db.exec(await sqlFor(db, f));
    expect(await one(db, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'cm\\_%'`)).toBe(40);
  });
});

// AUTOMOD-1: the same chain with AM01, AM01v and AM02 on top. The 40 tables become 44 (rules, settings, decisions, legacy screen).
const AM_ORDER = [...ORDER, 'AM01-automod.sql', 'AM01v-validate.sql', 'AM02-terms.sql'] as const;

describe('C01 to C07 and AM01 to AM02 in order, twice, and rolled back', () => {
  let db: PGlite;
  let liveGateMd5 = '';
  beforeAll(async () => {
    db = await freshDb();
    await db.exec(STAND_INS);
    liveGateMd5 = await one<string>(db, `select md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))`);
    for (const f of AM_ORDER) await db.exec(await sqlFor(db, f));
  });

  it('creates the 44 tables with RLS on, and the four of AUTOMOD-1 have no policy', async () => {
    const t = await rows<{ relname: string; relrowsecurity: boolean }>(db, `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'cm\\_%'`);
    expect(t.length).toBe(44);
    expect(t.filter((x) => !x.relrowsecurity)).toEqual([]);
    expect(await one(db, `select count(*) from pg_policies where tablename in ('cm_automod_rules', 'cm_automod_settings', 'cm_automod_decisions', 'cm_legacy_screen')`)).toBe(0);
  });

  it('defines every RPC of the contract, the five of AM01 included, with the grant the contract says', async () => {
    const { CM_RPC_GRANTS } = await import('../contract.types');
    for (const name of AM01_RPCS) expect(Object.keys(CM_RPC_GRANTS), name).toContain(name);
    expect(await expectContractRpcs(db, () => true)).toBe(Object.keys(CM_RPC_GRANTS).length - ST01_RPCS.length);
  });

  it('every file a second time changes nothing', async () => {
    const before = await catalogue(db);
    for (const f of AM_ORDER) await db.exec(await sqlFor(db, f));
    expect(await catalogue(db)).toEqual(before);
  });

  it('the rollbacks in reverse order empty the database of the community, and the files apply again', async () => {
    for (const f of [...AM_ORDER].reverse()) await db.exec(readSql(rollbackOf(f)));
    expect(await rows(db, `select relname from pg_class where relnamespace = 'public'::regnamespace and relname like 'cm\\_%'`)).toEqual([]);
    expect(await rows(db, `select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\\_%'`)).toEqual([]);
    expect(await one<string>(db, `select md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))`)).toBe(liveGateMd5);
    for (const f of AM_ORDER) await db.exec(await sqlFor(db, f));
    expect(await one(db, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'cm\\_%'`)).toBe(44);
  });
});
