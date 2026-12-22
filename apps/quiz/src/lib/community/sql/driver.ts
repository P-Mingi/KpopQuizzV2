// COMMUNITY-1 S2 (lane A): the `CaseDriver` over PGlite. It runs the 63 shared cases of contract-cases.ts against the SQL files:
// the same cases that run on the fake store. Time moves by shifting every timestamptz column back (the SQL reads now() and
// nothing else), the identity is the Postgres role plus `request.jwt.claim.sub`, an error is `cm:<code>` plus a JSON detail.

import { CAST } from '../contract-cases';
import { CmError, isCmErrorCode } from '../types';

import { rows } from './harness';

import type { CaseDriver, Who, World } from '../contract-cases';
import { CM_RPC_PARAMS } from '../contract.types';
import type { RpcName } from '../contract.types';
import type { CmErrorCode } from '../types';
import type { PGlite } from '@electric-sql/pglite';

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
type Site = 'kpop' | 'anime' | 'hub';

/** `cm:<code>` and its JSON detail, or the grant error, as a CmError; anything else is rethrown. */
export function toCmError(e: unknown): unknown {
  const err = e as { message?: string; detail?: string; code?: string };
  const m = /^cm:([a-z0-9_]+)$/.exec(err.message ?? '');
  if (m && isCmErrorCode(m[1]!)) {
    let fields: Record<string, unknown> = {};
    try { if (err.detail) fields = JSON.parse(err.detail) as Record<string, unknown>; } catch { /* no detail */ }
    return new CmError(m[1] as CmErrorCode, fields);
  }
  if (err.code === '42501' || /permission denied/i.test(err.message ?? '')) return new CmError('permission_denied');
  return e;
}

const RESET_SQL = `
do $r$ declare t text; begin
  perform set_config('cm.purge', 'on', true);
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'cm\\_%' loop
    execute format('truncate table public.%I restart identity cascade', t);
  end loop;
  if to_regclass('public.cm_bundle_seq') is not null then perform setval('public.cm_bundle_seq', 1, false); end if;
  truncate table public.creator_notifications, public.plays, public.world_memberships, public.editorial_accounts, public.notification_prefs, public.profiles, public.groups restart identity cascade;
  delete from auth.users where true;
end $r$;
reset role;
`;

export class SqlDriver implements CaseDriver {
  world: World = { user: {}, space: { lounge: 0, stay: 0, anime: 0, hub: 0 }, channel: { lounge_general: 0, lounge_board: 0, lounge_mods: 0, stay_general: 0, stay_board: 0, anime_general: 0, anime_board: 0, anime_mods: 0 }, group: { 'stray-kids': 0, bts: 0, 'general-kpop': 0, 'anime-mix': 0 } };
  private constructor(readonly db: PGlite) {}

  /** Empties every table the cases touch, then inserts the cast, the groups and the owner row. */
  static async create(db: PGlite): Promise<SqlDriver> {
    const d = new SqlDriver(db);
    await d.reset();
    return d;
  }

  private async reset(): Promise<void> {
    const db = this.db;
    await db.exec(RESET_SQL);
    const U = this.world.user;
    let i = 0;
    for (const [key, c] of Object.entries(CAST)) {
      i += 1;
      const id = uuid(i);
      U[key] = id;
      await db.query('insert into auth.users (id) values ($1)', [id]);
      await db.query(
        `insert into public.profiles (id, username, display_name, created_at, banned_at) values ($1, $2, $3, now() - interval '400 days', case when $4::boolean then now() else null end)`,
        [id, c.handle, c.handle.split('_')[0]!.replace(/^./, (x) => x.toUpperCase()), !!c.banned],
      );
      if (c.team) await db.query('insert into public.editorial_accounts (user_id, display_name, beat, active) values ($1, $2, $3, true)', [id, c.handle, 'team']);
      else await db.query('insert into public.plays (player_id) select $1 from generate_series(1, 30)', [id]);
      for (const site of ['kpop', 'anime', 'hub'] as const) {
        if (site !== 'kpop' && c.team) continue;
        if (['jae', 'fresh', 'tiny'].includes(key)) continue;
        await db.query('insert into public.world_memberships (user_id, site_id) values ($1, $2)', [id, site]);
      }
    }
    const groups: Array<[keyof World['group'], string, Site]> = [['stray-kids', 'Stray Kids', 'kpop'], ['bts', 'BTS', 'kpop'], ['general-kpop', 'General K-pop', 'kpop'], ['anime-mix', 'Anime Mix', 'anime']];
    for (const [slug, name, site] of groups) this.world.group[slug] = await this.addGroup({ slug, name, site_id: site });
    await db.query(`insert into public.cm_staff (user_id, role, granted_at) values ($1, 'owner', now())`, [U.mingi]);
  }

  async call(who: Who, name: RpcName, args: unknown): Promise<unknown> {
    const db = this.db;
    const a = (args ?? {}) as Record<string, unknown>;
    const known = new Set<string>(CM_RPC_PARAMS[name]);
    const keys = Object.keys(a).filter((k) => a[k] !== undefined && known.has(k));
    const params = keys.map((k) => {
      const v = a[k];
      if (v === null) return null;
      if (Array.isArray(v) && k === 'p_report_ids') return `{${v.join(',')}}`;
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    });
    const sql = `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
    try {
      if (who === 'service') await db.exec('set role service_role');
      else if (who === 'anon') await db.exec('set role anon');
      else { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [this.world.user[who]]); await db.exec('set role authenticated'); }
      const res = await db.query<{ r: unknown }>(sql, params);
      return res.rows[0]?.r ?? null;
    } catch (e) {
      throw toCmError(e);
    } finally {
      await db.exec('reset role');
      await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
    }
  }

  private shiftSql: string | null = null;
  async advance(ms: number): Promise<void> {
    if (!this.shiftSql) {
      const cols = await rows<{ t: string; c: string }>(this.db, `
        select c.table_name as t, c.column_name as c from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
         where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.data_type = 'timestamp with time zone' and c.is_generated = 'NEVER'
           and (c.table_name like 'cm\\_%' or c.table_name in ('profiles', 'plays', 'creator_notifications', 'world_memberships'))`);
      this.shiftSql = cols.map((x) => `update public.${x.t} set ${x.c} = ${x.c} - interval '__S__ seconds' where ${x.c} is not null;`).join('\n');
    }
    await this.db.exec(`select set_config('cm.purge', 'on', true), set_config('cm.automod_purge', 'on', true);\n${this.shiftSql.replaceAll('__S__', String(ms / 1000))}`);
  }
  now(): number { return Date.now(); }

  async setTrusted(user: string, space: keyof World['space']): Promise<void> {
    await this.db.query('update public.cm_members set trusted_at = now() where user_id = $1 and space_id = $2', [this.world.user[user], this.world.space[space]]);
  }
  async setAccountAge(user: string, ms: number): Promise<void> {
    await this.db.query(`update public.profiles set created_at = now() - make_interval(secs => $2::double precision) where id = $1`, [this.world.user[user], ms / 1000]);
  }
  async setPlayed(user: string, played: boolean): Promise<void> {
    await this.db.query('delete from public.plays where player_id = $1', [this.world.user[user]]);
    if (played) await this.db.query('insert into public.plays (player_id) select $1 from generate_series(1, 30)', [this.world.user[user]]);
  }
  async setPlays(user: string, n: number): Promise<void> {
    await this.db.query('delete from public.plays where player_id = $1', [this.world.user[user]]);
    if (n > 0) await this.db.query('insert into public.plays (player_id) select $1 from generate_series(1, $2::int)', [this.world.user[user], n]);
  }
  async addGroupPlays(group: keyof World['group'], n: number, daysAgo: number): Promise<void> {
    const q = await this.db.query<{ id: string }>('insert into public.quizzes (group_id, creator_id) values ($1, $2) returning id', [this.world.group[group], this.world.user.mingi]);
    await this.db.query(`insert into public.plays (quiz_id, created_at) select $1, now() - make_interval(days => $3::int) from generate_series(1, $2::int)`, [q.rows[0]!.id, n, daysAgo]);
  }
  async addSeries(group: keyof World['group']): Promise<void> { await this.db.query('insert into public.series (group_id) values ($1) on conflict do nothing', [this.world.group[group]]); }
  async setTwoStep(user: string, on: boolean): Promise<void> {
    await this.db.query('delete from auth.mfa_factors where user_id = $1', [this.world.user[user]]);
    if (on) await this.db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [this.world.user[user]]);
  }
  async setProfile(user: string, p: { bio?: string; xp?: number; site?: Site; bias?: string; pinned?: string }): Promise<void> {
    const u = this.world.user[user];
    await this.db.query('update public.profiles set bio = coalesce($2, bio), bias = coalesce($3, bias) where id = $1', [u, p.bio ?? null, p.bias ?? null]);
    if (p.xp !== undefined) {
      if (!p.site || p.site === 'kpop') await this.db.query('update public.profiles set xp = $2 where id = $1', [u, p.xp]);
      else await this.db.query('update public.world_memberships set xp = $3 where user_id = $1 and site_id = $2', [u, p.site, p.xp]);
    }
    if (p.pinned !== undefined) await this.db.query('update public.profiles set pinned_badge_id = $2 where id = $1', [u, p.pinned]);
  }
  async addUserPlay(user: string, group: keyof World['group'], daysAgo: number): Promise<void> {
    const q = await this.db.query<{ id: string }>('insert into public.quizzes (group_id, creator_id) values ($1, $2) returning id', [this.world.group[group], this.world.user.mingi]);
    await this.db.query(`insert into public.plays (quiz_id, player_id, created_at) values ($1, $2, now() - make_interval(days => $3::int))`, [q.rows[0]!.id, this.world.user[user], daysAgo]);
  }
  async bellTitles(user: string): Promise<string[]> {
    const r = await this.db.query<{ title: string }>(`select title from public.creator_notifications where user_id = $1 and type like 'cm\\_%' order by created_at, id`, [this.world.user[user]]);
    return r.rows.map((x) => x.title);
  }
  async bellActors(user: string): Promise<Array<string | null>> {
    const r = await this.db.query<{ a: string | null }>(`select e ->> 'actor' as a from public.creator_notifications n, jsonb_array_elements(coalesce(n.sources, '[]'::jsonb)) e where n.user_id = $1 and n.type like 'cm\\_%' order by n.created_at, n.id`, [this.world.user[user]]);
    return r.rows.map((x) => x.a);
  }
  async editCounts(): Promise<{ messages: number; posts: number }> {
    const r = await this.db.query<{ m: number; p: number }>('select (select count(*) from public.cm_message_edits)::int as m, (select count(*) from public.cm_post_edits)::int as p');
    return { messages: r.rows[0]!.m, posts: r.rows[0]!.p };
  }
  async setPlatformBan(user: string): Promise<void> { await this.db.query('update public.profiles set banned_at = now() where id = $1', [this.world.user[user]]); }
  async defineBadge(id: string): Promise<void> {
    await this.db.query(`insert into public.badge_definitions (id, name, description, icon_type, color_bg, color_stroke, color_text) values ($1, 'Founding member', 'x', 'globe', '#fff', '#000', '#000') on conflict do nothing`, [id]);
  }
  async badgesOf(user: string): Promise<string[]> {
    const r = await this.db.query<{ badge_id: string }>('select badge_id from public.user_badges where user_id = $1 order by earned_at, badge_id', [this.world.user[user]]);
    return r.rows.map((x) => x.badge_id);
  }
  async setSpaceOpened(space: keyof World['space'], daysAgo: number): Promise<void> {
    await this.db.query(`update public.cm_spaces set opened_at = now() - make_interval(days => $2::int) where id = $1`, [this.world.space[space], daysAgo]);
  }
  async addQuiz(user: string, group: keyof World['group']): Promise<void> {
    await this.db.query(`insert into public.quizzes (creator_id, group_id, status) values ($1, $2, 'published')`, [this.world.user[user], this.world.group[group]]);
  }
  async addBadge(user: string, id: string, name: string): Promise<void> {
    await this.db.query(`insert into public.badge_definitions (id, name, description, icon_type, color_bg, color_stroke, color_text) values ($1, $2, 'x', 'star', '#fff', '#000', '#000') on conflict do nothing`, [id, name]);
    await this.db.query(`insert into public.user_badges (user_id, badge_id, earned_at) values ($1, $2, now() + (select count(*) from public.user_badges where user_id = $1) * interval '1 minute')`, [this.world.user[user], id]);
  }
  async stamp(user: string, site: Site): Promise<void> {
    await this.db.query('insert into public.world_memberships (user_id, site_id) values ($1, $2) on conflict do nothing', [this.world.user[user], site]);
  }
  async addGroup(g: { slug: string; name: string; site_id: Site }): Promise<number> {
    const r = await this.db.query<{ id: number }>('insert into public.groups (name, slug, site_id) values ($1, $2, $3) returning id', [g.name, g.slug, g.site_id]);
    return r.rows[0]!.id;
  }
  async bell(user: string): Promise<string[]> {
    const r = await this.db.query<{ type: string }>(`select type from public.creator_notifications where user_id = $1 and type like 'cm\\_%' order by created_at, id`, [this.world.user[user]]);
    return r.rows.map((x) => x.type);
  }
  async mutateAudit(kind: 'update' | 'delete'): Promise<void> {
    try {
      if (kind === 'update') await this.db.exec(`update public.cm_mod_actions set reason = 'x' where id = (select min(id) from public.cm_mod_actions)`);
      else await this.db.exec(`delete from public.cm_mod_actions where id = (select min(id) from public.cm_mod_actions)`);
    } catch (e) {
      throw toCmError(e);
    }
    throw new Error('the audit log accepted a change');
  }
}
