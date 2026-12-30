// COMMUNITY-1: the shared list of contract cases (docs/community/CONTRACT.md section 13). Lane A (CMA) owns it.
//
// One table of "call, expected result or error" that runs against the fake store now (fake-store.test.ts) and against the
// SQL later (S2, PGlite and o1-dev): the same cases, a different `CaseDriver`. A case never reaches into a store: it seeds
// the world through the driver, then calls RPCs as a cast member, the service role or the anon key.
// Only the invented cast of plan 14.1 and `mingi` appear. Tests never read production data.

import { expect } from 'vitest';

import { CM_RPC_PARAMS } from './contract.types';
import { FAKE_START, FakeCommunity } from './fake-store';
import { CmError, RULES_VERSION } from './types';

import type {
  CmChannelRow, CmHistory, CmMessageView, CmNotice, CmSpaceView, Id, RpcName, Uuid,
} from './contract.types';
import type { CmErrorCode } from './types';

const DAY = 86400_000;

// ---------------------------------------------------------------------------------------------
// The cast (plan 14.1). `born` is the month of birth declared at onboarding; the fixed "now" of the fake is 2026-11-24.

export interface CastMember { handle: string; born: string; team?: boolean; banned?: boolean; owner?: boolean; late?: boolean; minutesOld?: boolean }
export const CAST: Readonly<Record<string, CastMember>> = {
  mingi: { handle: 'mingi', born: '1988-03-01', owner: true },
  dawoon: { handle: 'dawoon', born: '1990-05-01' },
  lucie: { handle: 'lucie_stay', born: '1993-01-01' },
  teo: { handle: 'teo_army', born: '1996-08-01' },
  kenji: { handle: 'kenji_op', born: '1992-02-01' },
  hanbyul: { handle: 'hanbyul_skz', born: '1999-06-01' },
  mira: { handle: 'mira_reads', born: '1998-04-01' },
  sol: { handle: 'sol_moa', born: '2001-09-01' },
  yuna: { handle: 'yuna_dive', born: '2000-12-01' },
  noor: { handle: 'noor_once', born: '1997-07-01' },
  pablo: { handle: 'pablo_atiny', born: '1995-10-01' },
  emi: { handle: 'emi_frieren', born: '2002-01-01' },
  rin: { handle: 'rin_jjk', born: '2003-03-01' },
  jae: { handle: 'jae_newbie', born: '2004-06-01', late: true },
  kai: { handle: 'kai_lee', born: '2010-05-01' },
  bean: { handle: 'lil_bean', born: '2013-06-01' },
  tiny: { handle: 'tiny_tot', born: '2018-02-01', late: true },
  team: { handle: 'team_quinn', born: '1990-01-01', team: true },
  banned: { handle: 'platform_gone', born: '1990-01-01', banned: true },
  fresh: { handle: 'fresh_face', born: '2000-01-01', late: true, minutesOld: true },
};

/** Ids the cases refer to by name. */
export interface World {
  user: Record<string, Uuid>;
  space: Record<'lounge' | 'stay' | 'anime' | 'hub', Id>;
  channel: Record<'lounge_general' | 'lounge_board' | 'lounge_mods' | 'stay_general' | 'stay_board' | 'anime_general' | 'anime_board' | 'anime_mods', Id>;
  group: Record<'stray-kids' | 'bts' | 'general-kpop' | 'anime-mix', number>;
}

export type Who = 'service' | 'anon' | string;

/** What a runner (fake now, SQL later) must provide. Everything else goes through RPCs. */
export interface CaseDriver {
  readonly world: World;
  call(who: Who, name: RpcName, args: unknown): Promise<unknown>;
  /** Moves the clock (the fake) or backdates rows (the SQL runner). */
  advance(ms: number): Promise<void>;
  now(): number;
  /** Not RPCs: the world the community sits on, and the daily recompute of trusted. */
  setTrusted(user: string, space: keyof World['space']): Promise<void>;
  setAccountAge(user: string, ms: number): Promise<void>;
  setPlayed(user: string, played: boolean): Promise<void>;
  /** Exactly `n` quiz plays for the account (the applicant bar is 20). */
  setPlays(user: string, n: number): Promise<void>;
  /** `n` plays of the group's quizzes, `daysAgo` days back (the 90 day traffic gate). */
  addGroupPlays(group: keyof World['group'], n: number, daysAgo: number): Promise<void>;
  /** The group has a published series row (an anime Lounge post may name it). */
  addSeries(group: keyof World['group']): Promise<void>;
  /** The account has a verified two-step factor. */
  setTwoStep(user: string, on: boolean): Promise<void>;
  /** The card of a profile: bio, XP (of `site`, kpop by default), bias and the pinned badge. */
  setProfile(user: string, p: { bio?: string; xp?: number; site?: 'kpop' | 'anime' | 'hub'; bias?: string; pinned?: string }): Promise<void>;
  /** A play of a quiz of the group by the fan, `daysAgo` days back. */
  addUserPlay(user: string, group: keyof World['group'], daysAgo: number): Promise<void>;
  /** The titles of the fan's community notifications, in order (the words of the bell, never the type code). */
  bellTitles(user: string): Promise<string[]>;
  /** The actors stored in the sources of the fan's community notifications, in order (a service notification stores none). */
  bellActors(user: string): Promise<Array<string | null>>;
  /** The rows of the two edit histories. */
  editCounts(): Promise<{ messages: number; posts: number }>;
  /** The account is banned from the platform (`profiles.banned_at`). */
  setPlatformBan(user: string): Promise<void>;
  /** The badge exists in `badge_definitions` (LC02 applied). */
  defineBadge(id: string): Promise<void>;
  /** The ids of the `user_badges` rows of the fan, oldest first. */
  badgesOf(user: string): Promise<string[]>;
  /** The space opened `daysAgo` days ago (the Founding member window runs from it). */
  setSpaceOpened(space: keyof World['space'], daysAgo: number): Promise<void>;
  /** A published quiz the fan wrote, in the group. */
  addQuiz(user: string, group: keyof World['group']): Promise<void>;
  addBadge(user: string, id: string, name: string): Promise<void>;
  /** ensure_membership: the site stamp of a fan. */
  stamp(user: string, site: 'kpop' | 'anime' | 'hub'): Promise<void>;
  /** A group of the `groups` table (the request board lists them). */
  addGroup(g: { slug: string; name: string; site_id: 'kpop' | 'anime' | 'hub' }): Promise<number>;
  /** The types of the community notifications a user has, in order (the bell). */
  bell(user: string): Promise<string[]>;
  /** Tries to UPDATE or DELETE an audit row outside the purge: must raise. */
  mutateAudit(kind: 'update' | 'delete'): Promise<void>;
}

// ---------------------------------------------------------------------------------------------
// Fake driver and the seed

class FakeDriver implements CaseDriver {
  readonly store = new FakeCommunity();
  world: World = { user: {}, space: { lounge: 0, stay: 0, anime: 0, hub: 0 }, channel: { lounge_general: 0, lounge_board: 0, lounge_mods: 0, stay_general: 0, stay_board: 0, anime_general: 0, anime_board: 0, anime_mods: 0 }, group: { 'stray-kids': 0, bts: 0, 'general-kpop': 0, 'anime-mix': 0 } };

  async call(who: Who, name: RpcName, args: unknown): Promise<unknown> {
    const c = who === 'service' ? this.store.asService() : who === 'anon' ? this.store.anon() : this.store.as(this.world.user[who]!);
    return c.call(name, args as never);
  }
  async advance(ms: number): Promise<void> { this.store.advance(ms); }
  now(): number { return this.store.now(); }
  async setTrusted(user: string, space: keyof World['space']): Promise<void> {
    const m = this.store.members.find((x) => x.user_id === this.world.user[user] && x.space_id === this.world.space[space]);
    if (m) m.trusted_at = new Date(this.store.now()).toISOString();
  }
  async setAccountAge(user: string, ms: number): Promise<void> {
    const p = this.store.profiles.get(this.world.user[user]!);
    if (p) p.created_at = new Date(this.store.now() - ms).toISOString();
  }
  async setPlayed(user: string, played: boolean): Promise<void> {
    const p = this.store.profiles.get(this.world.user[user]!);
    if (p) { p.played = played; p.plays = played ? 30 : 0; }
  }
  async setPlays(user: string, n: number): Promise<void> {
    const p = this.store.profiles.get(this.world.user[user]!);
    if (p) { p.plays = n; p.played = n > 0; }
  }
  async addGroupPlays(group: keyof World['group'], n: number, daysAgo: number): Promise<void> { this.store.addGroupPlays(this.world.group[group], n, daysAgo); }
  async addSeries(group: keyof World['group']): Promise<void> { this.store.addSeries(this.world.group[group]); }
  async setTwoStep(user: string, on: boolean): Promise<void> { this.store.setTwoStep(this.world.user[user]!, on); }
  async setProfile(user: string, p: { bio?: string; xp?: number; site?: 'kpop' | 'anime' | 'hub'; bias?: string; pinned?: string }): Promise<void> {
    const f = this.store.profiles.get(this.world.user[user]!);
    if (!f) return;
    if (p.bio !== undefined) f.bio = p.bio;
    if (p.xp !== undefined) { if (!p.site || p.site === 'kpop') f.xp = p.xp; else f.siteXp = { ...f.siteXp, [p.site]: p.xp }; }
    if (p.bias !== undefined) f.bias = p.bias;
    if (p.pinned !== undefined) f.pinnedBadge = p.pinned;
  }
  async addUserPlay(user: string, group: keyof World['group'], daysAgo: number): Promise<void> { this.store.addPlayLog(this.world.user[user]!, this.world.group[group], daysAgo); }
  async bellTitles(user: string): Promise<string[]> { return this.store.notificationsOf(this.world.user[user]!).map((n) => n.title ?? ''); }
  async bellActors(user: string): Promise<Array<string | null>> { return this.store.notificationsOf(this.world.user[user]!).flatMap((n) => n.sources.map((x) => x.actor)); }
  async editCounts(): Promise<{ messages: number; posts: number }> { return { messages: this.store.messageEdits.length, posts: this.store.postEdits.length }; }
  async setPlatformBan(user: string): Promise<void> { const p = this.store.profiles.get(this.world.user[user]!); if (p) p.banned = true; }
  async defineBadge(id: string): Promise<void> { this.store.defineBadge(id); }
  async badgesOf(user: string): Promise<string[]> { return this.store.badgesOf(this.world.user[user]!); }
  async setSpaceOpened(space: keyof World['space'], daysAgo: number): Promise<void> { this.store.setSpaceOpened(this.world.space[space], daysAgo); }
  async addQuiz(user: string, group: keyof World['group']): Promise<void> { this.store.addQuiz(this.world.user[user]!, this.world.group[group]); }
  async addBadge(user: string, id: string, name: string): Promise<void> {
    const f = this.store.profiles.get(this.world.user[user]!);
    if (f) f.badges = [...(f.badges ?? []), { id, name }];
  }
  async stamp(user: string, site: 'kpop' | 'anime' | 'hub'): Promise<void> { this.store.stamp(this.world.user[user]!, site); }
  async addGroup(g: { slug: string; name: string; site_id: 'kpop' | 'anime' | 'hub' }): Promise<number> { return this.store.addGroup(g); }
  async bell(user: string): Promise<string[]> { return this.store.notificationsOf(this.world.user[user]!).map((n) => n.type); }
  async mutateAudit(kind: 'update' | 'delete'): Promise<void> {
    const id = this.store.actions[0]?.id ?? 1;
    if (kind === 'update') this.store.tryUpdateAudit(); else this.store.tryDeleteAudit(id);
  }
}

const uuid = (n: number): Uuid => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A fake driver with an empty world: the cast exists, nothing is onboarded. `seedWorld` fills it. */
export function fakeDriver(): CaseDriver & { store: FakeCommunity } {
  const d = new FakeDriver();
  let i = 0;
  for (const [key, c] of Object.entries(CAST)) {
    i += 1;
    const id = uuid(i);
    d.world.user[key] = id;
    d.store.addUser({ id, handle: c.handle, name: c.handle.split('_')[0]!.replace(/^./, (x) => x.toUpperCase()), team: !!c.team, banned: !!c.banned, played: true });
    if (c.owner) d.store.staff.push({ id: 1, user_id: id, role: 'owner', granted_by: null, granted_at: new Date(d.store.now()).toISOString(), note: null });
  }
  for (const k of ['kpop', 'anime', 'hub'] as const) for (const [key, c] of Object.entries(CAST)) if (!c.team) d.store.stamp(d.world.user[key]!, k);
  // jae_newbie, fresh_face and tiny_tot have no stamp yet (ensure_membership has not run for them).
  for (const key of ['jae', 'fresh', 'tiny']) for (const k of ['kpop', 'anime', 'hub']) d.store.stamps.delete(`${k}:${d.world.user[key]}`);
  d.world.group['stray-kids'] = d.store.addGroup({ slug: 'stray-kids', name: 'Stray Kids', site_id: 'kpop', color: '#e11d48' });
  d.world.group.bts = d.store.addGroup({ slug: 'bts', name: 'BTS', site_id: 'kpop', color: '#7c3aed' });
  d.world.group['general-kpop'] = d.store.addGroup({ slug: 'general-kpop', name: 'General K-pop', site_id: 'kpop' });
  d.world.group['anime-mix'] = d.store.addGroup({ slug: 'anime-mix', name: 'Anime Mix', site_id: 'anime' });
  return Object.assign(d, { store: d.store });
}

let nonceN = 0;
export const nonce = (): Uuid => `aaaaaaaa-0000-4000-8000-${String(++nonceN).padStart(12, '0')}`;
let textN = 0;
/** A message nobody sent before (the duplicate rule would refuse a repeat). */
export const uniqueText = (word = 'message'): string => `${word} number ${++textN} about the stage`;

export const FIXED_START = FAKE_START;

/**
 * The seed every case starts from, built with RPCs only (the SQL runner reuses it):
 *   K-pop Lounge (open), STAY space (open, 2 staff + 1 probation moderator), Anime Lounge (open), Bunnyverse Lounge (planned).
 *   Everyone onboarded and joined 4 days ago, warmed (5 visible messages), so tiers are `member`; hanbyul is trusted.
 *   jae_newbie and fresh_face are NOT onboarded; lil_bean (13) and tiny_tot (under 13) are locked; kai_lee is 16.
 */
export async function seedWorld(d: CaseDriver): Promise<void> {
  const S = (name: RpcName, args: Record<string, unknown>): Promise<unknown> => d.call('service', name, args);
  const U = d.world.user;
  const onboard = (k: string): Promise<unknown> => S('cm_onboard', { p_actor: U[k], p_birth_ym: CAST[k]!.born, p_rules_version: RULES_VERSION });
  for (const [k, c] of Object.entries(CAST)) if (!c.team && !c.banned && !c.late) await onboard(k);
  const g = d.world.group;
  const create = async (site: string, kind: string, group: number | null, slug: string, name: string): Promise<{ space: { id: number }; channels: CmChannelRow[] }> =>
    (await S('cm_space_create', { p_actor: U.mingi, p_site: site, p_kind: kind, p_group_id: group, p_slug: slug, p_name: name, p_access: 'invite' })) as { space: { id: number }; channels: CmChannelRow[] };
  const lounge = await create('kpop', 'lounge', g['general-kpop'], 'lounge', 'K-pop Lounge');
  const stay = await create('kpop', 'fandom', g['stray-kids'], 'stray-kids', 'Stray Kids');
  const anime = await create('anime', 'lounge', g['anime-mix'], 'lounge', 'Anime Lounge');
  const hub = await create('hub', 'lounge', null, 'lounge', 'Bunnyverse Lounge');
  d.world.space = { lounge: lounge.space.id, stay: stay.space.id, anime: anime.space.id, hub: hub.space.id };
  const find = (r: { channels: CmChannelRow[] }, kind: string): Id => r.channels.find((c) => c.kind === kind)!.id;
  d.world.channel = {
    lounge_general: find(lounge, 'chat'), lounge_board: find(lounge, 'board'), lounge_mods: find(lounge, 'mod'),
    stay_general: find(stay, 'chat'), stay_board: find(stay, 'board'), anime_general: find(anime, 'chat'), anime_board: find(anime, 'board'), anime_mods: find(anime, 'mod'),
  };
  const grant = (space: keyof World['space'], who: string, role: string): Promise<unknown> => S('cm_grant_role', { p_actor: U.mingi, p_space: d.world.space[space], p_target: U[who], p_role: role });
  // A volunteer counts toward the quota that opens a space only with a verified two-step factor (CM-1b): on for the opening, off again after it.
  for (const k of ['dawoon', 'lucie', 'kenji']) await d.setTwoStep(k, true);
  await grant('stay', 'dawoon', 'space_admin');
  await grant('stay', 'lucie', 'moderator');
  await grant('lounge', 'lucie', 'moderator');
  await grant('anime', 'kenji', 'moderator');
  for (const s of ['lounge', 'stay', 'anime'] as const) await S('cm_space_set_status', { p_actor: U.mingi, p_space: d.world.space[s], p_status: 'open', p_access: 'open' });
  for (const k of ['dawoon', 'lucie', 'kenji']) await d.setTwoStep(k, false);
  const member = ['hanbyul', 'mira', 'sol', 'yuna', 'noor', 'pablo', 'kai', 'teo'];
  for (const k of member) for (const s of ['lounge', 'stay'] as const) await S('cm_join', { p_actor: U[k], p_space: d.world.space[s] });
  for (const k of ['emi', 'rin']) await S('cm_join', { p_actor: U[k], p_space: d.world.space.anime });
  // Four days later: the new-member window is over; five visible messages end the "new" tier.
  await d.advance(4 * DAY + 3600_000);
  for (const k of ['hanbyul', 'mira', 'sol', 'yuna', 'noor', 'pablo', 'kai']) {
    for (let i = 0; i < 5; i++) {
      await S('cm_send', { p_actor: U[k], p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() });
      await d.advance(16_000);
    }
  }
  for (const k of ['emi', 'rin']) for (let i = 0; i < 5; i++) { await S('cm_send', { p_actor: U[k], p_channel: d.world.channel.anime_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() }); await d.advance(16_000); }
  await d.advance(31 * DAY);
  await grant('stay', 'teo', 'moderator'); // probation for the next 30 days
  await d.setTrusted('hanbyul', 'stay');
}

// ---------------------------------------------------------------------------------------------
// Cases

export interface Ctx {
  w: World;
  u(k: string): Uuid;
  /** Values saved by earlier steps. */
  v: Record<string, unknown>;
  driver: CaseDriver;
}

export interface Step {
  who: Who;
  rpc: RpcName;
  args: (c: Ctx) => Record<string, unknown>;
  /** The error code the call must raise, with the fields it must carry (a subset). */
  err?: CmErrorCode;
  fields?: (c: Ctx) => Record<string, unknown>;
  check?: (r: never, c: Ctx) => void | Promise<void>;
  save?: string;
  /** Milliseconds the clock moves before the call. */
  advance?: number;
  /** A bare action (no RPC under test): setup through the driver. */
  setup?: (c: Ctx) => Promise<void>;
}

export interface ContractCase { id: string; title: string; steps: Step[] }

const st = (who: Who, rpc: RpcName, args: (c: Ctx) => Record<string, unknown>, o: Partial<Omit<Step, 'who' | 'rpc' | 'args'>> = {}): Step => ({ who, rpc, args, ...o });
const bad = (code: CmErrorCode, fields?: (c: Ctx) => Record<string, unknown>): Partial<Step> => (fields ? { err: code, fields } : { err: code });
const setup = (fn: (c: Ctx) => Promise<void>): Step => ({ who: 'service', rpc: 'cm_gif_blocklist', args: () => ({}), setup: fn });

export async function runCase(driver: CaseDriver, c: ContractCase, opts: { seed?: boolean } = {}): Promise<void> {
  if (opts.seed !== false) await seedWorld(driver);
  const ctx: Ctx = { w: driver.world, u: (k) => driver.world.user[k]!, v: {}, driver };
  for (const [i, s] of c.steps.entries()) {
    const where = `${c.id} step ${i + 1} (${s.rpc} as ${s.who})`;
    if (s.advance) await driver.advance(s.advance);
    if (s.setup) { await s.setup(ctx); continue; }
    const args = s.args(ctx);
    let res: unknown; let thrown: unknown;
    try { res = await driver.call(s.who, s.rpc, args); } catch (e) { thrown = e; }
    if (s.err) {
      expect(thrown, `${where}: expected cm:${s.err}, got ${thrown instanceof Error ? thrown.message : 'no error'}`).toBeInstanceOf(CmError);
      expect((thrown as CmError).code, where).toBe(s.err);
      if (s.fields) for (const [k, v] of Object.entries(s.fields(ctx))) expect((thrown as CmError).fields[k as never], `${where}: field ${k}`).toEqual(v);
    } else {
      expect(thrown, `${where}: ${thrown instanceof Error ? thrown.message : ''}`).toBeUndefined();
      if (s.save) ctx.v[s.save] = res;
      if (s.check) await s.check(res as never, ctx);
    }
  }
}

// helpers for the cases below
const SEND = (who: string, ch: keyof World['channel'], extra: Record<string, unknown> = {}) => (c: Ctx): Record<string, unknown> => ({ p_actor: c.u(who), p_channel: c.w.channel[ch], p_kind: 'text', p_body: uniqueText(who), p_nonce: nonce(), ...extra });
const msgId = (c: Ctx, key: string): Id => (c.v[key] as { message: { id: Id } }).message.id;
const bundle = (c: Ctx, key: string): Id => (c.v[key] as { bundle_id: Id }).bundle_id;
const history = (r: unknown): CmHistory => r as CmHistory;
const views = (r: unknown): CmMessageView[] => history(r).items.filter((i): i is CmMessageView => i.kind !== 'join_line');
const REASON = 'Your message spread a dating rumour about a member.';

/** A gif row a case upserts before sending it (the media route does this after a search). */
export const gifRow = (id: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  provider: 'fixture', gif_id: id, title: 'Happy dance', tags: ['happy'], rating: 'g', w: 480, h: 270, thumb_url: `https://media.fixture.test/${id}/t.webp`,
  thumb_loop_url: `https://media.fixture.test/${id}/t.mp4`, still_url: `https://media.fixture.test/${id}/s.webp`, loop_url: `https://media.fixture.test/${id}/l.mp4`,
  webm_url: `https://media.fixture.test/${id}/l.webm`, resolved_at: '2026-11-28T00:00:00.000Z', ...over,
});
const upsertGif = (id: string): Step => st('service', 'cm_gif_media_upsert', (c) => ({ p_rows: [gifRow(id, { resolved_at: new Date(c.driver.now()).toISOString() })] }));

const WRITE_RPCS = [
  'cm_onboard', 'cm_accept_rules', 'cm_set_prefs', 'cm_join', 'cm_leave', 'cm_invite_create', 'cm_redeem_invite', 'cm_send', 'cm_edit_message', 'cm_delete_message', 'cm_react',
  'cm_pin', 'cm_post_create', 'cm_post_edit', 'cm_post_delete', 'cm_post_pin', 'cm_comment', 'cm_comment_edit', 'cm_comment_delete', 'cm_heart', 'cm_poll_vote', 'cm_report',
  'cm_filter_hit', 'cm_block', 'cm_mod_act', 'cm_mod_undo', 'cm_queue_claim', 'cm_appeal', 'cm_appeal_decide', 'cm_member_note', 'cm_channel_create', 'cm_channel_update',
  'cm_space_update', 'cm_grant_role', 'cm_revoke_role', 'cm_event_upsert', 'cm_event_remind', 'cm_vote_request', 'cm_apply', 'cm_apply_withdraw', 'cm_space_create',
  'cm_space_set_status', 'cm_staff_set', 'cm_filter_upsert', 'cm_link_upsert', 'cm_rules_extra_approve', 'cm_application_decide', 'cm_gif_gate', 'cm_gif_block', 'cm_gif_unblock',
  'cm_gif_term_upsert', 'cm_rate_take', 'cm_queue', 'cm_queue_item', 'cm_audit', 'cm_member_list', 'cm_staff_list', 'cm_application_list', 'cm_admin_spaces', 'cm_site_facts',
  'cm_stats', 'cm_sanction_list', 'cm_filter_list', 'cm_apply_status', 'cm_probation_review', 'cm_queue_reveal', 'cm_user_by_handle', 'cm_notice_of', 'cm_gif_block_list', 'cm_my_export', 'cm_filter_propose', 'cm_filter_proposals', 'cm_filter_decide', 'cm_rest_dismiss', 'cm_report_notifier',
] as const satisfies readonly RpcName[];
export const TEAM_REFUSED_RPCS: readonly RpcName[] = WRITE_RPCS;

/** A post document of one paragraph (the shape lib/community/doc-schema.ts validates). */
export const doc = (text: string, gifs: Array<Record<string, unknown>> = []): { type: 'doc'; content: Array<Record<string, unknown>> } => ({
  type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }, ...gifs.map((attrs) => ({ type: 'gif', attrs }))],
});
const POST = (who: string, over: Record<string, unknown> = {}) => (c: Ctx): Record<string, unknown> => {
  const t = uniqueText('post');
  return { p_actor: c.u(who), p_space: c.w.space.stay, p_flair: 'Discussion', p_title: `A fine title ${textN}`, p_slug: `a-fine-title-${textN}`, p_body: doc(t), p_body_text: t, ...over };
};
const LONG = Array.from({ length: 160 }, (_, i) => `word${i}`).join(' ');
const postId = (c: Ctx, key: string): Id => (c.v[key] as { post: { id: Id } }).post.id;
const commentId = (c: Ctx, key: string): Id => (c.v[key] as { comment: { id: Id } }).comment.id;

export const CASES: ContractCase[] = [
  // ---- grants and the preamble (11.3, 11.4, 11.15)
  {
    id: 'grants.anon-and-signed-in-cannot-write', title: 'anon and authenticated cannot execute a write RPC',
    steps: [
      ...(['anon', 'hanbyul'] as const).flatMap((who) => ([
        st(who, 'cm_send', SEND('hanbyul', 'stay_general'), bad('permission_denied')),
        st(who, 'cm_report', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target_type: 'member', p_target_id: c.u('sol'), p_reason: 'spam' }), bad('permission_denied')),
        st(who, 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [] }), bad('permission_denied')),
        st(who, 'cm_join', (c) => ({ p_actor: c.u('jae'), p_space: c.w.space.stay }), bad('permission_denied')),
        st(who, 'cm_gif_block', (c) => ({ p_actor: c.u('lucie'), p_provider: 'fixture', p_gif_id: 'a', p_rule: 'R1', p_reason: 'x' }), bad('permission_denied')),
        st(who, 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_slug: 'x', p_name: 'x' }), bad('permission_denied')),
        st(who, 'cm_daily', () => ({ p_day: '2026-11-24' }), bad('permission_denied')),
        st(who, 'cm_queue', (c) => ({ p_actor: c.u('lucie') }), bad('permission_denied')),
      ])),
      st('anon', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general }), bad('permission_denied')),
      st('anon', 'cm_viewer_state', () => ({ p_site: 'kpop' }), bad('permission_denied')),
      st('anon', 'cm_request_board', () => ({ p_site: 'kpop' }), { check: ((r: { rows: unknown[] }) => expect(r.rows.length).toBeGreaterThan(0)) as never }),
    ],
  },
  {
    id: 'preamble.team-account-refused-by-every-write-rpc', title: 'each Team account is refused by every write RPC',
    // Every parameter is named (null) so the same call is a valid SQL call: the preamble runs before anything reads an argument.
    steps: TEAM_REFUSED_RPCS.map((rpc) => st('service', rpc, (c) => ({ ...Object.fromEntries(CM_RPC_PARAMS[rpc].map((k) => [k, null])), p_actor: c.u('team') }), bad('team_account'))),
  },
  {
    id: 'preamble.platform-banned-and-unknown-actor', title: 'a platform-banned fan and an unknown actor are refused',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('banned'), p_birth_ym: '1990-01-01', p_rules_version: 1 }), bad('platform_banned')),
      st('service', 'cm_join', (c) => ({ p_actor: '99999999-0000-4000-8000-000000000000', p_space: c.w.space.stay }), bad('unauthorized')),
    ],
  },

  // ---- onboarding, age and rules (7.2, 7.3, 9.1, correction 5 and 6)
  {
    id: 'onboard.second-attempt-is-age-locked', title: 'the second cm_onboard raises age_locked, whatever the date',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-01', p_rules_version: 1 }), { check: ((r: { band: string }) => expect(r.band).toBe('18p')) as never }),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2012-06-01', p_rules_version: 1 }), bad('age_locked')),
    ],
  },
  {
    id: 'onboard.bands-and-the-lock', title: 'under 13 and 13 to 14 are locked, only under 13 starts the deletion',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('fresh'), p_birth_ym: '2018-02-01', p_rules_version: 1 }), { check: ((r: { band: string; locked: boolean; start_deletion: boolean }) => expect(r).toEqual({ band: 'u13', locked: true, start_deletion: true })) as never }),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('tiny'), p_birth_ym: '2018-02-01', p_rules_version: 1 }), { check: ((r: { band: string; start_deletion: boolean }) => expect([r.band, r.start_deletion]).toEqual(['u13', true])) as never }),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('tiny'), p_space: c.w.space.stay }), bad('under_age')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('bean'), p_space: c.w.space.stay }), bad('under_age')),
      st('bean', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { age_lock: string; onboarded: boolean }) => expect([r.age_lock, r.onboarded]).toEqual(['under_15', true])) as never }),
      st('tiny', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { age_lock: string }) => expect(r.age_lock).toBe('under_13')) as never }),
      st('kai', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { age_lock: string }) => expect(r.age_lock).toBe('none')) as never }),
    ],
  },
  {
    id: 'onboard.invalid-dates-and-rules-version', title: 'a bad date, a future date and a stale rules version are refused',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-15', p_rules_version: 1 }), bad('age_invalid')),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2031-01-01', p_rules_version: 1 }), bad('age_invalid')),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '1899-01-01', p_rules_version: 1 }), bad('age_invalid')),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-01', p_rules_version: 0 }), bad('rules_stale', () => ({ current: 1 }))),
      st('service', 'cm_accept_rules', (c) => ({ p_actor: c.u('jae'), p_version: 1 }), bad('not_onboarded')),
      st('service', 'cm_accept_rules', (c) => ({ p_actor: c.u('hanbyul'), p_version: 7 }), bad('rules_stale')),
      st('service', 'cm_accept_rules', (c) => ({ p_actor: c.u('hanbyul'), p_version: 1 }), { check: ((r: { rules_version: number }) => expect(r.rules_version).toBe(1)) as never }),
    ],
  },
  {
    id: 'onboard.two-alerts-are-saved-then-patched', title: 'correction 5: the onboard payload saves both alerts, set_prefs changes them later',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-01', p_rules_version: 1, p_bell_mentions: false, p_digest_weekly: true }), {}),
      st('jae', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { prefs: unknown }) => expect(r.prefs).toEqual({ bell_mentions: false, digest_weekly: true, gif_autoplay: true })) as never }),
      st('service', 'cm_set_prefs', (c) => ({ p_actor: c.u('jae'), p_bell_mentions: true, p_gif_autoplay: false }), { check: ((r: unknown) => expect(r).toEqual({ bell_mentions: true, digest_weekly: true, gif_autoplay: false })) as never }),
      st('service', 'cm_set_prefs', (c) => ({ p_actor: c.u('fresh'), p_digest_weekly: true }), bad('not_onboarded')),
      st('service', 'cm_set_prefs', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.stay, p_space_notif: 'none' }), {}),
      st('hanbyul', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { spaces: Array<{ notif: string; slug: string }> }) => expect(r.spaces.find((s) => s.slug === 'stray-kids')?.notif).toBe('none')) as never }),
    ],
  },

  // ---- membership
  {
    id: 'join.open-planned-and-twice', title: 'join works on an open space, twice changes nothing, a planned space refuses',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-01', p_rules_version: 1 }), {}),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('jae'), p_space: c.w.space.stay }), bad('no_stamp')),
      setup(async (c) => c.driver.stamp('jae', 'kpop')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('jae'), p_space: c.w.space.stay }), { check: ((r: { joined: boolean; role: string }) => expect([r.joined, r.role]).toEqual([true, 'member'])) as never }),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('jae'), p_space: c.w.space.stay }), { check: ((r: { joined: boolean }) => expect(r.joined).toBe(false)) as never }),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.hub }), bad('space_not_open')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('fresh'), p_space: c.w.space.stay }), bad('not_onboarded')),
    ],
  },
  {
    id: 'join.invite-only-needs-a-code', title: 'an invite-only space needs a redeemed code; a used-up code is invalid',
    steps: [
      st('service', 'cm_space_update', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_patch: { join_notices: true } }), {}),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'open', p_access: 'invite' }), {}),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('emi'), p_space: c.w.space.stay }), bad('invite_required')),
      st('service', 'cm_invite_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_code_hash: 'a'.repeat(64), p_max_uses: 1 }), {}),
      st('service', 'cm_invite_create', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.stay, p_code_hash: 'b'.repeat(64), p_max_uses: 1 }), bad('forbidden')),
      st('service', 'cm_redeem_invite', (c) => ({ p_actor: c.u('emi'), p_code_hash: 'a'.repeat(64) }), { check: ((r: { joined: boolean }) => expect(r.joined).toBe(true)) as never }),
      st('service', 'cm_redeem_invite', (c) => ({ p_actor: c.u('rin'), p_code_hash: 'a'.repeat(64) }), bad('invite_invalid')),
      st('service', 'cm_redeem_invite', (c) => ({ p_actor: c.u('rin'), p_code_hash: 'c'.repeat(64) }), bad('invite_invalid')),
    ],
  },
  {
    id: 'join.leave-and-sole-admin', title: 'leave frees the seat; the sole space admin cannot leave; a banned fan cannot rejoin',
    steps: [
      st('service', 'cm_leave', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), bad('last_admin')),
      st('service', 'cm_leave', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.stay }), { check: ((r: { left: boolean }) => expect(r.left).toBe(true)) as never }),
      st('service', 'cm_leave', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.stay }), bad('not_member')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.stay }), { check: ((r: { joined: boolean }) => expect(r.joined).toBe(true)) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('pablo'), p_actions: [{ action: 'ban', duration_s: 604800 }], p_rule: 'R5', p_reason: 'Fan wars after a warning.' }), {}),
      st('service', 'cm_leave', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.stay }), {}),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.stay }), bad('space_banned')),
    ],
  },

  // ---- chat
  {
    id: 'chat.non-member-gets-nothing', title: 'a non-member gets nothing from cm_history; a member gets the room',
    steps: [
      st('rin', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general }), bad('not_member')),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general }), { check: ((r: CmHistory) => expect(r.items.length).toBeGreaterThan(0)) as never }),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_board }), bad('not_member')),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.lounge_mods }), bad('not_member')),
      st('lucie', 'cm_history', (c) => ({ p_channel: c.w.channel.lounge_mods }), {}),
    ],
  },
  {
    id: 'chat.seq-is-strictly-increasing-and-nonce-is-idempotent', title: 'seq increases by one; the same nonce returns the stored row',
    steps: [
      st('service', 'cm_send', SEND('hanbyul', 'stay_general'), { save: 'a' }),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { save: 'b', check: ((r: { message: { seq: number } }, c: Ctx) => expect(r.message.seq).toBe((c.v.a as { message: { seq: number } }).message.seq + 1)) as never }),
      st('service', 'cm_send', (c) => ({ p_actor: c.u('hanbyul'), p_channel: c.w.channel.stay_general, p_kind: 'text', p_body: 'never stored twice', p_nonce: '5e5e5e5e-0000-4000-8000-000000000001' }), { save: 'n1', advance: 20_000 }),
      st('service', 'cm_send', (c) => ({ p_actor: c.u('hanbyul'), p_channel: c.w.channel.stay_general, p_kind: 'text', p_body: 'a retry after a timeout', p_nonce: '5e5e5e5e-0000-4000-8000-000000000001' }), {
        check: ((r: { created: boolean; message: { id: number } }, c: Ctx) => { expect(r.created).toBe(false); expect(r.message.id).toBe(msgId(c, 'n1')); }) as never,
      }),
    ],
  },
  {
    id: 'chat.muted-and-banned-are-refused', title: 'a muted fan reads but cannot send; a banned fan cannot even read',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R2', p_reason: REASON }), { save: 'act' }),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { advance: 30_000, ...bad('muted', (c) => ({ notice: bundle(c, 'act'), rule: 'R2' })) }),
      st('yuna', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general }), { check: ((r: CmHistory) => expect(r.items.length).toBeGreaterThan(0)) as never }),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('yuna'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), bad('muted')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'ban', duration_s: 604800 }], p_rule: 'R5', p_reason: 'Fan wars again.' }), {}),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), bad('space_banned')),
      st('yuna', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general }), bad('not_member')),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { advance: 8 * 86400_000 }),
    ],
  },
  {
    id: 'chat.slow-mode-returns-retry-after', title: 'slow mode refuses with retry_after; staff are exempt; the countdown ends',
    steps: [
      st('service', 'cm_channel_update', (c) => ({ p_actor: c.u('dawoon'), p_channel: c.w.channel.stay_general, p_patch: { slow_mode_s: 30 } }), {}),
      st('service', 'cm_channel_update', (c) => ({ p_actor: c.u('hanbyul'), p_channel: c.w.channel.stay_general, p_patch: { slow_mode_s: 0 } }), bad('forbidden')),
      st('service', 'cm_channel_update', (c) => ({ p_actor: c.u('dawoon'), p_channel: c.w.channel.stay_general, p_patch: { slow_mode_s: 7 } }), bad('body_invalid')),
      st('service', 'cm_send', SEND('mira', 'stay_general')),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { advance: 12_000, ...bad('slow_mode', () => ({ retry_after: 18 })) }),
      st('service', 'cm_send', SEND('lucie', 'stay_general')),
      st('service', 'cm_send', SEND('lucie', 'stay_general')),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { advance: 19_000 }),
    ],
  },
  {
    id: 'chat.new-member-limits-and-account-age', title: 'a new member sends 1 per 15 s; an account under 10 minutes cannot chat yet',
    steps: [
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-01', p_rules_version: 1 }), {}),
      setup(async (c) => c.driver.stamp('jae', 'kpop')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('jae'), p_space: c.w.space.stay }), {}),
      st('service', 'cm_send', SEND('jae', 'stay_general')),
      st('service', 'cm_send', SEND('jae', 'stay_general'), { advance: 5_000, ...bad('rate_limited', () => ({ retry_after: 10 })) }),
      st('service', 'cm_send', SEND('jae', 'stay_general'), { advance: 11_000 }),
      setup(async (c) => c.driver.setAccountAge('jae', 120_000)),
      st('service', 'cm_send', SEND('jae', 'stay_general'), { advance: 20_000, ...bad('account_too_new') }),
    ],
  },
  {
    id: 'chat.limits-mentions-replies-and-duplicates', title: 'mention cap, reply target, duplicate text and the 5 per 10 s cap',
    steps: [
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'hello all', p_entities: { mentions: ['hanbyul', 'sol', 'yuna', 'noor'].map((k, i) => ({ user_id: c.u(k), handle: k, start: i, end: i + 1 })), spoilers: [], links: [] } }), bad('mention_limit', () => ({ limit: 3 }))),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_reply_to: 99999 }), bad('reply_invalid')),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'x'.repeat(1001) }), bad('too_long', () => ({ limit: 1000 }))),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: Array.from({ length: 13 }, () => 'a').join('\n') }), bad('too_long', () => ({ limit: 12 }))),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: '   ' }), bad('body_invalid')),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_kind: 'system' }), bad('forbidden')),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'same words', p_nonce: nonce() }), {}),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'lounge_general')(c), p_body: 'Same  Words', p_nonce: nonce() }), { advance: 3_000, ...bad('duplicate') }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'lounge_general')(c), p_body: 'Same  Words', p_nonce: nonce() }), { advance: 60_000 }),
      ...Array.from({ length: 4 }, () => st('service', 'cm_send', SEND('sol', 'stay_general'), { advance: 1_000 })),
      st('service', 'cm_send', SEND('sol', 'stay_general'), { advance: 1_000 }),
      st('service', 'cm_send', SEND('sol', 'stay_general'), { advance: 1_000, ...bad('rate_limited') }),
    ],
  },
  {
    id: 'chat.reply-and-mention-notify-once', title: 'a reply makes one cm_reply row; a mention one cm_mention row; a muted author makes none',
    steps: [
      st('service', 'cm_send', SEND('hanbyul', 'stay_general'), { save: 'p' }),
      st('service', 'cm_send', (c) => ({ ...SEND('sol', 'stay_general')(c), p_reply_to: msgId(c, 'p'), p_entities: { mentions: [{ user_id: c.u('hanbyul'), handle: 'hanbyul_skz', start: 0, end: 12 }], spoilers: [], links: [] } }), {
        advance: 20_000, check: ((r: { effects: { pings?: Array<{ type: string }> } }) => expect(r.effects.pings?.map((p) => p.type)).toEqual(['cm_reply'])) as never,
      }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_entities: { mentions: [{ user_id: c.u('sol'), handle: 'sol_moa', start: 0, end: 7 }], spoilers: [], links: [] } }), { advance: 20_000, check: ((r: { effects: { pings?: Array<{ type: string }> } }) => expect(r.effects.pings?.map((p) => p.type)).toEqual(['cm_mention'])) as never }),
      st('service', 'cm_block', (c) => ({ p_actor: c.u('noor'), p_other: c.u('mira'), p_kind: 'block', p_on: true }), {}),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_entities: { mentions: [{ user_id: c.u('noor'), handle: 'noor_once', start: 0, end: 7 }], spoilers: [], links: [] } }), { advance: 20_000, check: ((r: { effects: { pings?: unknown[] } }) => expect(r.effects.pings).toBeUndefined()) as never }),
      setup(async (c) => { expect(await c.driver.bell('hanbyul')).toEqual(['cm_reply']); expect(await c.driver.bell('noor')).toEqual([]); }),
    ],
  },
  {
    id: 'chat.edit-delete-and-tombstones', title: 'edit within 15 min, never by another fan; delete leaves a tombstone without text',
    steps: [
      st('service', 'cm_send', SEND('mira', 'stay_general'), { save: 'm' }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('sol'), p_message: msgId(c, 'm'), p_body: 'not mine' }), bad('not_author')),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('mira'), p_message: msgId(c, 'm'), p_body: 'fixed a typo' }), { advance: 60_000, check: ((r: { message: { body: string; edited_at: string | null } }) => { expect(r.message.body).toBe('fixed a typo'); expect(r.message.edited_at).not.toBeNull(); }) as never }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('mira'), p_message: msgId(c, 'm'), p_body: 'too late' }), { advance: 16 * 60_000, ...bad('edit_window') }),
      st('service', 'cm_delete_message', (c) => ({ p_actor: c.u('mira'), p_message: msgId(c, 'm') }), { check: ((r: { effects: { removed: Array<{ status: string }> } }) => expect(r.effects.removed[0]?.status).toBe('deleted')) as never }),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), {
        check: ((r: CmHistory, c: Ctx) => { const m = views(r).find((x) => x.id === msgId(c, 'm'))!; expect([m.status, m.body, m.author]).toEqual(['deleted', null, null]); }) as never,
      }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('mira'), p_message: msgId(c, 'm'), p_body: 'zombie' }), bad('not_found')),
    ],
  },
  {
    id: 'chat.reactions-and-pins', title: 'reactions are counted once per fan; pins stop at 5 and need a moderator',
    steps: [
      st('service', 'cm_send', SEND('mira', 'stay_general'), { save: 'm' }),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('sol'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), {}),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('sol'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), { check: ((r: { counts: Record<string, number> }) => expect(r.counts).toEqual({ fire: 1 })) as never }),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('yuna'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), { check: ((r: { counts: Record<string, number> }) => expect(r.counts).toEqual({ fire: 2 })) as never }),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('sol'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: false }), { check: ((r: { counts: Record<string, number> }) => expect(r.counts).toEqual({ fire: 1 })) as never }),
      st('hanbyul', 'cm_reactors', (c) => ({ p_message: msgId(c, 'm'), p_reaction: 'fire' }), { check: ((r: { total: number; users: Array<{ handle: string }> }) => expect(r.users.map((u) => u.handle)).toEqual(['yuna_dive'])) as never }),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('rin'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), bad('not_member')),
      st('service', 'cm_pin', (c) => ({ p_actor: c.u('hanbyul'), p_message: msgId(c, 'm'), p_on: true }), bad('forbidden')),
      ...Array.from({ length: 5 }, (_, i) => st('service', 'cm_send', SEND('lucie', 'stay_general'), { save: `p${i}` })),
      setup(async (c) => { c.v.ids = [msgId(c, 'p0'), msgId(c, 'p1'), msgId(c, 'p2'), msgId(c, 'p3'), msgId(c, 'p4')]; }),
      ...[0, 1, 2, 3, 4].map((i) => st('service', 'cm_pin', (c) => ({ p_actor: c.u('lucie'), p_message: (c.v.ids as number[])[i], p_on: true }), {})),
      st('service', 'cm_pin', (c) => ({ p_actor: c.u('lucie'), p_message: msgId(c, 'm'), p_on: true }), bad('limit_reached', () => ({ limit: 5 }))),
    ],
  },
  {
    id: 'chat.locked-and-event-rooms', title: 'a locked room refuses members, not staff; an event room obeys its dates',
    steps: [
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'lock' }] }), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general'), bad('channel_closed', () => ({ reason: 'locked' }))),
      st('service', 'cm_send', SEND('lucie', 'stay_general')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'unlock' }] }), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general')),
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'event', p_slug: 'comeback-week', p_name: 'Comeback week', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString() }), { save: 'ev' }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_channel: (c.v.ev as { channel: { id: number } }).channel.id }), bad('channel_closed', () => ({ reason: 'not_open' }))),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_channel: (c.v.ev as { channel: { id: number } }).channel.id }), { advance: 2 * 3600_000 }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_channel: (c.v.ev as { channel: { id: number } }).channel.id }), { advance: 3 * 86400_000, ...bad('channel_closed', () => ({ reason: 'ended' })) }),
    ],
  },
  {
    id: 'chat.held-message-is-the-authors-alone', title: 'a held message shows to its author only and is approved by a moderator',
    steps: [
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_hold: 'sasaeng' }), { save: 'h', check: ((r: { held: boolean; message: { status: string }; effects: { alerts?: Array<{ kind: string }> } }) => { expect(r.held).toBe(true); expect(r.message.status).toBe('held'); expect(r.effects.alerts?.[0]?.kind).toBe('p0'); }) as never }),
      st('mira', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).some((m) => m.id === msgId(c, 'h') && m.status === 'held')).toBe(true)) as never }),
      st('sol', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).some((m) => m.id === msgId(c, 'h'))).toBe(false)) as never }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay }), { check: ((r: { items: Array<{ source: string; priority: number }> }) => { expect(r.items[0]?.source).toBe('held'); expect(r.items[0]?.priority).toBe(0); }) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'h')), p_actions: [{ action: 'approve' }] }), {}),
      st('sol', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).some((m) => m.id === msgId(c, 'h') && m.status === 'visible')).toBe(true)) as never }),
    ],
  },
  {
    id: 'chat.join-line-correction-7', title: 'correction 7: one synthetic join line a day from 3 joins, 3 handles then "and N more", off with the setting',
    steps: [
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), {
        check: ((r: CmHistory) => {
          const lines = r.items.filter((i) => i.kind === 'join_line');
          expect(lines.length).toBe(1);
          const l = lines[0] as { handles: string[]; more: number; count: number; after_seq: number };
          expect(l.handles.length).toBe(3);
          expect(l.more).toBe(l.count - 3);
          expect(l.after_seq).toBe(0);
          expect(r.items[0]?.kind).toBe('join_line');
        }) as never,
      }),
      st('service', 'cm_block', (c) => ({ p_actor: c.u('sol'), p_other: c.u('hanbyul'), p_kind: 'block', p_on: true }), {}),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory) => expect((r.items.find((i) => i.kind === 'join_line') as { handles: string[] }).handles).not.toContain('sol_moa')) as never }),
      st('service', 'cm_space_update', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_patch: { join_notices: false } }), {}),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory) => expect(r.items.some((i) => i.kind === 'join_line')).toBe(false)) as never }),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.lounge_general, p_limit: 100 }), { check: ((r: CmHistory) => expect(r.items.filter((i) => i.kind === 'join_line').length).toBe(1)) as never }),
      st('mira', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_after_seq: 3, p_limit: 5 }), { check: ((r: CmHistory) => expect(r.items.every((i) => i.kind !== 'join_line')).toBe(true)) as never }),
    ],
  },
  {
    id: 'chat.reads-for-the-routes', title: 'R1 and R2: the room of a message, the redacted row of a visible one, the state of a room (service role only)',
    steps: [
      st('service', 'cm_send', SEND('lucie', 'stay_general'), { save: 'm' }),
      st('service', 'cm_message_ctx', (c) => ({ p_message: msgId(c, 'm') }), { check: ((r: { channel_id: number; space_id: number }, c: Ctx) => expect(r).toEqual({ channel_id: c.w.channel.stay_general, space_id: c.w.space.stay })) as never }),
      st('service', 'cm_message_ctx', () => ({ p_message: 999999 }), bad('not_found')),
      st('service', 'cm_message_out', (c) => ({ p_message: msgId(c, 'm') }), { check: ((r: { author: { handle: string; flair: string }; status: string; body: string }, c: Ctx) => { expect([r.author.handle, r.author.flair, r.status]).toEqual(['lucie_stay', 'Mod', 'visible']); expect(r.body).toBe((c.v.m as { message: { body: string } }).message.body); }) as never }),
      st('service', 'cm_message_out', () => ({ p_message: 999999 }), { check: ((r: unknown) => expect(r).toBeNull()) as never }),
      st('service', 'cm_room_state', (c) => ({ p_channel: c.w.channel.stay_general }), { check: ((r: { status: string; slow_mode_s: number; slow_temp_s: number | null; locked_until: string | null }) => expect([r.status, r.slow_mode_s, r.slow_temp_s, r.locked_until]).toEqual(['open', 0, null, null])) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'lockdown', duration_s: 600 }] }), {}),
      st('service', 'cm_room_state', (c) => ({ p_channel: c.w.channel.stay_general }), { check: ((r: { status: string; locked_until: string | null }) => { expect(r.status).toBe('locked'); expect(r.locked_until).not.toBeNull(); }) as never }),
      st('service', 'cm_room_state', (c) => ({ p_channel: c.w.channel.stay_general }), { advance: 601_000, check: ((r: { status: string; locked_until: string | null }) => expect([r.status, r.locked_until]).toEqual(['open', null])) as never }),
      st('service', 'cm_room_state', () => ({ p_channel: 999999 }), bad('channel_not_found')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }], p_rule: 'R1', p_reason: 'No.' }), {}),
      st('service', 'cm_message_out', (c) => ({ p_message: msgId(c, 'm') }), { check: ((r: unknown) => expect(r).toBeNull()) as never }),
      st('hanbyul', 'cm_message_ctx', (c) => ({ p_message: msgId(c, 'm') }), bad('permission_denied')),
      st('anon', 'cm_room_state', (c) => ({ p_channel: c.w.channel.stay_general }), bad('permission_denied')),
    ],
  },
  {
    id: 'chat.mark-read-and-the-topic-policy', title: 'mark_read is monotonic; cm_topic_ok allows a member room and one own topic only',
    steps: [
      st('hanbyul', 'cm_mark_read', (c) => ({ p_channel: c.w.channel.stay_general, p_seq: 7 }), { check: ((r: { last_read_seq: number }) => expect(r.last_read_seq).toBe(7)) as never }),
      st('hanbyul', 'cm_mark_read', (c) => ({ p_channel: c.w.channel.stay_general, p_seq: 3 }), { check: ((r: { last_read_seq: number }) => expect(r.last_read_seq).toBe(7)) as never }),
      st('rin', 'cm_mark_read', (c) => ({ p_channel: c.w.channel.stay_general, p_seq: 1 }), bad('not_member')),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.stay_general}` }), { check: ((r: boolean) => expect(r).toBe(true)) as never }),
      st('rin', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.stay_general}` }), { check: ((r: boolean) => expect(r).toBe(false)) as never }),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.lounge_mods}` }), { check: ((r: boolean) => expect(r).toBe(false)) as never }),
      st('lucie', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.lounge_mods}` }), { check: ((r: boolean) => expect(r).toBe(true)) as never }),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:u:${c.u('hanbyul')}` }), { check: ((r: boolean) => expect(r).toBe(true)) as never }),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:u:${c.u('sol')}` }), { check: ((r: boolean) => expect(r).toBe(false)) as never }),
      st('hanbyul', 'cm_topic_ok', () => ({ p_topic: 'live:ABCD' }), { check: ((r: boolean) => expect(r).toBe(false)) as never }),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.stay_board}` }), { check: ((r: boolean) => expect(r).toBe(false)) as never }),
    ],
  },

  // ---- posts, comments, hearts, polls
  {
    id: 'posts.create-validate-and-hold', title: 'flair, title and blog length are checked; a brand-new account is held; the daily cap is 3',
    steps: [
      st('service', 'cm_post_create', POST('mira', { p_flair: 'Nonsense' }), bad('flair_invalid')),
      st('service', 'cm_post_create', POST('mira', { p_title: 'short' }), bad('title_invalid')),
      st('service', 'cm_post_create', POST('mira', { p_flair: 'Meta' }), bad('forbidden')),
      st('service', 'cm_post_create', POST('mira', { p_flair: 'Blog' }), bad('blog_too_short', () => ({ limit: 150 }))),
      st('service', 'cm_post_create', POST('mira', { p_flair: 'Blog', p_body: doc(LONG), p_body_text: LONG }), { check: ((r: { held: boolean; post: { status: string } }) => expect([r.held, r.post.status]).toEqual([false, 'visible'])) as never }),
      st('service', 'cm_post_create', POST('mira'), {}),
      st('service', 'cm_post_create', POST('mira'), {}),
      st('service', 'cm_post_create', POST('mira'), bad('rate_limited')),
      st('service', 'cm_post_create', POST('sol', { p_spoiler_arc_ord: 3 }), bad('spoiler_invalid')),
      setup(async (c) => c.driver.setPlayed('noor', false)),
      st('service', 'cm_post_create', POST('noor'), { check: ((r: { held: boolean; post: { status: string; held_for_viewer: boolean } }) => expect([r.held, r.post.status, r.post.held_for_viewer]).toEqual([true, 'held', true])) as never }),
      st('anon', 'cm_board', (c) => ({ p_space: c.w.space.stay }), { check: ((r: { posts: Array<{ status: string }> }) => expect(r.posts.every((p) => p.status === 'visible')).toBe(true)) as never }),
      st('noor', 'cm_board', (c) => ({ p_space: c.w.space.stay }), { check: ((r: { posts: Array<{ held_for_viewer: boolean }> }) => expect(r.posts.some((p) => p.held_for_viewer)).toBe(true)) as never }),
    ],
  },
  {
    id: 'posts.polls-are-for-trusted-and-hide-results-under-5', title: 'polls need a trusted member; results show from 5 votes only',
    steps: [
      st('service', 'cm_post_create', (c) => POST('mira', { p_poll: { options: ['A', 'B'], closes_at: new Date(c.driver.now() + 12 * 3600_000).toISOString() } })(c), bad('poll_locked')),
      st('service', 'cm_post_create', (c) => POST('hanbyul', { p_poll: { options: ['A'], closes_at: new Date(c.driver.now() + 12 * 3600_000).toISOString() } })(c), bad('poll_invalid')),
      st('service', 'cm_post_create', (c) => POST('hanbyul', { p_poll: { options: ['Era one', 'Era two'], closes_at: new Date(c.driver.now() + 2 * 86400_000).toISOString() } })(c), { save: 'p' }),
      st('service', 'cm_poll_vote', (c) => ({ p_actor: c.u('mira'), p_poll: (c.v.p as { post: { poll: { id: number } } }).post.poll.id, p_option_id: 1 }), { check: ((r: { poll: { results: unknown; voted: boolean } }) => expect([r.poll.voted, r.poll.results]).toEqual([true, null])) as never }),
      st('service', 'cm_poll_vote', (c) => ({ p_actor: c.u('mira'), p_poll: (c.v.p as { post: { poll: { id: number } } }).post.poll.id, p_option_id: 2 }), bad('already_voted')),
      st('service', 'cm_poll_vote', (c) => ({ p_actor: c.u('sol'), p_poll: (c.v.p as { post: { poll: { id: number } } }).post.poll.id, p_option_id: 9 }), bad('option_invalid')),
      ...['sol', 'yuna', 'noor', 'pablo'].map((k) => st('service', 'cm_poll_vote', (c) => ({ p_actor: c.u(k), p_poll: (c.v.p as { post: { poll: { id: number } } }).post.poll.id, p_option_id: 1 }), k === 'pablo' ? { check: ((r: { poll: { results: Array<{ votes: number; percent: number }>; total_votes: number } }) => expect([r.poll.total_votes, r.poll.results[0]]).toEqual([5, { id: 1, votes: 5, percent: 100 }])) as never } : {})),
      st('service', 'cm_poll_vote', (c) => ({ p_actor: c.u('kai'), p_poll: (c.v.p as { post: { poll: { id: number } } }).post.poll.id, p_option_id: 1 }), { advance: 3 * 86400_000, ...bad('poll_closed') }),
    ],
  },
  {
    id: 'comments.depth-rule-and-notifications', title: '3 visible levels; a reply to level 3 attaches to level 3; top-level notifies the post author, a reply the comment author',
    steps: [
      st('service', 'cm_post_create', POST('mira'), { save: 'post' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'post'), p_body: 'level one' }), { save: 'c1' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'post'), p_parent: commentId(c, 'c1'), p_body: 'level two' }), { save: 'c2' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('noor'), p_post: postId(c, 'post'), p_parent: commentId(c, 'c2'), p_body: 'level three' }), { save: 'c3' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('pablo'), p_post: postId(c, 'post'), p_parent: commentId(c, 'c3'), p_body: 'replying to noor' }), {
        save: 'c4', check: ((r: { comment: { depth: number; parent_id: number; reply_to: { handle: string } } }, c: Ctx) => { expect([r.comment.depth, r.comment.parent_id, r.comment.reply_to.handle]).toEqual([2, commentId(c, 'c2'), 'noor_once']); }) as never,
      }),
      setup(async (c) => { expect(await c.driver.bell('mira')).toEqual(['cm_comment']); expect(await c.driver.bell('sol')).toEqual(['cm_reply']); expect(await c.driver.bell('noor')).toEqual(['cm_reply']); }),
      st('anon', 'cm_post_comments', (c) => ({ p_post: postId(c, 'post') }), { check: ((r: { comments: Array<{ id: number; children: Array<{ children: Array<{ depth: number }> }> }>; total: number }) => { expect(r.total).toBe(4); expect(r.comments.length).toBe(1); expect(r.comments[0]!.children[0]!.children.map((x) => x.depth)).toEqual([2, 2]); }) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'comment', p_target_id: String(commentId(c, 'c2')), p_actions: [{ action: 'hide' }], p_rule: 'R1', p_reason: 'You insulted another fan.' }), {}),
      st('anon', 'cm_post_comments', (c) => ({ p_post: postId(c, 'post') }), { check: ((r: { comments: Array<{ children: Array<{ status: string; body: string | null; children: unknown[] }> }> }) => { const n = r.comments[0]!.children[0]!; expect([n.status, n.body, n.children.length]).toEqual(['hidden', null, 2]); }) as never }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('rin'), p_post: postId(c, 'post'), p_body: 'outsider' }), bad('not_member')),
    ],
  },
  {
    id: 'comments.locked-hearts-and-deleted-posts', title: 'a locked post refuses comments; hearts are one per fan; a deleted post keeps its comments readable',
    steps: [
      st('service', 'cm_post_create', POST('mira'), { save: 'post' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'post'), p_body: 'first' }), { save: 'c' }),
      st('service', 'cm_heart', (c) => ({ p_actor: c.u('yuna'), p_target_type: 'post', p_target_id: postId(c, 'post'), p_on: true }), { check: ((r: { count: number }) => expect(r.count).toBe(1)) as never }),
      st('service', 'cm_heart', (c) => ({ p_actor: c.u('yuna'), p_target_type: 'post', p_target_id: postId(c, 'post'), p_on: true }), { check: ((r: { count: number }) => expect(r.count).toBe(1)) as never }),
      st('service', 'cm_heart', (c) => ({ p_actor: c.u('noor'), p_target_type: 'comment', p_target_id: commentId(c, 'c'), p_on: true }), { check: ((r: { count: number }) => expect(r.count).toBe(1)) as never }),
      st('service', 'cm_heart', (c) => ({ p_actor: c.u('rin'), p_target_type: 'post', p_target_id: postId(c, 'post'), p_on: true }), bad('not_member')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'post', p_target_id: String(postId(c, 'post')), p_actions: [{ action: 'lock' }] }), {}),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'post'), p_body: 'second' }), { advance: 20_000, ...bad('post_locked') }),
      st('service', 'cm_post_delete', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'post') }), bad('not_author')),
      st('service', 'cm_post_delete', (c) => ({ p_actor: c.u('mira'), p_post: postId(c, 'post') }), {}),
      st('anon', 'cm_get_post', (c) => ({ p_post: postId(c, 'post') }), { check: ((r: { status: string; body: unknown; title: string }) => expect([r.status, r.body, r.title]).toEqual(['deleted', null, ''])) as never }),
      st('anon', 'cm_post_comments', (c) => ({ p_post: postId(c, 'post') }), { check: ((r: { comments: Array<{ body: string }> }) => expect(r.comments[0]?.body).toBe('first')) as never }),
    ],
  },

  // ---- reports and moderation
  {
    id: 'reports.one-per-reporter-and-no-self-report', title: 'one report per fan and item; no report of yourself; a bad reason is refused',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'private_life' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(false)) as never }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'spam' }), bad('already_reported')),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('yuna'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'spam' }), bad('cannot_report_self')),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'nonsense' }), bad('reason_invalid')),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop', p_target_type: 'message', p_target_id: '99999', p_reason: 'spam' }), bad('not_found')),
      st('noor', 'cm_my_reports', () => ({}), { check: ((r: { total: number; led_to_action: number }) => expect([r.total, r.led_to_action]).toEqual([1, 0])) as never }),
    ],
  },
  {
    id: 'reports.auto-hide-at-3-and-fast-hide-for-sasaeng', title: 'auto-hide at 3 reporters (7+ days old accounts); 1 trusted reporter hides a sasaeng report',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), {}),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(false)) as never }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('mira'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), {
        check: ((r: { hidden: boolean; bundle_id: number; effects: { removed: Array<{ status: string }> } }) => { expect(r.hidden).toBe(true); expect(r.effects.removed[0]?.status).toBe('hidden'); }) as never, save: 'hide',
      }),
      st('sol', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).find((m) => m.id === msgId(c, 'm'))?.status).toBe('hidden')) as never }),
      st('yuna', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'hide') }), { check: ((r: CmNotice) => { expect(r.how).toBe('auto_reports'); expect(r.automated).toBe(true); expect(r.rule).toBe('R1'); expect(r.what[0]?.action).toBe('hide'); }) as never }),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 's', advance: 20_000 }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 's')), p_reason: 'sasaeng' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(true)) as never }),
    ],
  },
  {
    id: 'reports.young-reporters-do-not-count', title: 'accounts under 7 days old never count toward auto-hide',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      setup(async (c) => { for (const k of ['noor', 'sol', 'mira']) await c.driver.setAccountAge(k, 2 * DAY); }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), {}),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), {}),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('mira'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(false)) as never }),
    ],
  },
  {
    id: 'reports.reporter-paused-after-10-dismissed', title: 'a fan whose last 10 reports were all dismissed is paused for 7 days',
    steps: [
      ...Array.from({ length: 10 }, (_, i) => [
        st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: `m${i}`, advance: 20_000 }),
        st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, `m${i}`)), p_reason: 'spam' }), { save: `r${i}` }),
        st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, `m${i}`)), p_actions: [{ action: 'report_dismiss' }], p_report: (c.v[`r${i}`] as { report_id: number }).report_id }), {}),
      ]).flat(),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'late', advance: 20_000 }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'late')), p_reason: 'spam' }), bad('report_paused')),
    ],
  },
  {
    id: 'mod.role-limits', title: 'probation cannot ban, a moderator cannot sanction a moderator or ban for good, the space admin can',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'ban', duration_s: 604800 }], p_rule: 'R5', p_reason: 'Fan wars.' }), bad('forbidden', () => ({ reason: 'probation' }))),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'mute', duration_s: 604800 }], p_rule: 'R5', p_reason: 'Fan wars.' }), bad('forbidden')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { check: ((r: { notify_email: boolean }) => expect(r.notify_email).toBe(false)) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('teo'), p_actions: [{ action: 'warn' }], p_rule: 'R10', p_reason: 'A reminder.' }), bad('target_protected')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('hanbyul'), p_actions: [{ action: 'ban' }], p_rule: 'R5', p_reason: 'Permanent.' }), bad('forbidden')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('mingi'), p_actions: [{ action: 'warn' }], p_rule: 'R10', p_reason: 'No.' }), bad('target_protected')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('noor'), p_actions: [{ action: 'ban' }], p_rule: 'R4', p_reason: 'A permanent ban.' }), { check: ((r: { notify_email: boolean }) => expect(r.notify_email).toBe(true)) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('sol'), p_actions: [{ action: 'warn' }], p_rule: 'R1', p_reason: 'No.' }), bad('forbidden', () => ({ reason: 'not_staff' }))),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'feature' }] }), bad('action_invalid')),
    ],
  },
  {
    id: 'mod.reason-and-rule-are-required', title: 'a restriction needs a rule and a reason; durations come from the closed lists',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }], p_reason: 'x' }), bad('rule_required')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }], p_rule: 'R2' }), bad('reason_required')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }], p_rule: 'S2', p_reason: 'x' }), bad('rule_required')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'mute', duration_s: 5000 }], p_rule: 'R2', p_reason: 'x' }), bad('duration_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [], p_rule: 'R2', p_reason: 'x' }), bad('action_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'restore' }] }), bad('action_invalid')),
    ],
  },
  {
    id: 'mod.grouped-decision-is-one-notice', title: 'correction 2: Hide plus Mute 24 h is two audit rows, one bundle, one notice, one notification',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R2', p_reason: REASON }), {
        save: 'act', check: ((r: { action_ids: number[]; notice_id: number; bundle_id: number; notify_email: boolean; target_user: string; effects: { kicks: Array<{ kind: string }>; removed: unknown[] } }, c: Ctx) => {
          expect(r.action_ids.length).toBe(2); expect(r.notice_id).toBe(r.bundle_id); expect(r.notify_email).toBe(true); expect(r.target_user).toBe(c.u('yuna'));
          expect(r.effects.kicks[0]?.kind).toBe('mute'); expect(r.effects.removed.length).toBe(1);
        }) as never,
      }),
      setup(async (c) => expect(await c.driver.bell('yuna')).toEqual(['cm_mod'])),
      st('yuna', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'act') }), {
        check: ((r: CmNotice) => {
          expect(r.what.map((w) => w.action)).toEqual(['hide', 'mute']); expect(r.what[1]?.duration_s).toBe(86400); expect(r.rule).toBe('R2'); expect(r.reason).toBe(REASON);
          expect(r.how).toBe('moderator'); expect(r.content?.kind).toBe('message'); expect(typeof r.content?.text).toBe('string'); expect(r.appeal.state).toBe('open'); expect(r.appeal.can_appeal).toBe(true); expect(r.active_until).not.toBeNull();
          expect(JSON.stringify(r)).not.toContain('lucie');
        }) as never,
      }),
      st('sol', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'act') }), bad('not_your_notice')),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), { check: ((r: { rows: Array<{ action: string; bundle_id: number }> }, c: Ctx) => expect(r.rows.filter((x) => x.bundle_id === bundle(c, 'act')).map((x) => x.action).sort()).toEqual(['hide', 'mute'])) as never }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.stay }), bad('forbidden')),
    ],
  },
  {
    id: 'mod.audit-is-append-only', title: 'cm_mod_actions refuses UPDATE and DELETE outside the retention purge',
    steps: [
      st('service', 'cm_pin', (c) => ({ p_actor: c.u('lucie'), p_message: 1, p_on: true }), {}),
      setup(async (c) => { await expect(c.driver.mutateAudit('update')).rejects.toBeInstanceOf(CmError); await expect(c.driver.mutateAudit('delete')).rejects.toBeInstanceOf(CmError); }),
    ],
  },
  {
    id: 'mod.undo-within-10-seconds', title: 'undo restores the message and lifts the mute within 10 s and retracts the notice',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_mod_undo', (c) => ({ p_actor: c.u('dawoon'), p_bundle: bundle(c, 'act') }), bad('not_found')),
      st('service', 'cm_mod_undo', (c) => ({ p_actor: c.u('lucie'), p_bundle: bundle(c, 'act') }), { advance: 4_000, check: ((r: { effects: { restored: unknown[]; kicks: Array<{ kind: string }> } }) => { expect(r.effects.restored.length).toBe(1); expect(r.effects.kicks[0]?.kind).toBe('lift'); }) as never }),
      st('service', 'cm_send', SEND('yuna', 'stay_general')),
      st('yuna', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'act') }), bad('not_your_notice')),
      setup(async (c) => expect(await c.driver.bell('yuna')).toEqual([])),
      st('service', 'cm_mod_undo', (c) => ({ p_actor: c.u('lucie'), p_bundle: bundle(c, 'act') }), bad('action_invalid')),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm2', advance: 20_000 }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm2')), p_actions: [{ action: 'hide' }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act2' }),
      st('service', 'cm_mod_undo', (c) => ({ p_actor: c.u('lucie'), p_bundle: bundle(c, 'act2') }), { advance: 12_000, ...bad('undo_expired') }),
    ],
  },
  {
    id: 'mod.lockdown-slow-mode-feature-move', title: 'lockdown caps by role; temporary slow mode; feature needs a space admin; move stays on the site',
    steps: [
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'lockdown', duration_s: 901 }] }), bad('duration_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'lockdown', duration_s: 600 }] }), bad('forbidden')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'lockdown', duration_s: 600 }] }), { check: ((r: { effects: { alerts: Array<{ kind: string }> } }) => expect(r.effects.alerts[0]?.kind).toBe('lockdown')) as never }),
      st('service', 'cm_send', SEND('mira', 'stay_general'), bad('channel_closed')),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { advance: 601_000 }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'slow_mode', duration_s: 7200, detail: { seconds: 30 } }] }), bad('duration_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'slow_mode', duration_s: 1800 }] }), bad('duration_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('teo'), p_space: c.w.space.stay, p_target_type: 'channel', p_target_id: String(c.w.channel.stay_general), p_actions: [{ action: 'slow_mode', duration_s: 1800, detail: { seconds: 30 } }] }), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { advance: 31_000 }),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { advance: 5_000, ...bad('slow_mode') }),
      st('service', 'cm_post_create', POST('mira'), { save: 'p' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_actions: [{ action: 'feature' }] }), bad('forbidden')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_actions: [{ action: 'feature' }] }), {}),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_actions: [{ action: 'move', detail: { to_space: c.w.space.anime } }] }), bad('action_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_actions: [{ action: 'move', detail: { to_space: c.w.space.lounge } }] }), {}),
      st('anon', 'cm_get_post', (c) => ({ p_post: postId(c, 'p') }), { check: ((r: { space_id: number; featured: boolean }, c: Ctx) => expect([r.space_id, r.featured]).toEqual([c.w.space.lounge, true])) as never }),
    ],
  },

  // ---- appeals (corrections 2 and 3)
  {
    id: 'appeals.assigned-to-someone-who-did-not-decide', title: 'correction 3: the appeal goes to a non-probation staff member other than the decider; one per bundle; 7 days',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R2', p_reason: REASON }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('sol'), p_bundle: bundle(c, 'act'), p_body: 'not mine' }), bad('not_your_notice')),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: '   ' }), bad('body_invalid')),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'x'.repeat(1001) }), bad('too_long')),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'I did not mean to start a rumour.' }), {
        save: 'ap', check: ((r: { assigned_to: string; due_at: string }, c: Ctx) => { expect(r.assigned_to).toBe(c.u('dawoon')); expect(Math.abs(Date.parse(r.due_at) - c.driver.now() - 7 * DAY)).toBeLessThan(10_000); }) as never,
      }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'again' }), bad('appeal_exists')),
      st('dawoon', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'act') }), bad('not_your_notice')),
      st('yuna', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'act') }), { check: ((r: CmNotice) => expect([r.appeal.state, r.appeal.can_appeal]).toEqual(['sent', false])) as never }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_filter: 'appeals' }), { check: ((r: { items: Array<{ appeal_id: number }> }) => expect(r.items.length).toBe(1)) as never }),
    ],
  },
  {
    id: 'appeals.decide-reverse-and-keep', title: 'only the assignee decides, never the decider; a note is required; a reversal restores and lifts, a keep changes nothing',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R2', p_reason: REASON }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'Please look again.' }), { save: 'ap' }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('lucie'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: 'x' }), bad('forbidden', () => ({ reason: 'own_decision' }))),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('teo'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: 'x' }), bad('forbidden', () => ({ reason: 'probation' }))),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('hanbyul'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: 'x' }), bad('forbidden')),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('dawoon'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: '  ' }), bad('note_required')),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('dawoon'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: 'We looked again and reversed it.' }), { check: ((r: { status: string; restored: string[] }) => expect([r.status, r.restored.sort()]).toEqual(['reversed', ['restore', 'unmute']])) as never }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('dawoon'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'upheld', p_note: 'again' }), bad('appeal_closed')),
      st('service', 'cm_send', SEND('yuna', 'stay_general')),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).find((m) => m.id === msgId(c, 'm'))?.status).toBe('visible')) as never }),
      st('yuna', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'act') }), { check: ((r: CmNotice) => { expect(r.appeal.state).toBe('reversed'); expect(r.appeal.note).toBe('We looked again and reversed it.'); expect(r.lifted).toBe(true); }) as never }),
      setup(async (c) => expect((await c.driver.bell('yuna')).filter((t) => t === 'cm_appeal').length).toBe(1)),
      st('service', 'cm_send', SEND('sol', 'stay_general'), { save: 'm2', advance: 20_000 }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm2')), p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act2' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('sol'), p_bundle: bundle(c, 'act2'), p_body: 'Please.' }), { save: 'ap2' }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('dawoon'), p_appeal: (c.v.ap2 as { appeal_id: number }).appeal_id, p_outcome: 'upheld', p_note: 'We kept the decision.' }), { check: ((r: { restored: string[] }) => expect(r.restored).toEqual([])) as never }),
      st('service', 'cm_send', SEND('sol', 'stay_general'), { advance: 20_000, ...bad('muted') }),
    ],
  },
  {
    id: 'appeals.staff-rows-count-the-appeals-against-the-fan', title: 'R-D-31: a staff row counts the decided appeals against the fan\'s own decisions and the reversed ones, apart from the appeals the fan decided; an open appeal is not counted',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R2', p_reason: REASON }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'Please look again.' }), { save: 'ap' }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('dawoon'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: 'We looked again and reversed it.' }), {}),
      st('service', 'cm_send', SEND('sol', 'stay_general'), { save: 'm2', advance: 20_000 }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm2')), p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act2' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('sol'), p_bundle: bundle(c, 'act2'), p_body: 'Please.' }), { save: 'ap2' }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('dawoon'), p_appeal: (c.v.ap2 as { appeal_id: number }).appeal_id, p_outcome: 'upheld', p_note: 'We kept the decision.' }), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { save: 'm3', advance: 20_000 }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm3')), p_actions: [{ action: 'hide' }], p_rule: 'R2', p_reason: REASON }), { save: 'act3' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('mira'), p_bundle: bundle(c, 'act3'), p_body: 'Still open.' }), {}),
      st('service', 'cm_staff_list', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), { check: ((r: { staff: Array<{ user: { handle: string }; appeals_against?: number; appeals_reversed?: number; appeals_decided: number; reversal_rate: number | null }> }) => {
        const by = Object.fromEntries(r.staff.map((x) => [x.user.handle, [x.appeals_against, x.appeals_reversed, x.appeals_decided, x.reversal_rate === null ? null : Number(x.reversal_rate)]]));
        // lucie_stay took the three decisions: 2 appeals decided against them, 1 reversed, the third still open; dawoon decided both and took none
        expect(by).toEqual({ dawoon: [0, 0, 2, null], lucie_stay: [2, 1, 0, 0.5], teo_army: [0, 0, 0, null] });
      }) as never }),
    ],
  },
  {
    id: 'appeals.permanent-ban-goes-up-and-the-window-closes', title: 'a permanent ban by a space admin is appealed to a global admin or the owner; after 6 months no appeal',
    steps: [
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('noor'), p_actions: [{ action: 'ban' }], p_rule: 'R4', p_reason: 'A permanent ban.' }), { save: 'ban' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('noor'), p_bundle: bundle(c, 'ban'), p_body: 'I would like another look.' }), { check: ((r: { assigned_to: string }, c: Ctx) => expect(r.assigned_to).toBe(c.u('mingi'))) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('sol'), p_actions: [{ action: 'warn' }], p_rule: 'R1', p_reason: 'A warning.' }), { save: 'warn' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('sol'), p_bundle: bundle(c, 'warn'), p_body: 'late' }), { advance: 184 * DAY, ...bad('appeal_expired') }),
      st('sol', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'warn') }), { check: ((r: CmNotice) => expect([r.appeal.state, r.appeal.can_appeal]).toEqual(['expired', false])) as never }),
    ],
  },

  // ---- blocks and settings
  {
    id: 'blocks.block-mute-and-lists', title: 'block and mute are listed in Settings; a fan cannot block themselves',
    steps: [
      st('service', 'cm_block', (c) => ({ p_actor: c.u('mira'), p_other: c.u('mira'), p_kind: 'block', p_on: true }), bad('cannot_block_self')),
      st('service', 'cm_block', (c) => ({ p_actor: c.u('mira'), p_other: c.u('sol'), p_kind: 'mute', p_on: true }), {}),
      st('service', 'cm_block', (c) => ({ p_actor: c.u('mira'), p_other: c.u('yuna'), p_kind: 'block', p_on: true }), {}),
      st('mira', 'cm_my_blocks', () => ({}), { check: ((r: { blocks: Array<{ kind: string }> }) => expect(r.blocks.map((b) => b.kind).sort()).toEqual(['block', 'mute'])) as never }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c) }), { save: 'm' }),
      st('service', 'cm_send', (c) => ({ ...SEND('yuna', 'stay_general')(c), p_reply_to: msgId(c, 'm') }), bad('blocked')),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('yuna'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), bad('blocked')),
      st('service', 'cm_block', (c) => ({ p_actor: c.u('mira'), p_other: c.u('yuna'), p_kind: 'block', p_on: false }), {}),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('yuna'), p_message: msgId(c, 'm'), p_reaction: 'fire', p_on: true }), {}),
      st('hanbyul', 'cm_member_search', (c) => ({ p_space: c.w.space.stay, p_prefix: '@so' }), { check: ((r: { members: Array<{ handle: string }> }) => expect(r.members.map((m) => m.handle)).toEqual(['sol_moa'])) as never }),
      st('rin', 'cm_member_search', (c) => ({ p_space: c.w.space.stay, p_prefix: 'so' }), bad('not_member')),
    ],
  },

  // ---- growth
  {
    id: 'requests.votes-eligibility-and-the-board', title: 'a vote needs an eligible fan, at most 3 active per site, and a target with no open space',
    steps: [
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'bts', p_on: true }), { check: ((r: { votes_left: number; row: { votes: number; viewer_voted: boolean } }) => expect([r.votes_left, r.row.votes, r.row.viewer_voted]).toEqual([2, 1, true])) as never }),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'stray-kids', p_on: true }), bad('has_open_space')),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'nope', p_on: true }), bad('target_unknown')),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('bean'), p_site: 'kpop', p_target: 'bts', p_on: true }), bad('not_eligible', () => ({ reason: 'age' }))),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('fresh'), p_site: 'kpop', p_target: 'bts', p_on: true }), bad('not_eligible')),
      setup(async (c) => c.driver.setAccountAge('sol', 3 * DAY)),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop', p_target: 'bts', p_on: true }), bad('not_eligible', () => ({ reason: 'account_age' }))),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('mira'), p_site: 'kpop', p_target: 'bts', p_on: true, p_would_mod: true }), {}),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('mira'), p_site: 'kpop', p_target: 'bts', p_on: false }), { check: ((r: { votes_left: number; row: { votes: number } }) => expect([r.votes_left, r.row.votes]).toEqual([3, 1])) as never }),
      st('anon', 'cm_request_board', () => ({ p_site: 'kpop' }), { check: ((r: { rows: Array<{ target: string; votes: number; status: string; viewer_voted: boolean }>; votes_left: number | null }) => { expect(r.rows.find((x) => x.target === 'bts')).toMatchObject({ votes: 1, status: 'none', viewer_voted: false }); expect(r.votes_left).toBeNull(); expect(r.rows.find((x) => x.target === 'stray-kids')?.status).toBe('open'); }) as never }),
    ],
  },
  {
    id: 'requests.three-active-votes-at-most', title: 'the fourth active vote on a site is refused',
    steps: [
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'bts', p_on: true }), {}),
      setup(async (c) => { for (const g of ['ateez', 'ive', 'txt']) await c.driver.addGroup({ slug: g, name: g.toUpperCase(), site_id: 'kpop' }); }),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'ateez', p_on: true }), {}),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'ive', p_on: true }), {}),
      st('service', 'cm_vote_request', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target: 'txt', p_on: true }), bad('vote_limit', () => ({ limit: 3 }))),
    ],
  },
  {
    id: 'apply.adults-only-one-open-application', title: 'only 18+ with a 30-day account may apply; one open application at a time',
    steps: [
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('kai'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('not_eligible', () => ({ reason: 'age' }))),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('mira'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: false }), bad('body_invalid')),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('mira'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: { why: 'I love the fandom.' }, p_adult: true, p_code_accepted: true }), { save: 'a' }),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('mira'), p_space_target: 'bts', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('application_open')),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('lucie'), p_application: (c.v.a as { application_id: number }).application_id, p_status: 'accepted' }), bad('forbidden')),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('mingi'), p_application: (c.v.a as { application_id: number }).application_id, p_status: 'accepted' }), {}),
      st('service', 'cm_application_list', (c) => ({ p_actor: c.u('mingi'), p_status: 'accepted' }), { check: ((r: { applications: Array<{ applicant: { handle: string } }> }) => expect(r.applications[0]?.applicant.handle).toBe('mira_reads')) as never }),
      setup(async (c) => c.driver.setAccountAge('sol', 10 * DAY)),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('sol'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('not_eligible', () => ({ reason: 'account_age' }))),
    ],
  },

  // ---- space administration
  {
    id: 'spaces.create-reserved-slugs-and-owner-only', title: 'only the owner creates spaces; reserved slugs, taken slugs and taken groups are refused',
    steps: [
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('dawoon'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'bts', p_name: 'BTS' }), bad('forbidden')),
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'rules', p_name: 'BTS' }), bad('slug_reserved')),
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'B T S', p_name: 'BTS' }), bad('slug_invalid')),
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group['stray-kids'], p_slug: 'skz', p_name: 'SKZ' }), bad('group_taken')),
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group['anime-mix'], p_slug: 'wrongsite', p_name: 'No' }), bad('target_unknown')),
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'stray-kids', p_name: 'BTS' }), bad('slug_taken')),
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'bts', p_name: 'BTS', p_fandom_name: 'ARMY' }), { check: ((r: { space: { status: string; access: string }; channels: Array<{ kind: string }> }) => expect([r.space.status, r.space.access, r.channels.map((x) => x.kind)]).toEqual(['planned', 'invite', ['board', 'chat']])) as never }),
    ],
  },
  {
    id: 'spaces.open-needs-two-volunteers-and-rest-is-read-only', title: 'a fandom space opens only with 2 volunteers; resting closes chat and posts; the owner decides',
    steps: [
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'bts', p_name: 'BTS' }), { save: 'bts' }),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('dawoon'), p_space: (c.v.bts as { space: { id: number } }).space.id, p_status: 'open' }), bad('forbidden')),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: (c.v.bts as { space: { id: number } }).space.id, p_status: 'open' }), bad('unlock_incomplete', () => ({ missing: ['moderators:0/2'] }))),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('mingi'), p_space: (c.v.bts as { space: { id: number } }).space.id, p_target: c.u('mira'), p_role: 'moderator' }), {}),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('mingi'), p_space: (c.v.bts as { space: { id: number } }).space.id, p_target: c.u('noor'), p_role: 'moderator' }), {}),
      // CM-1b: the two volunteers are in probation (they count) but have no verified two-step factor yet (they do not count), so the space stays closed.
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: (c.v.bts as { space: { id: number } }).space.id, p_status: 'open' }), bad('unlock_incomplete', () => ({ missing: ['moderators:0/2'] }))),
      setup(async (c) => { await c.driver.setTwoStep('mira', true); await c.driver.setTwoStep('noor', true); }),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: (c.v.bts as { space: { id: number } }).space.id, p_status: 'open' }), { check: ((r: { space: { status: string; opened_at: string } }) => { expect(r.space.status).toBe('open'); expect(r.space.opened_at).toBeTruthy(); }) as never }),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'resting' }), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general'), bad('space_resting')),
      st('service', 'cm_post_create', POST('mira'), bad('space_resting')),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('sol'), p_message: 1, p_reaction: 'fire', p_on: true }), bad('space_resting')),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'planned' }), bad('action_invalid')),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'open' }), bad('unlock_incomplete', () => ({ missing: ['moderators:0/2'] }))), // the reopening counts the volunteers the same way
      setup(async (c) => { await c.driver.setTwoStep('dawoon', true); await c.driver.setTwoStep('lucie', true); }),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'open' }), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general')),
    ],
  },
  {
    id: 'spaces.rooms-roles-and-the-event-room-limit', title: 'a space admin makes one event room at a time; an extra chat room needs the activity threshold; roles are 18+ and capped',
    steps: [
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_kind: 'chat', p_slug: 'comebacks', p_name: 'comebacks' }), bad('forbidden')),
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'chat', p_slug: 'comebacks', p_name: 'comebacks' }), bad('limit_reached')),
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'event', p_slug: 'comeback-week', p_name: 'Comeback week', p_starts_at: new Date(c.driver.now()).toISOString(), p_ends_at: new Date(c.driver.now() + 86400_000).toISOString() }), {}),
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'event', p_slug: 'second-event', p_name: 'Second', p_starts_at: new Date(c.driver.now()).toISOString(), p_ends_at: new Date(c.driver.now() + 86400_000).toISOString() }), bad('limit_reached', () => ({ limit: 1 }))),
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'event', p_slug: 'long', p_name: 'Long', p_starts_at: new Date(c.driver.now()).toISOString(), p_ends_at: new Date(c.driver.now() + 9 * 86400_000).toISOString() }), bad('duration_invalid')),
      // The owner keeps the detailed reason; what a space admin reads for the same person is the case 'spaces.appointment-needs-an-approved-application'.
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_target: c.u('kai'), p_role: 'moderator' }), bad('not_eligible', () => ({ reason: 'age' }))),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('mira'), p_role: 'space_admin' }), bad('forbidden')),
      // A space admin appoints from an application the owner approved.
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('mira'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: { why: 'I love the fandom.' }, p_adult: true, p_code_accepted: true }), { save: 'appr' }),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('mingi'), p_application: (c.v.appr as { application_id: number }).application_id, p_status: 'accepted' }), {}),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('mira'), p_role: 'moderator' }), { check: ((r: { member: { probation_until: string } }, c: Ctx) => expect(Math.abs(Date.parse(r.member.probation_until) - c.driver.now() - 30 * DAY)).toBeLessThan(10_000)) as never }),
      st('service', 'cm_revoke_role', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target: c.u('mira') }), bad('forbidden')),
      st('service', 'cm_revoke_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('mira') }), {}),
      st('service', 'cm_space_update', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_patch: { rules_extra: ['One', 'Two', 'Three', 'Four'] } }), bad('rules_extra_invalid')),
      st('service', 'cm_space_update', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_patch: { rules_extra: ['Keep stream party links in the pinned post.'] } }), { check: ((r: { space: { rules_extra: string[]; rules_extra_pending: string[] } }) => expect([r.space.rules_extra, r.space.rules_extra_pending.length]).toEqual([[], 1])) as never }),
      st('service', 'cm_rules_extra_approve', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_approve: true }), bad('forbidden')),
      st('service', 'cm_rules_extra_approve', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_approve: true }), { check: ((r: { space: { rules_extra: string[] } }) => expect(r.space.rules_extra.length).toBe(1)) as never }),
    ],
  },
  {
    id: 'spaces.events-and-reminders', title: 'staff schedule an event; members remind themselves; the list shows what is next',
    steps: [
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.stay, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 7200_000).toISOString() }), bad('forbidden')),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_kind: 'office_hours', p_title: 'Office hours with Lucie', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 7200_000).toISOString() }), { save: 'e' }),
      st('service', 'cm_event_remind', (c) => ({ p_actor: c.u('mira'), p_event: (c.v.e as { event: { id: number } }).event.id, p_on: true }), { check: ((r: { reminder_count: number }) => expect(r.reminder_count).toBe(1)) as never }),
      st('service', 'cm_event_remind', (c) => ({ p_actor: c.u('rin'), p_event: (c.v.e as { event: { id: number } }).event.id, p_on: true }), bad('not_member')),
      st('mira', 'cm_list_events', (c) => ({ p_space: c.w.space.stay }), { check: ((r: { events: Array<{ reminded: boolean; live: boolean; reminder_count: number }> }) => expect([r.events[0]?.reminded, r.events[0]?.live, r.events[0]?.reminder_count]).toEqual([true, false, 1])) as never }),
    ],
  },
  {
    id: 'viewer.record-dates', title: 'the viewer state carries the date the rules were accepted and the date the age was declared (Settings, "Your record")',
    steps: [
      st('fresh', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { onboarded: boolean; rules_accepted_at: unknown; age_declared_at: unknown }) => expect([r.onboarded, r.rules_accepted_at, r.age_declared_at]).toEqual([false, null, null])) as never }),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('fresh'), p_birth_ym: '2000-01-01', p_rules_version: 1 }), {}),
      st('fresh', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { onboarded: boolean; rules_accepted_at: string; age_declared_at: string }, c: Ctx) => {
        expect(r.onboarded).toBe(true);
        expect(r.rules_accepted_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
        expect(r.age_declared_at).toBe(r.rules_accepted_at);
        expect(Math.abs(Date.parse(r.rules_accepted_at) - c.driver.now())).toBeLessThan(60_000);
      }) as never }),
      // One hour later the fan accepts the rules again: the rules date moves, the age date stays (the SQL driver shifts the stored dates back, the fake moves its clock forward: both give one hour).
      st('service', 'cm_accept_rules', (c) => ({ p_actor: c.u('fresh'), p_version: 1 }), { advance: 3600_000 }),
      st('fresh', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { rules_accepted_at: string; age_declared_at: string }, c: Ctx) => {
        const gap = Date.parse(r.rules_accepted_at) - Date.parse(r.age_declared_at);
        expect(gap).toBeGreaterThanOrEqual(3600_000);
        expect(gap).toBeLessThan(3600_000 + 10_000);
        expect(Math.abs(Date.parse(r.age_declared_at) - (c.driver.now() - 3600_000))).toBeLessThan(60_000);
      }) as never }),
    ],
  },
  {
    id: 'events.spoiler-room-cancel-and-ended', title: 'an event sets the spoiler option of its room; a cancel records who and the note; the list keeps ended and cancelled events',
    steps: [
      st('service', 'cm_channel_create', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'event', p_slug: 'comeback-week', p_name: 'Comeback week', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString() }), { save: 'room' }),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'comeback', p_title: 'Comeback week', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString(), p_channel: (c.v.room as { channel: { id: number } }).channel.id, p_spoiler_room: true }), { save: 'e1', check: ((r: { event: { spoiler_room: boolean; cancelled_by: unknown; cancel_note: unknown; status: string } }) => expect([r.event.spoiler_room, r.event.cancelled_by, r.event.cancel_note, r.event.status]).toEqual([true, null, null, 'scheduled'])) as never }),
      // A moderator is not a space admin: the spoiler option of a room stays with the admin.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_event: (c.v.e1 as { event: { id: number } }).event.id, p_kind: 'comeback', p_title: 'Comeback week', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString(), p_spoiler_room: false }), bad('forbidden')),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_event: (c.v.e1 as { event: { id: number } }).event.id, p_kind: 'comeback', p_title: 'Comeback week', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString() }), { check: ((r: { event: { spoiler_room: boolean } }) => expect(r.event.spoiler_room).toBe(true)) as never }),
      st('mira', 'cm_list_events', (c) => ({ p_space: c.w.space.stay }), { check: ((r: { events: Array<{ title: string; spoiler_room: boolean; cancelled_by: unknown; cancel_note: unknown }> }) => expect(r.events.map((e) => [e.title, e.spoiler_room, e.cancelled_by, e.cancel_note])).toEqual([['Comeback week', true, null, null]])) as never }),
      // The cancel path.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 3600_000).toISOString() }), { save: 'e2' }),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_event: (c.v.e2 as { event: { id: number } }).event.id, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 3600_000).toISOString(), p_status: 'cancelled', p_cancel_note: 'x'.repeat(141) }), bad('body_invalid')),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_event: (c.v.e2 as { event: { id: number } }).event.id, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 3600_000).toISOString(), p_status: 'cancelled', p_cancel_note: '  See you next Friday.  ' }), { check: ((r: { event: { status: string; cancelled_by: string; cancel_note: string } }, c: Ctx) => { expect([r.event.status, r.event.cancelled_by, r.event.cancel_note]).toEqual(['cancelled', 'lucie_stay', 'See you next Friday.']); expect(r.event.cancelled_by).not.toBe(c.u('lucie')); }) as never }),
      st('anon', 'cm_list_events', (c) => ({ p_space: c.w.space.stay }), { check: ((r: { events: Array<{ title: string; status: string; live: boolean; cancelled_by: string | null; cancel_note: string | null }> }) => expect(r.events.map((e) => [e.title, e.status, e.live, e.cancelled_by, e.cancel_note])).toEqual([['Comeback week', 'scheduled', false, null, null], ['Office hours', 'cancelled', false, 'lucie_stay', 'See you next Friday.']])) as never }),
      // A second save by another admin keeps the first canceller and changes the note only when one is sent.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_event: (c.v.e2 as { event: { id: number } }).event.id, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 3600_000).toISOString(), p_status: 'cancelled' }), { check: ((r: { event: { cancelled_by: string; cancel_note: string } }) => expect([r.event.cancelled_by, r.event.cancel_note]).toEqual(['lucie_stay', 'See you next Friday.'])) as never }),
      // Back to scheduled clears both; a cancel with no note leaves the note null.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_event: (c.v.e2 as { event: { id: number } }).event.id, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 3600_000).toISOString(), p_status: 'scheduled' }), { check: ((r: { event: { status: string; cancelled_by: unknown; cancel_note: unknown } }) => expect([r.event.status, r.event.cancelled_by, r.event.cancel_note]).toEqual(['scheduled', null, null])) as never }),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_event: (c.v.e2 as { event: { id: number } }).event.id, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 3600_000).toISOString(), p_status: 'cancelled' }), { check: ((r: { event: { cancelled_by: string; cancel_note: unknown } }) => expect([r.event.cancelled_by, r.event.cancel_note]).toEqual(['dawoon', null])) as never }),
      // An event that is over stays in the list for 24 hours ("Read the room"), a cancelled one goes at its end.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_kind: 'quiz_night', p_title: 'Quiz night', p_starts_at: new Date(c.driver.now() + 2 * 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 3 * 3600_000).toISOString() }), { save: 'e3' }),
      st('mira', 'cm_list_events', (c) => ({ p_space: c.w.space.stay }), { advance: 4 * 3600_000, check: ((r: { events: Array<{ title: string; status: string; live: boolean }> }) => expect(r.events.map((e) => [e.title, e.status, e.live])).toEqual([['Comeback week', 'scheduled', true], ['Quiz night', 'scheduled', false]])) as never }),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_event: (c.v.e3 as { event: { id: number } }).event.id, p_kind: 'quiz_night', p_title: 'Quiz night', p_starts_at: new Date(c.driver.now() - 2 * 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() - 3600_000).toISOString(), p_status: 'done' }), {}),
      st('mira', 'cm_list_events', (c) => ({ p_space: c.w.space.stay }), { check: ((r: { events: Array<{ title: string; status: string; live: boolean }> }) => expect(r.events.map((e) => [e.title, e.status, e.live])).toEqual([['Comeback week', 'scheduled', true], ['Quiz night', 'done', false]])) as never }),
      st('mira', 'cm_list_events', (c) => ({ p_space: c.w.space.stay }), { advance: 24 * 3600_000, check: ((r: { events: Array<{ title: string }> }) => expect(r.events.map((e) => e.title)).toEqual(['Comeback week'])) as never }),
    ],
  },
  {
    id: 'events.opens-its-room', title: 'a comeback or episode event opens its own event room (what the editor sends): a space admin only, one open room per space, the spoiler option lands on the room',
    steps: [
      // A moderator can schedule events but not open rooms.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_kind: 'episode', p_title: 'Episode night', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString() }), bad('forbidden')),
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'episode', p_title: 'Episode night', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString(), p_spoiler_room: true }), { save: 'e1', check: ((r: { event: { channel_id: number | null; spoiler_room: boolean; status: string } }) => { expect(r.event.channel_id).not.toBeNull(); expect([r.event.spoiler_room, r.event.status]).toEqual([true, 'scheduled']); }) as never }),
      // One open event room per space.
      st('service', 'cm_event_upsert', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_kind: 'comeback', p_title: 'Comeback week', p_starts_at: new Date(c.driver.now() + 3600_000).toISOString(), p_ends_at: new Date(c.driver.now() + 2 * 86400_000).toISOString() }), bad('limit_reached')),
      st('mira', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'stray-kids' }), { check: ((r: { channels: Array<{ kind: string; slug: string; spoiler_room: boolean }> }) => expect(r.channels.filter((x) => x.kind === 'event').map((x) => [x.slug, x.spoiler_room])).toEqual([['episode-night', true]])) as never }),
    ],
  },
  {
    id: 'spaces.reads-for-guests', title: 'guests list open spaces, read a space and its public channels, never a staff room',
    steps: [
      st('anon', 'cm_list_spaces', () => ({ p_site: 'kpop' }), { check: ((r: { spaces: Array<{ slug: string; posted_today: number; staff: Array<{ role: string }> }> }) => { expect(r.spaces.map((s) => s.slug).sort()).toEqual(['lounge', 'stray-kids']); expect(r.spaces.find((s) => s.slug === 'stray-kids')?.staff.map((x) => x.role)).toContain('Owner'); }) as never }),
      st('anon', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'lounge' }), { check: ((r: { channels: Array<{ kind: string }> }) => expect(r.channels.map((x) => x.kind).sort()).toEqual(['board', 'chat'])) as never }),
      st('lucie', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'lounge' }), { check: ((r: { channels: Array<{ kind: string }> }) => expect(r.channels.map((x) => x.kind)).toContain('mod')) as never }),
      st('anon', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'nope' }), { check: ((r: unknown) => expect(r).toBeNull()) as never }),
      st('anon', 'cm_get_space', () => ({ p_site: 'hub', p_slug: 'lounge' }), { check: ((r: CmSpaceView | null) => expect(r).not.toBeNull()) as never }),
    ],
  },
  {
    id: 'viewer.state-and-sanctions', title: 'the viewer state lists joined spaces, tiers, unread dots and active sanctions with the notice id',
    steps: [
      st('hanbyul', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { onboarded: boolean; rules: { current: boolean }; spaces: Array<{ slug: string; tier: string; gif_can: boolean }> }) => { expect([r.onboarded, r.rules.current]).toEqual([true, true]); expect(r.spaces.map((s) => [s.slug, s.tier]).sort()).toEqual([['lounge', 'new'], ['stray-kids', 'trusted']]); }) as never }),
      st('lucie', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { is_staff: boolean; spaces: Array<{ tier: string }> }) => expect([r.is_staff, r.spaces.every((s) => s.tier === 'staff')]).toEqual([true, true])) as never }),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { save: 'm' }),
      st('hanbyul', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { spaces: Array<{ slug: string; unread_dot: boolean }> }) => expect(r.spaces.find((s) => s.slug === 'stray-kids')?.unread_dot).toBe(true)) as never }),
      st('hanbyul', 'cm_mark_read', (c) => ({ p_channel: c.w.channel.stay_general, p_seq: 9999 }), {}),
      st('hanbyul', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { spaces: Array<{ slug: string; unread_dot: boolean }> }) => expect(r.spaces.find((s) => s.slug === 'stray-kids')?.unread_dot).toBe(false)) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('mira'), p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('mira', 'cm_viewer_state', () => ({ p_site: 'kpop' }), { check: ((r: { sanctions: Array<{ kind: string; scope: string; rule: string; notice_id: number }> }, c: Ctx) => expect(r.sanctions).toMatchObject([{ kind: 'mute', scope: 'space', rule: 'R5', notice_id: bundle(c, 'act') }])) as never }),
    ],
  },

  // ---- public notice form, filters and flags
  {
    id: 'notice.public-form-needs-good-faith-and-ip-hash', title: 'the public notice form works signed out, with good faith and a hashed IP; it enters the queue as P1',
    steps: [
      st('service', 'cm_report', () => ({ p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'https://example.org/community/stray-kids/p/1-x', p_reason: 'illegal', p_notifier: { explanation: 'It breaks the law.', good_faith: true } }), bad('body_invalid')),
      st('service', 'cm_report', () => ({ p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'https://example.org/community/stray-kids/p/1-x', p_reason: 'illegal', p_notifier: { explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: 'f'.repeat(64) }), { check: ((r: { report_id: number }) => expect(r.report_id).toBeGreaterThan(0)) as never }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop' }), { check: ((r: { items: Array<{ priority: number; source: string; target: { type: string } }> }) => expect(r.items.find((i) => i.target.type === 'url')).toMatchObject({ priority: 1, source: 'reports' })) as never }),
    ],
  },
  {
    id: 'filter.hits-flag-contact-after-3', title: 'three contact-detail blocks in 24 h make a P1 flag for staff',
    steps: [
      st('service', 'cm_filter_hit', (c) => ({ p_actor: c.u('pablo'), p_category: 'contact', p_channel_kind: 'chat', p_space: c.w.space.stay }), { check: ((r: { hits_24h: number; flagged: boolean }) => expect([r.hits_24h, r.flagged]).toEqual([1, false])) as never }),
      st('service', 'cm_filter_hit', (c) => ({ p_actor: c.u('pablo'), p_category: 'contact', p_channel_kind: 'chat', p_space: c.w.space.stay }), {}),
      st('service', 'cm_filter_hit', (c) => ({ p_actor: c.u('pablo'), p_category: 'contact', p_channel_kind: 'chat', p_space: c.w.space.stay }), { check: ((r: { flagged: boolean }) => expect(r.flagged).toBe(true)) as never }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_filter: 'flags' }), { check: ((r: { items: Array<{ priority: number }> }) => expect(r.items.map((i) => i.priority)).toEqual([1])) as never }),
      st('service', 'cm_filter_upsert', (c) => ({ p_actor: c.u('lucie'), p_term: 'badword', p_lang: 'en', p_category: 'abuse', p_action: 'block', p_on: true }), bad('forbidden')),
      st('service', 'cm_filter_upsert', (c) => ({ p_actor: c.u('mingi'), p_term: 'Bad  Word', p_lang: 'en', p_category: 'abuse', p_action: 'block', p_on: true }), {}),
      st('service', 'cm_filter_list', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { terms: Array<{ term: string }> }) => expect(r.terms.map((t) => t.term)).toEqual(['bad word'])) as never }),
      st('service', 'cm_link_upsert', (c) => ({ p_actor: c.u('mingi'), p_domain: 'weverse.io', p_on: true }), {}),
      st('service', 'cm_link_upsert', (c) => ({ p_actor: c.u('mingi'), p_domain: 'bad domain', p_on: true }), bad('body_invalid')),
    ],
  },

  // ---- cron
  {
    id: 'cron.daily-is-idempotent-and-sets-trusted-and-bands', title: 'cm_daily replaces the day (a second run changes nothing), recomputes trusted and bands, archives and purges',
    steps: [
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now()).toISOString().slice(0, 10) }), { save: 'a' }),
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now()).toISOString().slice(0, 10) }), { check: ((r: { stats_rows: number }, c: Ctx) => expect(r.stats_rows).toBe((c.v.a as { stats_rows: number }).stats_rows)) as never }),
      st('service', 'cm_stats', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_from: new Date(c.driver.now()).toISOString().slice(0, 10), p_to: new Date(c.driver.now()).toISOString().slice(0, 10) }), { check: ((r: { rows: Array<{ space_id: number | null }> }) => { expect(r.rows.length).toBe(3); expect(r.rows.filter((x) => x.space_id === null).length).toBe(1); }) as never }),
      st('service', 'cm_site_facts', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop' }), { check: ((r: { open_fandom_spaces: number }) => expect(r.open_fandom_spaces).toBe(1)) as never }),
      st('service', 'cm_admin_spaces', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { spaces: unknown[] }) => expect(r.spaces.length).toBe(4)) as never }),
      st('service', 'cm_admin_spaces', (c) => ({ p_actor: c.u('dawoon') }), bad('forbidden')),
    ],
  },
  {
    id: 'cron.daily-thread-once-per-lounge-and-day', title: 'the daily thread is posted once per open Lounge and day, labelled Automatic, never by a fan',
    steps: [
      st('service', 'cm_daily_thread', () => ({ p_site: 'kpop', p_quiz: 'quiz-1', p_day: '2026-11-24' }), { save: 't', check: ((r: { created: boolean; post_id: number }) => expect(r.created).toBe(true)) as never }),
      st('service', 'cm_daily_thread', () => ({ p_site: 'kpop', p_quiz: 'quiz-1', p_day: '2026-11-24' }), { check: ((r: { created: boolean }) => expect(r.created).toBe(false)) as never }),
      st('service', 'cm_daily_thread', () => ({ p_site: 'hub', p_quiz: 'quiz-1', p_day: '2026-11-24' }), { check: ((r: { created: boolean }) => expect(r.created).toBe(false)) as never }),
      st('anon', 'cm_get_post', (c) => ({ p_post: (c.v.t as { post_id: number }).post_id }), { check: ((r: { author: unknown; author_kind: string; flair: string }) => expect([r.author, r.author_kind, r.flair]).toEqual([null, 'system', 'Daily thread'])) as never }),
    ],
  },
  {
    id: 'cron.digest-batch-is-opt-in', title: 'the weekly digest picks only fans who opted in, once per week',
    steps: [
      st('service', 'cm_post_create', POST('mira'), {}),
      st('service', 'cm_set_prefs', (c) => ({ p_actor: c.u('hanbyul'), p_digest_weekly: true }), {}),
      st('service', 'cm_digest_batch', () => ({ p_week: '2026-11-30', p_limit: 50 }), { check: ((r: { users: Array<{ top_posts: unknown[] }> }) => { expect(r.users.length).toBe(1); expect(r.users[0]!.top_posts.length).toBe(1); }) as never }),
      st('service', 'cm_digest_mark', (c) => ({ p_user: c.u('hanbyul'), p_week: '2026-11-30' }), {}),
      st('service', 'cm_digest_batch', () => ({ p_week: '2026-11-30', p_limit: 50 }), { check: ((r: { users: unknown[] }) => expect(r.users.length).toBe(0)) as never }),
    ],
  },

  // ---- GIFs (17)
  {
    id: 'gifs.gate-and-media-validation', title: 'the gate says why; a media row needs https, a provider host and sane sizes',
    steps: [
      st('service', 'cm_gif_gate', (c) => ({ p_actor: c.u('mira'), p_space: c.w.space.stay }), { check: ((r: { gate: string }) => expect(r.gate).toBe('ok')) as never }),
      st('service', 'cm_gif_gate', (c) => ({ p_actor: c.u('rin'), p_space: c.w.space.stay }), { check: ((r: { gate: string }) => expect(r.gate).toBe('not_member')) as never }),
      st('service', 'cm_gif_gate', (c) => ({ p_actor: c.u('fresh'), p_space: c.w.space.stay }), { check: ((r: { gate: string }) => expect(r.gate).toBe('not_onboarded')) as never }),
      st('service', 'cm_gif_gate', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.lounge, p_channel: c.w.channel.lounge_mods }), { check: ((r: { gate: string }) => expect(r.gate).toBe('mod_room')) as never }),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('a1', { still_url: 'http://media.fixture.test/a1/s.webp' })] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('a1', { still_url: 'https://10.0.0.1/a1/s.webp' })] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('a1', { w: 8 })] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('bad id')] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: Array.from({ length: 51 }, (_, i) => gifRow(`g${i}`)) }), bad('body_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('a1')] }), { check: ((r: { upserted: number }) => expect(r.upserted).toBe(1)) as never }),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('a1')] }), { check: ((r: { upserted: number }) => expect(r.upserted).toBe(1)) as never }),
    ],
  },
  {
    id: 'gifs.send-shape-cap-duplicate-and-places', title: 'a GIF message stores w and h from the media row; one per 30 s; not in a mod room; never twice in 60 s; new members are locked',
    steps: [
      upsertGif('a1'), upsertGif('a2'),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'nope' } }), bad('gif_invalid')),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a1', url: 'https://x' } }), bad('gif_invalid')),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_kind: 'quiz_card', p_gif: { p: 'fixture', id: 'a1' } }), bad('gif_invalid')),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a1', alt: 'Happy dance' } }), { save: 'g', check: ((r: { message: { gif: { w: number; h: number; id: string; alt: string }; body: string | null } }) => { expect(r.message.gif).toEqual({ p: 'fixture', id: 'a1', w: 480, h: 270, alt: 'Happy dance' }); expect(r.message.body).toBeNull(); }) as never }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a1' } }), { advance: 5_000, ...bad('duplicate') }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a2' } }), bad('gif_rate', () => ({ retry_after: 25 }))),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'with text', p_gif: { p: 'fixture', id: 'a2' } }), { advance: 26_000 }),
      st('service', 'cm_send', (c) => ({ ...SEND('lucie', 'lounge_mods')(c), p_body: null, p_gif: { p: 'fixture', id: 'a2' } }), bad('gif_not_here')),
      st('service', 'cm_send', (c) => ({ ...SEND('lucie', 'lounge_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a2', spoiler: true } }), { check: ((r: { message: { gif: { spoiler: boolean } } }) => expect(r.message.gif.spoiler).toBe(true)) as never }),
      st('service', 'cm_onboard', (c) => ({ p_actor: c.u('jae'), p_birth_ym: '2004-06-01', p_rules_version: 1 }), {}),
      setup(async (c) => c.driver.stamp('jae', 'kpop')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('jae'), p_space: c.w.space.stay }), {}),
      st('service', 'cm_send', (c) => ({ ...SEND('jae', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a2' } }), bad('gif_locked', () => ({ reason: 'new_member' }))),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('old', { resolved_at: '2026-01-01T00:00:00.000Z' })] }), {}),
      st('service', 'cm_send', (c) => ({ ...SEND('sol', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'old' } }), bad('gif_invalid')),
    ],
  },
  {
    id: 'gifs.edit-removes-never-swaps', title: 'an edit may remove the GIF of a message or comment, never add or swap one',
    steps: [
      upsertGif('a1'),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'look', p_gif: { p: 'fixture', id: 'a1' } }), { save: 'g' }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('mira'), p_message: msgId(c, 'g'), p_body: 'look again', p_remove_gif: true }), { check: ((r: { message: { gif: unknown; body: string } }) => expect([r.message.gif, r.message.body]).toEqual([null, 'look again'])) as never }),
      st('service', 'cm_send', (c) => ({ ...SEND('sol', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a1' } }), { save: 'only' }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('sol'), p_message: msgId(c, 'only'), p_body: '', p_remove_gif: true }), bad('body_invalid')),
    ],
  },
  {
    id: 'gifs.post-limit-of-3-and-comments', title: 'a post holds at most 3 top-level GIF blocks; a comment holds one',
    steps: [
      upsertGif('a1'), upsertGif('a2'), upsertGif('a3'), upsertGif('a4'),
      st('service', 'cm_post_create', (c) => POST('mira', { p_body: doc('four gifs', ['a1', 'a2', 'a3', 'a4'].map((id) => ({ p: 'fixture', id, w: 480, h: 270 }))) })(c), bad('gif_limit')),
      st('service', 'cm_post_create', (c) => POST('mira', { p_body: doc('wrong size', [{ p: 'fixture', id: 'a1', w: 100, h: 100 }]) })(c), bad('gif_invalid')),
      st('service', 'cm_post_create', (c) => POST('mira', { p_body: doc('with a url', [{ p: 'fixture', id: 'a1', w: 480, h: 270, src: 'https://x' }]) })(c), bad('gif_invalid')),
      st('service', 'cm_post_create', (c) => POST('mira', { p_body: doc('three gifs', ['a1', 'a2', 'a3'].map((id) => ({ p: 'fixture', id, w: 480, h: 270 }))) })(c), { save: 'post' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'post'), p_body: null, p_gif: { p: 'fixture', id: 'a4' } }), { save: 'c', check: ((r: { comment: { gif: { w: number } } }) => expect(r.comment.gif.w).toBe(480)) as never }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'post'), p_body: null, p_gif: { p: 'fixture', id: 'a1' } }), { advance: 12_000, ...bad('gif_rate') }),
    ],
  },
  {
    id: 'gifs.block-everywhere', title: 'blocking a GIF tombstones a message, a comment and a post block, notifies each author once and refuses it afterwards',
    steps: [
      upsertGif('a1'),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'one', p_gif: { p: 'fixture', id: 'a1' } }), { save: 'msg' }),
      st('service', 'cm_post_create', (c) => POST('sol', { p_body: doc('post', [{ p: 'fixture', id: 'a1', w: 480, h: 270 }]) })(c), { save: 'post' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'post'), p_body: 'c', p_gif: { p: 'fixture', id: 'a1' } }), { save: 'cm' }),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('teo'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'Not fine for 15 year olds.' }), bad('forbidden', () => ({ reason: 'probation' }))),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('hanbyul'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'No.' }), bad('forbidden')),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('lucie'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4' as never, p_reason: '' }), bad('reason_required')),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('lucie'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'Not fine for 15 year olds.' }), {
        save: 'blk', check: ((r: { places: number; authors: number; channels: number[]; effects: { gif_channels: number[] } }, c: Ctx) => { expect(r.places).toBe(3); expect(r.authors).toBe(3); expect(r.channels).toEqual([c.w.channel.stay_general]); expect(r.effects.gif_channels).toEqual(r.channels); }) as never,
      }),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).find((m) => m.id === msgId(c, 'msg'))?.gif).toEqual({ removed: true, p: 'fixture', id: 'a1' })) as never }),
      st('anon', 'cm_get_post', (c) => ({ p_post: postId(c, 'post') }), { check: ((r: { body: { content: Array<{ type: string; attrs: Record<string, unknown> }> } }) => expect(r.body.content.find((n) => n.type === 'gif')?.attrs).toEqual({ removed: true, p: 'fixture', id: 'a1' })) as never }),
      setup(async (c) => { for (const k of ['mira', 'sol', 'yuna']) expect(await c.driver.bell(k), k).toEqual(k === 'sol' ? ['cm_comment', 'cm_mod'] : ['cm_mod']); }),
      st('service', 'cm_send', (c) => ({ ...SEND('lucie', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a1' } }), bad('gif_blocked')),
      st('service', 'cm_gif_blocklist', () => ({}), { check: ((r: { ids: string[] }) => expect(r.ids).toEqual(['fixture:a1'])) as never }),
      st('service', 'cm_gif_unblock', (c) => ({ p_actor: c.u('lucie'), p_block: (c.v.blk as { block_id: number }).block_id }), bad('forbidden')),
      st('service', 'cm_gif_unblock', (c) => ({ p_actor: c.u('mingi'), p_block: (c.v.blk as { block_id: number }).block_id }), {}),
      st('service', 'cm_gif_blocklist', () => ({}), { check: ((r: { ids: string[] }) => expect(r.ids).toEqual([])) as never }),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general, p_limit: 100 }), { check: ((r: CmHistory, c: Ctx) => expect(views(r).find((m) => m.id === msgId(c, 'msg'))?.gif).toEqual({ removed: true, p: 'fixture', id: 'a1' })) as never }),
    ],
  },
  {
    id: 'gifs.block-notice-and-appeal', title: 'the author of a blocked GIF gets a notice and may appeal; a reversal lifts the block, the tombstone stays',
    steps: [
      upsertGif('a1'),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'one', p_gif: { p: 'fixture', id: 'a1', alt: 'Happy dance' } }), { save: 'msg' }),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('lucie'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'Not fine for 15 year olds.' }), { save: 'blk' }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_action: 'gif_block' }), { save: 'aud', check: ((r: { rows: Array<{ bundle_id: number }> }) => expect(r.rows.length).toBe(1)) as never }),
      st('mira', 'cm_my_notice', (c) => ({ p_id: (c.v.aud as { rows: Array<{ bundle_id: number }> }).rows[0]!.bundle_id }), { check: ((r: CmNotice) => { expect(r.what[0]?.action).toBe('gif_block'); expect(r.content?.kind).toBe('gif'); expect(r.content?.text).toBe('Happy dance'); }) as never }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('mira'), p_bundle: (c.v.aud as { rows: Array<{ bundle_id: number }> }).rows[0]!.bundle_id, p_body: 'It was a happy dance.' }), { save: 'ap', check: ((r: { assigned_to: string }, c: Ctx) => expect(r.assigned_to).toBe(c.u('mingi'))) as never }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('mingi'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'reversed', p_note: 'It is fine.' }), { check: ((r: { restored: string[] }) => expect(r.restored).toEqual(['gif_unblock'])) as never }),
      st('service', 'cm_gif_blocklist', () => ({}), { check: ((r: { ids: string[] }) => expect(r.ids).toEqual([])) as never }),
      st('service', 'cm_send', (c) => ({ ...SEND('sol', 'stay_general')(c), p_body: null, p_gif: { p: 'fixture', id: 'a1' } }), {}),
    ],
  },
  {
    id: 'gifs.search-buckets-and-blocked-words', title: 'search buckets answer retry_after past the cap; blocked search words are listed',
    steps: [
      ...Array.from({ length: 30 }, () => st('service', 'cm_rate_take', (c) => ({ p_actor: c.u('mira'), p_bucket: 'gif_search', p_window_s: 60, p_max: 30 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBe(0)) as never })),
      st('service', 'cm_rate_take', (c) => ({ p_actor: c.u('mira'), p_bucket: 'gif_search', p_window_s: 60, p_max: 30 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBeGreaterThan(0)) as never }),
      st('service', 'cm_rate_take', (c) => ({ p_actor: c.u('sol'), p_bucket: 'gif_search', p_window_s: 60, p_max: 30 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBe(0)) as never }),
      st('service', 'cm_rate_take', (c) => ({ p_actor: c.u('mira'), p_bucket: 'gif_search', p_window_s: 60, p_max: 30 }), { advance: 61_000, check: ((r: { retry_after: number }) => expect(r.retry_after).toBe(0)) as never }),
      st('service', 'cm_gif_term_upsert', (c) => ({ p_actor: c.u('lucie'), p_term: 'Naughty', p_on: true }), bad('forbidden')),
      st('service', 'cm_gif_term_upsert', (c) => ({ p_actor: c.u('mingi'), p_term: ' Naughty  ', p_on: true }), {}),
      st('service', 'cm_gif_blocklist', () => ({}), { check: ((r: { terms: string[] }) => expect(r.terms).toEqual(['naughty'])) as never }),
      st('service', 'cm_gif_term_upsert', (c) => ({ p_actor: c.u('mingi'), p_term: 'naughty', p_on: false }), {}),
      st('service', 'cm_gif_blocklist', () => ({}), { check: ((r: { terms: string[] }) => expect(r.terms).toEqual([])) as never }),
    ],
  },
  {
    id: 'staff.reads-members-notes-and-queue-claim', title: 'staff read members and notes; a queue item is claimed by one moderator at a time',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'private_life' }), { save: 'r' }),
      st('service', 'cm_queue_claim', (c) => ({ p_actor: c.u('lucie'), p_report_ids: [(c.v.r as { report_id: number }).report_id] }), { check: ((r: { assigned: number[] }) => expect(r.assigned.length).toBe(1)) as never }),
      st('service', 'cm_queue_claim', (c) => ({ p_actor: c.u('dawoon'), p_report_ids: [(c.v.r as { report_id: number }).report_id] }), { check: ((r: { assigned: number[]; taken_by: Array<{ handle: string }> }) => expect([r.assigned, r.taken_by[0]?.handle]).toEqual([[], 'lucie_stay'])) as never }),
      st('service', 'cm_queue_claim', (c) => ({ p_actor: c.u('hanbyul'), p_report_ids: [(c.v.r as { report_id: number }).report_id] }), bad('forbidden')),
      st('service', 'cm_queue_item', (c) => ({ p_actor: c.u('lucie'), p_key: `t:message:${msgId(c, 'm')}` }), { check: ((r: { item: { assigned_to: { handle: string } }; context: { target: { id: number }; before: unknown[] }; author: { handle: string }; reporters: Array<{ handle: string }> }, c: Ctx) => { expect(r.item.assigned_to.handle).toBe('lucie_stay'); expect(r.context.target.id).toBe(msgId(c, 'm')); expect(r.context.before.length).toBeGreaterThan(0); expect(r.author.handle).toBe('yuna_dive'); expect(r.reporters[0]?.handle).toBe('noor_once'); }) as never }),
      st('service', 'cm_member_note', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_user: c.u('yuna'), p_body: 'Talked about fan wars on DM-free chat.' }), {}),
      st('service', 'cm_member_list', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_q: 'yuna' }), { check: ((r: { members: Array<{ notes: unknown[]; tier: string }> }) => expect([r.members.length, r.members[0]?.notes.length, r.members[0]?.tier]).toEqual([1, 1, 'member'])) as never }),
      st('service', 'cm_member_list', (c) => ({ p_actor: c.u('hanbyul'), p_space: c.w.space.stay }), bad('forbidden')),
      st('service', 'cm_staff_list', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), { check: ((r: { staff: Array<{ user: { handle: string }; role: string }> }) => expect(r.staff.map((s) => s.user.handle).sort()).toEqual(['dawoon', 'lucie_stay', 'teo_army'])) as never }),
      st('service', 'cm_sanction_list', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_active: true }), { check: ((r: { sanctions: unknown[] }) => expect(r.sanctions.length).toBe(0)) as never }),
    ],
  },
  // ---- COMMUNITY-1 round D and C (lane requests CMD.md and CMC.md)
  {
    id: 'queue.notifier-email-tier-plays-radius-and-reveal', title: 'the queue item carries the notifier email, the assignee name, the reporter tier and the author plays; the context radius pages; a reveal is one audit line',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: null, p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'illegal', p_notifier: { name: 'A reader', email: 'reader@example.test', explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: 'e'.repeat(64) }), { save: 'r1',
        check: ((r: { reference: string; report_id: number }) => expect(r.reference).toMatch(/^N-\d{4}-\d{4}$/)) as never }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('hanbyul'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), { save: 'r2' }),
      st('service', 'cm_queue_claim', (c) => ({ p_actor: c.u('lucie'), p_report_ids: [(c.v.r1 as { report_id: number }).report_id, (c.v.r2 as { report_id: number }).report_id] }), {}),
      st('service', 'cm_queue_item', (c) => ({ p_actor: c.u('lucie'), p_key: `t:message:${msgId(c, 'm')}` }), { check: ((r: { item: { assigned_to: { name?: string } | null }; author: { plays?: number }; reporters: Array<{ handle: string | null; tier?: string | null }>; context: { before: unknown[] } }) => {
        expect('notifier_email' in r.item).toBe(false);
        expect(r.item.assigned_to?.name).toBe('Lucie');
        expect(r.author.plays).toBe(30);
        expect(r.reporters.map((x) => [x.handle, x.tier])).toEqual([[null, null], ['hanbyul_skz', 'trusted']]);
        expect(r.context.before.length).toBe(10);
      }) as never }),
      st('service', 'cm_queue_item', (c) => ({ p_actor: c.u('lucie'), p_key: `t:message:${msgId(c, 'm')}`, p_radius: 3 }), { check: ((r: { context: { before: unknown[]; after: unknown[] } }) => expect([r.context.before.length, r.context.after.length]).toEqual([3, 0])) as never }),
      st('service', 'cm_queue_item', (c) => ({ p_actor: c.u('lucie'), p_key: `t:message:${msgId(c, 'm')}`, p_radius: 99 }), { check: ((r: { context: { before: unknown[] } }) => expect(r.context.before.length).toBe(35)) as never }),
      st('service', 'cm_queue_reveal', (c) => ({ p_actor: c.u('hanbyul'), p_key: `t:message:${msgId(c, 'm')}` }), bad('forbidden')),
      st('service', 'cm_queue_reveal', (c) => ({ p_actor: c.u('lucie'), p_key: 't:message:999999' }), bad('not_found')),
      st('service', 'cm_queue_reveal', (c) => ({ p_actor: c.u('lucie'), p_key: `t:message:${msgId(c, 'm')}` }), { check: ((r: { ok: boolean }) => expect(r.ok).toBe(true)) as never }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_action: 'reveal' }), { check: ((r: { rows: Array<{ actor: { handle: string }; target_type: string; undone?: boolean }> }) => expect(r.rows.map((x) => [x.actor.handle, x.target_type, x.undone])).toEqual([['lucie_stay', 'message', false]])) as never }),
    ],
  },
  {
    id: 'audit.undone-flag', title: 'an audit row says whether its bundle was undone',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_action: 'hide' }), { check: ((r: { rows: Array<{ undone?: boolean }> }) => expect(r.rows.map((x) => x.undone)).toEqual([false])) as never }),
      st('service', 'cm_mod_undo', (c) => ({ p_actor: c.u('lucie'), p_bundle: bundle(c, 'act') }), { advance: 4_000 }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_action: 'hide' }), { check: ((r: { rows: Array<{ undone?: boolean }> }) => expect(r.rows.map((x) => x.undone)).toEqual([true])) as never }),
    ],
  },
  {
    id: 'notice.staff-read-for-the-email', title: 'cm_notice_of gives the statement of a notice to staff of its space and to nobody else',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_notice_of', (c) => ({ p_actor: c.u('mira'), p_user: c.u('yuna'), p_id: bundle(c, 'act') }), bad('forbidden')),
      st('service', 'cm_notice_of', (c) => ({ p_actor: c.u('lucie'), p_user: c.u('mira'), p_id: bundle(c, 'act') }), bad('not_your_notice')),
      st('service', 'cm_notice_of', (c) => ({ p_actor: c.u('lucie'), p_user: c.u('yuna'), p_id: bundle(c, 'act') + 99 }), bad('not_your_notice')),
      st('service', 'cm_notice_of', (c) => ({ p_actor: c.u('lucie'), p_user: c.u('yuna'), p_id: bundle(c, 'act') }), { check: ((r: CmNotice, c: Ctx) => { expect(r.id).toBe(bundle(c, 'act')); expect(r.what.map((x) => x.action)).toEqual(['hide', 'mute']); expect(r.rule).toBe('R5'); expect(r.content?.kind).toBe('message'); expect(r.appeal.can_appeal).toBe(true); }) as never }),
      st('anon', 'cm_notice_of', (c) => ({ p_actor: c.u('lucie'), p_user: c.u('yuna'), p_id: bundle(c, 'act') }), bad('permission_denied')),
    ],
  },
  {
    id: 'gifs.block-list-for-the-console', title: 'cm_gif_block_list gives the active blocks and words with title, still, creator and places, to global staff only',
    steps: [
      upsertGif('a1'),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'one', p_gif: { p: 'fixture', id: 'a1' } }), {}),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('lucie'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'Not fine for 15 year olds.' }), {}),
      st('service', 'cm_gif_term_upsert', (c) => ({ p_actor: c.u('mingi'), p_term: 'naughty', p_on: true }), {}),
      st('service', 'cm_gif_block_list', (c) => ({ p_actor: c.u('lucie') }), bad('forbidden')),
      st('service', 'cm_gif_block_list', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { blocks: Array<{ kind: string; gif_id: string | null; term: string | null; title: string | null; still_url: string | null; places_removed: number; created_by: { handle: string } | null }> }) => {
        expect(r.blocks.map((b) => [b.kind, b.gif_id, b.term])).toEqual([['gif', 'a1', null], ['term', null, 'naughty']]);
        expect(r.blocks[0]).toMatchObject({ title: 'Happy dance', places_removed: 1, created_by: { handle: 'lucie_stay' } });
        expect(r.blocks[0]?.still_url).toContain('/a1/s.webp');
        expect(r.blocks[1]?.title).toBeNull();
      }) as never }),
    ],
  },
  {
    id: 'cron.daily-writes-one-whole-site-row-per-day', title: 'cm_daily writes one whole-site row per site per day, empty days included, with the removals, mutes, bans, appeals and the median review time',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'insult' }), { save: 'r' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R5', p_reason: 'Fan wars.', p_report: (c.v.r as { report_id: number }).report_id }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'It was a joke.' }), { save: 'ap' }),
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now()).toISOString().slice(0, 10) }), {}),
      st('service', 'cm_stats', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_from: new Date(c.driver.now() - DAY).toISOString().slice(0, 10), p_to: new Date(c.driver.now() + DAY).toISOString().slice(0, 10) }), { check: ((r: { rows: Array<{ space_id: number | null; messages: number; reports: number; actions: Record<string, unknown> }> }) => {
        const site = r.rows.filter((x) => x.space_id === null);
        expect(site.length).toBe(1);
        expect(site[0]?.reports).toBe(1);
        expect(site[0]?.actions).toEqual({ removed: { R5: 1 }, mutes: 1, space_bans: 0, community_bans: 0, appeals: 1, reversed: 0 });
      }) as never }),
      // a quiet day after the site opened still has its row; a day before it opened has none
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now() - 3 * DAY).toISOString().slice(0, 10) }), {}),
      st('service', 'cm_stats', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_from: new Date(c.driver.now() - 3 * DAY).toISOString().slice(0, 10), p_to: new Date(c.driver.now() - 3 * DAY).toISOString().slice(0, 10) }), { check: ((r: { rows: Array<{ space_id: number | null; messages: number; actions: Record<string, unknown> }> }) => {
        const site = r.rows.filter((x) => x.space_id === null);
        expect(site.length).toBe(1);
        expect(site[0]).toMatchObject({ messages: 0, actions: { removed: {}, mutes: 0, space_bans: 0, community_bans: 0, appeals: 0, reversed: 0 } });
      }) as never }),
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now() - 90 * DAY).toISOString().slice(0, 10) }), {}),
      st('service', 'cm_stats', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_from: new Date(c.driver.now() - 90 * DAY).toISOString().slice(0, 10), p_to: new Date(c.driver.now() - 90 * DAY).toISOString().slice(0, 10) }), { check: ((r: { rows: Array<{ space_id: number | null }> }) => expect(r.rows.filter((x) => x.space_id === null).length).toBe(0)) as never }),
    ],
  },
  {
    id: 'apply.status-and-gates', title: 'the fan reads their own application status and eligibility; a fan under the bar of plays or holding two spaces cannot apply',
    steps: [
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop' }), { check: ((r: { application: unknown; eligibility: { ok: boolean } }) => { expect(r.application).toBeNull(); expect(r.eligibility).toEqual({ ok: true }); }) as never }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('kai'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string } }) => expect(r.eligibility).toEqual({ ok: false, reason: 'age' })) as never }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('jae'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string } }) => expect(r.eligibility).toEqual({ ok: false, reason: 'not_onboarded' })) as never }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('lucie'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string } }) => expect(r.eligibility).toEqual({ ok: false, reason: 'max_spaces' })) as never }),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('lucie'), p_space_target: 'bts', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('not_eligible', () => ({ reason: 'max_spaces' }))),
      setup(async (c) => c.driver.setPlays('sol', 5)),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string; played?: number } }) => expect(r.eligibility).toEqual({ ok: false, reason: 'plays', played: 5 })) as never }),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('sol'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('not_eligible', () => ({ reason: 'plays', played: 5 }))),
      setup(async (c) => c.driver.addQuiz('sol', 'stray-kids')),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean } }) => expect(r.eligibility).toEqual({ ok: true })) as never }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('sol'), p_site: 'anime' }), { check: ((r: { eligibility: { ok: boolean; reason?: string } }) => expect(r.eligibility).toEqual({ ok: false, reason: 'plays', played: 5 })) as never }),
      setup(async (c) => { await c.driver.setPlays('sol', 20); await c.driver.setAccountAge('sol', 10 * DAY); }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string; from?: string } }) => { expect(r.eligibility.reason).toBe('account_age'); expect(typeof r.eligibility.from).toBe('string'); }) as never }),
      setup(async (c) => c.driver.setAccountAge('sol', 400 * DAY)),
      st('service', 'cm_send', SEND('pablo', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('sol'), p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('sol'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string; notice?: number; from?: string } }, c: Ctx) => { expect(r.eligibility.reason).toBe('sanction'); expect(r.eligibility.notice).toBe(bundle(c, 'act')); expect(typeof r.eligibility.from).toBe('string'); }) as never }),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('sol'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('not_eligible', (c) => ({ reason: 'sanction', notice: bundle(c, 'act') }))),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('noor'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), { save: 'a' }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop' }), { check: ((r: { application: { target: string; space_label: string; status: string; answer_by: string | null; reapply_from: string | null } | null; eligibility: { ok: boolean } }) => {
        expect(r.application).toMatchObject({ target: 'stray-kids', space_label: 'Stray Kids', status: 'submitted', reapply_from: null });
        expect(typeof r.application?.answer_by).toBe('string');
      }) as never }),
      st('service', 'cm_application_list', (c) => ({ p_actor: c.u('mingi'), p_status: 'submitted' }), { check: ((r: { applications: Array<{ plays?: number; clean_90d?: boolean }> }) => expect([r.applications[0]?.plays, r.applications[0]?.clean_90d]).toEqual([30, true])) as never }),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('mingi'), p_application: (c.v.a as { application_id: number }).application_id, p_status: 'declined' }), {}),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop' }), { check: ((r: { application: { status: string; answer_by: string | null; reapply_from: string | null } | null }) => {
        expect(r.application?.status).toBe('declined'); expect(r.application?.answer_by).toBeNull(); expect(typeof r.application?.reapply_from).toBe('string');
      }) as never }),
      st('service', 'cm_apply_status', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop' }), { check: ((r: { eligibility: { ok: boolean; reason?: string; from?: string } }) => { expect(r.eligibility.reason).toBe('reapply'); expect(typeof r.eligibility.from).toBe('string'); }) as never }),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('noor'), p_space_target: 'bts', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), bad('not_eligible', () => ({ reason: 'reapply' }))),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('noor'), p_space_target: 'bts', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), { advance: 91 * DAY }),
      st('anon', 'cm_apply_status', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop' }), bad('permission_denied')),
    ],
  },
  {
    id: 'requests.plays-of-the-last-90-days', title: 'a request row carries the plays of its group in the last 90 days; a row without a group has none',
    steps: [
      setup(async (c) => { await c.driver.addGroupPlays('stray-kids', 40, 10); await c.driver.addGroupPlays('stray-kids', 7, 100); }),
      st('anon', 'cm_request_board', () => ({ p_site: 'kpop' }), { check: ((r: { rows: Array<{ target: string; plays90?: number | null }> }) => expect(r.rows.map((x) => [x.target, x.plays90])).toEqual([['stray-kids', 40], ['bts', 0], ['general-kpop', 0]])) as never }),
      st('anon', 'cm_request_board', () => ({ p_site: 'hub' }), { check: ((r: { rows: Array<{ target: string; plays90?: number | null }> }) => expect(r.rows.map((x) => [x.target, x.plays90])).toEqual([['lounge', null]])) as never }),
    ],
  },
  {
    id: 'spaces.set-access-alone', title: 'the owner changes the access of a space without moving its status',
    steps: [
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'open', p_access: 'invite' }), { check: ((r: { space: { status: string; access: string } }) => expect([r.space.status, r.space.access]).toEqual(['open', 'invite'])) as never }),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_status: 'open', p_access: 'open' }), { check: ((r: { space: { status: string; access: string } }) => expect([r.space.status, r.space.access]).toEqual(['open', 'open'])) as never }),
      st('service', 'cm_space_set_status', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_status: 'open', p_access: 'invite' }), bad('forbidden')),
    ],
  },
  {
    id: 'staff.probation-review-and-two-step', title: 'a space admin confirms, extends once or reminds a moderator on probation; the staff list shows the two-step factor and the extension',
    steps: [
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'extend' }), bad('forbidden')),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('mira'), p_action: 'extend' }), bad('action_invalid')),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'pause' as never }), bad('action_invalid')),
      st('service', 'cm_staff_list', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), { save: 'before', check: ((r: { staff: Array<{ user: { handle: string }; two_step?: boolean | null; probation_extended?: boolean }> }) => {
        expect(r.staff.map((x) => [x.user.handle, x.two_step, x.probation_extended])).toEqual([['dawoon', false, false], ['lucie_stay', false, false], ['teo_army', false, false]]);
      }) as never }),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'extend' }), { save: 'ext' }),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'extend' }), bad('action_invalid', () => ({ reason: 'already_extended' }))),
      setup(async (c) => c.driver.setTwoStep('teo', true)),
      st('service', 'cm_staff_list', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), { check: ((r: { staff: Array<{ user: { handle: string }; two_step?: boolean | null; probation_extended?: boolean; probation_until: string | null }> }, c: Ctx) => {
        const teo = r.staff.find((x) => x.user.handle === 'teo_army')!;
        expect([teo.two_step, teo.probation_extended]).toEqual([true, true]);
        const first = (c.v.before as { staff: Array<{ user: { handle: string }; probation_until: string | null }> }).staff.find((x) => x.user.handle === 'teo_army')!;
        expect(Date.parse(teo.probation_until!) - Date.parse(first.probation_until!)).toBeGreaterThanOrEqual(29 * DAY);
      }) as never }),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'remind' }), bad('action_invalid', () => ({ reason: 'not_away' }))),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'remind' }), { advance: 31 * DAY, check: ((r: { member: { user_id: string } }, c: Ctx) => expect(r.member.user_id).toBe(c.u('teo'))) as never }),
      setup(async (c) => expect((await c.driver.bell('teo')).filter((t) => t === 'cm_role').length).toBe(2)),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'confirm' }), { check: ((r: { member: { probation_until: string | null } }) => expect(r.member.probation_until).toBeNull()) as never }),
      st('service', 'cm_probation_review', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_user: c.u('teo'), p_action: 'confirm' }), bad('action_invalid', () => ({ reason: 'not_on_probation' }))),
    ],
  },
  {
    id: 'staff.user-by-handle', title: 'global staff resolve a handle to an account; nobody else, and an unknown handle is not found',
    steps: [
      st('service', 'cm_user_by_handle', (c) => ({ p_actor: c.u('mingi'), p_handle: '@Dawoon' }), { check: ((r: { user: { id: string; handle: string } }, c: Ctx) => expect([r.user.handle, r.user.id]).toEqual(['dawoon', c.u('dawoon')])) as never }),
      st('service', 'cm_user_by_handle', (c) => ({ p_actor: c.u('lucie'), p_handle: 'dawoon' }), bad('forbidden')),
      st('service', 'cm_user_by_handle', (c) => ({ p_actor: c.u('mingi'), p_handle: 'nobody_here' }), bad('not_found')),
    ],
  },
  {
    id: 'appeals.escalate-to-the-owner', title: 'a moderator escalates an appeal to the owner with no report: the owner is assigned and an alert goes out',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'It was a joke.' }), { save: 'ap' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_target_type: 'appeal', p_target_id: '99999', p_actions: [{ action: 'escalate' }] }), bad('not_found')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_target_type: 'appeal', p_target_id: String((c.v.ap as { appeal_id: number }).appeal_id), p_actions: [{ action: 'hide' }] }), bad('action_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('hanbyul'), p_target_type: 'appeal', p_target_id: String((c.v.ap as { appeal_id: number }).appeal_id), p_actions: [{ action: 'escalate' }] }), bad('forbidden')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('dawoon'), p_target_type: 'appeal', p_target_id: String((c.v.ap as { appeal_id: number }).appeal_id), p_actions: [{ action: 'escalate' }] }), { check: ((r: { notice_id: number | null; effects: { alerts?: Array<{ kind: string }> } }) => { expect(r.notice_id).toBeNull(); expect(r.effects.alerts?.[0]?.kind).toBe('escalation'); }) as never }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('mingi'), p_filter: 'appeals' }), { check: ((r: { items: Array<{ appeal_id: number | null; assigned_to: { handle: string } | null }> }) => expect(r.items.map((x) => x.assigned_to?.handle)).toEqual(['mingi'])) as never }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('mingi'), p_action: 'escalate' }), { check: ((r: { rows: Array<{ target_type: string; appeal_id: number | null; report_id: number | null }> }, c: Ctx) => expect(r.rows.map((x) => [x.target_type, x.appeal_id, x.report_id])).toEqual([['appeal', (c.v.ap as { appeal_id: number }).appeal_id, null]])) as never }),
    ],
  },
  {
    id: 'posts.series-of-a-lounge-post-and-the-doc-markers', title: 'a spoiler line in the anime Lounge names a published series; a poll marker and a quiz node are accepted in a document',
    steps: [
      st('service', 'cm_post_create', (c) => POST('emi', { p_space: c.w.space.anime, p_flair: 'Discussion', p_spoiler_arc_ord: 3 })(c), bad('spoiler_invalid')),
      st('service', 'cm_post_create', (c) => POST('emi', { p_space: c.w.space.anime, p_flair: 'Discussion', p_spoiler_arc_ord: 3, p_series_group_id: c.w.group['anime-mix'] })(c), bad('spoiler_invalid')),
      setup(async (c) => c.driver.addSeries('anime-mix')),
      st('service', 'cm_post_create', (c) => POST('hanbyul', { p_space: c.w.space.stay, p_series_group_id: c.w.group['anime-mix'] })(c), bad('spoiler_invalid')),
      st('service', 'cm_post_create', (c) => POST('emi', { p_space: c.w.space.anime, p_flair: 'Discussion', p_spoiler_arc_ord: 3, p_series_group_id: c.w.group['anime-mix'] })(c), { save: 'p', check: ((r: { post: { series_group_id?: number | null; spoiler_arc_ord: number | null } }, c: Ctx) => expect([r.post.series_group_id, r.post.spoiler_arc_ord]).toEqual([c.w.group['anime-mix'], 3])) as never }),
      st('anon', 'cm_get_post', (c) => ({ p_post: postId(c, 'p') }), { check: ((r: { series_group_id?: number | null }, c: Ctx) => expect(r.series_group_id).toBe(c.w.group['anime-mix'])) as never }),
      st('service', 'cm_post_create', (c) => POST('emi', { p_space: c.w.space.anime, p_flair: 'Discussion', p_body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiz to try' }] }, { type: 'poll' }, { type: 'quiz', attrs: { site: 'anime', quiz_id: 'quiz-one' } }] } })(c), { check: ((r: { post: { id: number } }) => expect(r.post.id).toBeGreaterThan(0)) as never }),
    ],
  },
  {
    id: 'posts.legacy-lookup', title: 'a legacy reference finds its post, with its space and status; an unknown reference finds nothing',
    steps: [
      st('service', 'cm_daily_thread', () => ({ p_site: 'kpop', p_quiz: 'quiz-1', p_day: '2026-11-24' }), { save: 't' }),
      st('anon', 'cm_legacy_post', () => ({ p_ref: 'daily:kpop:2026-11-24' }), { check: ((r: { space_slug: string; post_id: number; status: string }, c: Ctx) => expect([r.space_slug, r.post_id, r.status]).toEqual(['lounge', (c.v.t as { post_id: number }).post_id, 'visible'])) as never }),
      st('anon', 'cm_legacy_post', () => ({ p_ref: 'thread:123456' }), { check: ((r: unknown) => expect(r).toBeNull()) as never }),
    ],
  },
  {
    id: 'profile.card-redacts-and-spaces-row', title: 'the profile card never returns a bio, for anybody; the spaces row shows public staff and the viewer\'s own rows only',
    steps: [
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'warn' }], p_rule: 'R5', p_reason: 'Fan wars.' }), {}),
      setup(async (c) => { await c.driver.setProfile('hanbyul', { bio: 'ARMY and STAY', xp: 1200, bias: 'Stray Kids' }); await c.driver.setProfile('emi', { xp: 300, site: 'anime' }); await c.driver.setProfile('kai', { bio: 'Hello there' }); await c.driver.addBadge('hanbyul', 'first_steps', 'First steps'); }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('hanbyul'), p_space: c.w.space.stay }), { check: ((r: { author: { handle: string }; level: { xp: number } | null; since: string | null; bias: string | null; badges: unknown[]; bio: string | null }) => {
        expect([r.author.handle, r.level, r.bias, r.badges, r.bio]).toEqual(['hanbyul_skz', { xp: 1200, site_id: 'kpop' }, 'Stray Kids', [{ id: 'first_steps', name: 'First steps' }], null]);
        expect(typeof r.since).toBe('string');
      }) as never }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('emi'), p_space: c.w.space.anime }), { check: ((r: { level: unknown }) => expect(r.level).toEqual({ xp: 300, site_id: 'anime' })) as never }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('hanbyul') }), { check: ((r: { level: unknown }) => expect(r.level).toBeNull()) as never }),
      setup(async (c) => { await c.driver.addBadge('hanbyul', 'second_wind', 'Second wind'); await c.driver.addBadge('hanbyul', 'third_try', 'Third try'); await c.driver.addBadge('hanbyul', 'fourth_one', 'Fourth one'); await c.driver.setProfile('hanbyul', { pinned: 'first_steps' }); }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('hanbyul') }), { check: ((r: { badges: Array<{ id: string }> }) => expect(r.badges.map((b) => b.id)).toEqual(['first_steps', 'fourth_one', 'third_try'])) as never }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('kai') }), { check: ((r: { bio: string | null; since: string | null }) => expect([r.bio, r.since]).toEqual([null, null])) as never }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('team') }), { check: ((r: unknown) => expect(r).toBeNull()) as never }),
      st('anon', 'cm_profile_card', (c) => ({ p_user: c.u('banned') }), { check: ((r: unknown) => expect(r).toBeNull()) as never }),
      st('anon', 'cm_user_spaces', (c) => ({ p_user: c.u('lucie'), p_site: 'kpop' }), { check: ((r: { spaces: Array<{ slug: string; role: string | null }> }) => expect(r.spaces.map((x) => [x.slug, x.role])).toEqual([['stray-kids', 'Mod']])) as never }),
      st('anon', 'cm_user_spaces', (c) => ({ p_user: c.u('hanbyul'), p_site: 'kpop' }), { check: ((r: { spaces: unknown[] }) => expect(r.spaces).toEqual([])) as never }),
      st('mira', 'cm_user_spaces', (c) => ({ p_user: c.u('hanbyul'), p_site: 'kpop' }), { check: ((r: { spaces: unknown[] }) => expect(r.spaces).toEqual([])) as never }),
      st('hanbyul', 'cm_user_spaces', (c) => ({ p_user: c.u('hanbyul'), p_site: 'kpop' }), { check: ((r: { spaces: Array<{ slug: string; role: string | null }> }) => expect(r.spaces.map((x) => [x.slug, x.role])).toEqual([['lounge', null], ['stray-kids', null]])) as never }),
      st('anon', 'cm_user_spaces', (c) => ({ p_user: c.u('teo'), p_site: 'kpop' }), { check: ((r: { spaces: unknown[] }) => expect(r.spaces).toEqual([])) as never }),
      st('teo', 'cm_user_spaces', (c) => ({ p_user: c.u('teo'), p_site: 'kpop' }), { check: ((r: { spaces: Array<{ slug: string; role: string | null }> }) => expect(r.spaces.map((x) => [x.slug, x.role])).toEqual([['lounge', null], ['stray-kids', 'Mod']])) as never }),
    ],
  },
  {
    id: 'spaces.recent-writers-in-ten-minutes', title: 'a space says how many fans wrote in the last 10 minutes',
    steps: [
      st('anon', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'stray-kids' }), { check: ((r: { space: { recent_writers_10m?: number } }) => expect(r.space.recent_writers_10m).toBe(0)) as never }),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), {}),
      st('service', 'cm_send', SEND('mira', 'stay_general'), { advance: 20_000 }),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { advance: 20_000 }),
      st('anon', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'stray-kids' }), { check: ((r: { space: { recent_writers_10m?: number } }) => expect(r.space.recent_writers_10m).toBe(2)) as never }),
      st('anon', 'cm_get_space', () => ({ p_site: 'kpop', p_slug: 'stray-kids' }), { advance: 11 * 60_000, check: ((r: { space: { recent_writers_10m?: number } }) => expect(r.space.recent_writers_10m).toBe(0)) as never }),
    ],
  },
  {
    id: 'export.my-own-words', title: 'the fan downloads their own posts, comments and messages, rate limited by the export bucket',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), {}),
      st('service', 'cm_post_create', (c) => POST('yuna', {})(c), { save: 'p' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'p'), p_body: 'my comment' }), {}),
      st('service', 'cm_my_export', (c) => ({ p_actor: c.u('yuna') }), { check: ((r: { truncated: boolean; posts: unknown[]; comments: Array<{ body: string }>; messages: unknown[] }) => {
        expect([r.truncated, r.posts.length, r.comments.map((x) => x.body), r.messages.length]).toEqual([false, 1, ['my comment'], 6]);
      }) as never }),
      st('service', 'cm_my_export', (c) => ({ p_actor: c.u('team') }), bad('team_account')),
      st('anon', 'cm_my_export', (c) => ({ p_actor: c.u('yuna') }), bad('permission_denied')),
      ...Array.from({ length: 3 }, () => st('service', 'cm_rate_take', (c) => ({ p_actor: c.u('yuna'), p_bucket: 'export', p_window_s: 3600, p_max: 3 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBe(0)) as never })),
      st('service', 'cm_rate_take', (c) => ({ p_actor: c.u('yuna'), p_bucket: 'export', p_window_s: 3600, p_max: 3 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBeGreaterThan(0)) as never }),
    ],
  },
  // ---- COMMUNITY-1 round D8, U3 7 and 8, KPIs (CMD.md)
  {
    id: 'notice.space-less-report-is-closed-by-global-staff', title: 'a public notice with no space is dismissed or escalated by global staff only',
    steps: [
      st('service', 'cm_report', () => ({ p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'https://example.org/a-page', p_reason: 'illegal', p_notifier: { explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: 'a'.repeat(64) }), { save: 'r1' }),
      st('service', 'cm_report', () => ({ p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'https://example.org/another-page', p_reason: 'illegal', p_notifier: { explanation: 'It breaks the law too.', good_faith: true }, p_ip_hash: 'b'.repeat(64) }), { save: 'r2' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_site: 'kpop', p_target_type: 'report', p_target_id: String((c.v.r1 as { report_id: number }).report_id), p_actions: [{ action: 'report_dismiss' }], p_report: (c.v.r1 as { report_id: number }).report_id }), bad('forbidden')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_target_type: 'report', p_target_id: String((c.v.r1 as { report_id: number }).report_id), p_actions: [{ action: 'hide' }], p_report: (c.v.r1 as { report_id: number }).report_id }), bad('action_invalid')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_target_type: 'report', p_target_id: String((c.v.r1 as { report_id: number }).report_id), p_actions: [{ action: 'report_dismiss' }], p_report: (c.v.r1 as { report_id: number }).report_id }), { check: ((r: { notice_id: number | null }) => expect(r.notice_id).toBeNull()) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_target_type: 'report', p_target_id: String((c.v.r2 as { report_id: number }).report_id), p_actions: [{ action: 'escalate' }], p_report: (c.v.r2 as { report_id: number }).report_id }), { check: ((r: { effects: { alerts?: Array<{ kind: string; space_id: number | null }> } }) => expect(r.effects.alerts?.[0]).toMatchObject({ kind: 'escalation', space_id: null })) as never }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { items: Array<{ source: string; target: { type: string } }> }) => expect(r.items.map((i) => [i.source, i.target.type])).toEqual([['escalations', 'url']])) as never }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('mingi'), p_action: 'report_dismiss' }), { check: ((r: { rows: Array<{ target_type: string; space_id?: unknown; report_id: number | null }> }, c: Ctx) => expect(r.rows.map((x) => [x.target_type, x.report_id])).toEqual([['report', (c.v.r1 as { report_id: number }).report_id]])) as never }),
    ],
  },
  {
    id: 'filters.staff-proposals-and-the-decision', title: 'space staff propose a term or a link; global staff approve (the row is written) or reject; every step is in the audit log',
    steps: [
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('hanbyul'), p_kind: 'term', p_term: 'badword', p_lang: 'en', p_category: 'abuse', p_action: 'hold' }), bad('forbidden')),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('lucie'), p_kind: 'term', p_term: 'badword', p_lang: 'xx' as never, p_category: 'abuse', p_action: 'hold' }), bad('body_invalid')),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('lucie'), p_kind: 'link', p_domain: 'Not A Domain' }), bad('body_invalid')),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('lucie'), p_kind: 'term', p_term: '  Badword  ', p_lang: 'en', p_category: 'abuse', p_action: 'hold', p_note: 'seen twice' }), { save: 'pt', check: ((r: { proposal: { term: string; by: string; status: string; note: string } }) => expect([r.proposal.term, r.proposal.by, r.proposal.status, r.proposal.note]).toEqual(['badword', 'lucie_stay', 'pending', 'seen twice'])) as never }),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('dawoon'), p_kind: 'term', p_term: 'BADWORD', p_lang: 'en', p_category: 'abuse', p_action: 'block' }), bad('duplicate')),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('dawoon'), p_kind: 'term', p_term: 'badword', p_lang: 'fr', p_category: 'abuse', p_action: 'block' }), {}),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('lucie'), p_kind: 'link', p_domain: 'example.test', p_site: 'kpop' }), { save: 'pl' }),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('dawoon'), p_kind: 'link', p_domain: 'example.test', p_site: 'kpop' }), bad('duplicate')),
      st('service', 'cm_filter_propose', (c) => ({ p_actor: c.u('dawoon'), p_kind: 'link', p_domain: 'example.test' }), {}),
      st('service', 'cm_filter_proposals', (c) => ({ p_actor: c.u('lucie') }), bad('forbidden')),
      st('service', 'cm_filter_proposals', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { proposals: Array<{ kind: string }> }) => expect(r.proposals.map((p) => p.kind)).toEqual(['term', 'term', 'link', 'link'])) as never }),
      st('service', 'cm_filter_decide', (c) => ({ p_actor: c.u('lucie'), p_id: (c.v.pt as { proposal: { id: number } }).proposal.id, p_approve: true }), bad('forbidden')),
      st('service', 'cm_filter_decide', (c) => ({ p_actor: c.u('mingi'), p_id: 99999, p_approve: true }), bad('not_found')),
      st('service', 'cm_filter_decide', (c) => ({ p_actor: c.u('mingi'), p_id: (c.v.pt as { proposal: { id: number } }).proposal.id, p_approve: true }), { check: ((r: { proposal: { status: string } }) => expect(r.proposal.status).toBe('approved')) as never }),
      st('service', 'cm_filter_decide', (c) => ({ p_actor: c.u('mingi'), p_id: (c.v.pt as { proposal: { id: number } }).proposal.id, p_approve: false }), bad('action_invalid')),
      st('service', 'cm_filter_decide', (c) => ({ p_actor: c.u('mingi'), p_id: (c.v.pl as { proposal: { id: number } }).proposal.id, p_approve: false }), { check: ((r: { proposal: { status: string } }) => expect(r.proposal.status).toBe('rejected')) as never }),
      st('service', 'cm_filter_list', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { terms: Array<{ term: string; action: string }>; links: Array<{ domain: string }> }) => { expect(r.terms.filter((t) => t.term === 'badword').map((t) => t.action)).toEqual(['hold']); expect(r.links.some((l) => l.domain === 'example.test')).toBe(false); }) as never }),
      st('service', 'cm_filter_proposals', (c) => ({ p_actor: c.u('mingi'), p_status: 'approved' }), { check: ((r: { proposals: unknown[] }) => expect(r.proposals.length).toBe(1)) as never }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('mingi'), p_action: 'filter_update' }), { check: ((r: { rows: unknown[] }) => expect(r.rows.length).toBe(4)) as never }),
      st('service', 'cm_audit', (c) => ({ p_actor: c.u('mingi'), p_action: 'link_update' }), { check: ((r: { rows: unknown[] }) => expect(r.rows.length).toBe(3)) as never }),
    ],
  },
  {
    id: 'spaces.rest-proposal-dismissal', title: 'the owner hides the rest proposal of a space for 28 days; the admin list says until when',
    steps: [
      st('service', 'cm_rest_dismiss', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay }), bad('forbidden')),
      st('service', 'cm_rest_dismiss', (c) => ({ p_actor: c.u('mingi'), p_space: 99999 }), bad('space_not_found')),
      st('service', 'cm_admin_spaces', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { spaces: Array<{ rest_dismissed_until?: string | null }> }) => expect(r.spaces.every((s) => s.rest_dismissed_until === null)).toBe(true)) as never }),
      st('service', 'cm_rest_dismiss', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay }), { check: ((r: { until: string }) => expect(typeof r.until).toBe('string')) as never }),
      st('service', 'cm_admin_spaces', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { spaces: Array<{ id: number; rest_dismissed_until?: string | null }> }, c: Ctx) => expect(r.spaces.filter((s) => s.rest_dismissed_until).map((s) => s.id)).toEqual([c.w.space.stay])) as never }),
      st('service', 'cm_rest_dismiss', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_on: false }), { check: ((r: { until: string | null }) => expect(r.until).toBeNull()) as never }),
      st('service', 'cm_rest_dismiss', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay }), {}),
      st('service', 'cm_admin_spaces', (c) => ({ p_actor: c.u('mingi') }), { advance: 29 * DAY, check: ((r: { spaces: Array<{ rest_dismissed_until?: string | null }> }) => expect(r.spaces.every((s) => s.rest_dismissed_until === null)).toBe(true)) as never }),
    ],
  },
  {
    id: 'cron.daily-kpis-of-plan-13-3', title: 'cm_daily derives the first reply, the D7 return, the WAP who played and the report handling KPIs into the whole-site row',
    steps: [
      st('service', 'cm_send', SEND('teo', 'stay_general'), {}),
      st('service', 'cm_send', SEND('lucie', 'stay_general'), {}),
      st('service', 'cm_send', SEND('teo', 'stay_general'), { advance: 3 * DAY }),
      setup(async (c) => { await c.driver.advance(4 * DAY); await c.driver.addUserPlay('yuna', 'stray-kids', 2); await c.driver.addUserPlay('teo', 'bts', 3); await c.driver.addUserPlay('mira', 'anime-mix', 1); }),
      st('service', 'cm_post_create', (c) => POST('yuna', {})(c), { save: 'p1' }),
      st('service', 'cm_post_create', (c) => POST('sol', {})(c), { save: 'p2' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('mira'), p_post: postId(c, 'p1'), p_body: 'a reply' }), { advance: 120_000 }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('sol'), p_post: postId(c, 'p2'), p_body: 'my own comment' }), {}),
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'minor_risk' }), { save: 'r' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'report_dismiss' }], p_report: (c.v.r as { report_id: number }).report_id }), {}),
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now()).toISOString().slice(0, 10) }), {}),
      st('service', 'cm_stats', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_from: new Date(c.driver.now()).toISOString().slice(0, 10), p_to: new Date(c.driver.now()).toISOString().slice(0, 10) }), { check: ((r: { rows: Array<{ space_id: number | null; kpi?: { first_reply_s: number | null } & Record<string, unknown> | null }> }) => {
        const k = r.rows.find((x) => x.space_id === null)?.kpi;
        expect(typeof k?.first_reply_s).toBe('number');
        expect({ ...k, first_reply_s: 0 }).toEqual({ first_reply_s: 0, first_reply_n: 1, d7_joiners: 2, d7_again: 1, wap_7d: 4, wap_players_7d: 2, reports_closed: 1, p0_closed: 1, p0_fast: 1 });
        expect(r.rows.filter((x) => x.space_id !== null).every((x) => x.kpi === null || x.kpi === undefined)).toBe(true);
      }) as never }),
    ],
  },
  {
    id: 'members.founding-badge-within-30-days', title: 'joining a space within 30 days of its opening earns the site\'s Founding member badge, once; day 31 does not; no badge before it is defined',
    steps: [
      setup(async (c) => c.driver.setSpaceOpened('anime', 29)),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('noor'), p_space: c.w.space.anime }), {}),
      setup(async (c) => expect(await c.driver.badgesOf('noor')).toEqual([])),
      st('service', 'cm_leave', (c) => ({ p_actor: c.u('noor'), p_space: c.w.space.anime }), {}),
      setup(async (c) => c.driver.defineBadge('anime_founding_member')),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('noor'), p_space: c.w.space.anime }), {}),
      setup(async (c) => expect(await c.driver.badgesOf('noor')).toEqual(['anime_founding_member'])),
      st('service', 'cm_leave', (c) => ({ p_actor: c.u('noor'), p_space: c.w.space.anime }), {}),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('noor'), p_space: c.w.space.anime }), {}),
      setup(async (c) => expect(await c.driver.badgesOf('noor')).toEqual(['anime_founding_member'])),
      setup(async (c) => c.driver.setSpaceOpened('anime', 31)),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.anime }), {}),
      setup(async (c) => expect(await c.driver.badgesOf('pablo')).toEqual([])),
      setup(async (c) => expect(await c.driver.badgesOf('mira')).toEqual([])),
    ],
  },
  {
    id: 'spaces.fandom-label-in-the-admin-list-and-the-notice', title: 'cm_spaces.fandom_name is the label fans read: the admin list and the notice carry it',
    steps: [
      st('service', 'cm_space_create', (c) => ({ p_actor: c.u('mingi'), p_site: 'kpop', p_kind: 'fandom', p_group_id: c.w.group.bts, p_slug: 'bts', p_name: 'BTS', p_fandom_name: 'ARMY space' }), { save: 'sp' }),
      st('service', 'cm_admin_spaces', (c) => ({ p_actor: c.u('mingi') }), { check: ((r: { spaces: Array<{ slug: string; fandom_name?: string | null }> }) => expect(r.spaces.map((s) => [s.slug, s.fandom_name])).toEqual([['lounge', null], ['stray-kids', null], ['lounge', null], ['lounge', null], ['bts', 'ARMY space']])) as never }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('mingi'), p_target_type: 'member', p_target_id: c.u('yuna'), p_space: (c.v.sp as { space: { id: number } }).space.id, p_actions: [{ action: 'warn' }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'a' }),
      st('yuna', 'cm_my_notice', (c) => ({ p_id: bundle(c, 'a') }), { check: ((r: CmNotice) => expect(r.space).toMatchObject({ slug: 'bts', name: 'BTS', fandom_name: 'ARMY space' })) as never }),
    ],
  },
  // ---- COMMUNITY-1 security review (docs/o1/reviews/COMMUNITY-1/security-9833919.md)
  {
    id: 'edits.take-the-filter-verdict', title: 'a post or comment edit refuses a filter hold (edit_held) and files a report for a flag',
    steps: [
      st('service', 'cm_post_create', (c) => POST('yuna', {})(c), { save: 'p' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('mira'), p_post: postId(c, 'p'), p_body: 'a fine comment' }), { save: 'cm' }),
      st('service', 'cm_post_edit', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'p'), p_title: 'A fine title edited', p_body: doc('edited'), p_body_text: 'edited', p_hold: 'sasaeng' }), bad('edit_held')),
      st('service', 'cm_comment_edit', (c) => ({ p_actor: c.u('mira'), p_comment: commentId(c, 'cm'), p_body: 'edited text', p_hold: 'private_life' }), bad('edit_held')),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('lucie') }), { check: ((r: { items: unknown[] }) => expect(r.items.length).toBe(0)) as never }),
      st('service', 'cm_post_edit', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'p'), p_title: 'A fine title edited', p_body: doc('edited again'), p_body_text: 'edited again', p_flag: 'lyrics' }), { check: ((r: { held: boolean }) => expect(r.held).toBe(false)) as never }),
      st('service', 'cm_comment_edit', (c) => ({ p_actor: c.u('mira'), p_comment: commentId(c, 'cm'), p_body: 'edited text again', p_flag: 'spam' }), {}),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('lucie') }), { check: ((r: { items: Array<{ source: string; target: { type: string } }> }) => expect(r.items.map((i) => [i.source, i.target.type]).sort()).toEqual([['flags', 'comment'], ['flags', 'post']])) as never }),
      // the edit rate: 3 comment edits in 10 seconds (the flag was the first), the 4th waits
      st('service', 'cm_comment_edit', (c) => ({ p_actor: c.u('mira'), p_comment: commentId(c, 'cm'), p_body: 'edit three' }), {}),
      st('service', 'cm_comment_edit', (c) => ({ p_actor: c.u('mira'), p_comment: commentId(c, 'cm'), p_body: 'edit four' }), {}),
      st('service', 'cm_comment_edit', (c) => ({ p_actor: c.u('mira'), p_comment: commentId(c, 'cm'), p_body: 'edit five' }), bad('rate_limited')),
    ],
  },
  {
    id: 'notices.never-carry-the-moderator', title: 'the notifications of a decision, an appeal and a GIF block store no actor',
    steps: [
      upsertGif('a1'),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_body: 'one', p_gif: { p: 'fixture', id: 'a1' } }), { save: 'msg' }),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'warn' }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'It was a joke.' }), { save: 'ap' }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('mingi'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'upheld', p_note: 'It stands.' }), {}),
      st('service', 'cm_gif_block', (c) => ({ p_actor: c.u('lucie'), p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'Not fine.' }), {}),
      setup(async (c) => { expect((await c.driver.bell('yuna')).length).toBeGreaterThanOrEqual(2); for (const u of ['yuna', 'mira']) expect((await c.driver.bellActors(u)).filter((a) => a !== null), u).toEqual([]); }),
    ],
  },
  {
    id: 'reports.reader-and-members-only', title: 'a reporter must be onboarded, 15 or more and able to read the target; only members of the space count toward an auto-hide',
    steps: [
      st('service', 'cm_send', SEND('lucie', 'lounge_mods'), { save: 'staffmsg' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('mira'), p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'staffmsg')), p_reason: 'insult' }), bad('not_found')),
      st('service', 'cm_post_create', (c) => POST('sol', {})(c), { save: 'p' }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('jae'), p_site: 'kpop', p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_reason: 'insult' }), bad('not_onboarded')),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('emi'), p_site: 'kpop', p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_reason: 'sasaeng' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(false)) as never }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('rin'), p_site: 'kpop', p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_reason: 'sasaeng' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(false)) as never }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('mira'), p_site: 'kpop', p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_reason: 'sasaeng' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(false)) as never }),
      st('service', 'cm_report', (c) => ({ p_actor: c.u('noor'), p_site: 'kpop', p_target_type: 'post', p_target_id: String(postId(c, 'p')), p_reason: 'sasaeng' }), { check: ((r: { hidden: boolean }) => expect(r.hidden).toBe(true)) as never }),
    ],
  },
  {
    id: 'reports.notifier-is-read-by-id-only', title: 'the notifier email of a public notice is read by report id, by staff; the queue never carries it',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_report', (c) => ({ p_actor: null, p_site: 'kpop', p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_reason: 'illegal', p_notifier: { name: 'A reader', email: 'reader@example.test', explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: 'd'.repeat(64) }), { save: 'r' }),
      st('service', 'cm_queue', (c) => ({ p_actor: c.u('lucie') }), { check: ((r: { items: Array<Record<string, unknown>> }) => { expect(r.items.length).toBe(1); expect('notifier_email' in r.items[0]!).toBe(false); }) as never }),
      st('service', 'cm_report_notifier', (c) => ({ p_actor: c.u('hanbyul'), p_report: (c.v.r as { report_id: number }).report_id }), bad('forbidden')),
      st('service', 'cm_report_notifier', (c) => ({ p_actor: c.u('lucie'), p_report: 99999 }), bad('not_found')),
      st('service', 'cm_report_notifier', (c) => ({ p_actor: c.u('lucie'), p_report: (c.v.r as { report_id: number }).report_id }), { check: ((r: { email: string | null; reference: string }, c: Ctx) => expect(r).toEqual({ email: 'reader@example.test', reference: (c.v.r as { reference: string }).reference })) as never }),
      st('anon', 'cm_report_notifier', (c) => ({ p_actor: c.u('lucie'), p_report: (c.v.r as { report_id: number }).report_id }), bad('permission_denied')),
    ],
  },
  {
    id: 'notice.form-limiter-by-key', title: 'the public notice form is limited by a key the route made, with no user: counts only, the key is never returned',
    steps: [
      ...Array.from({ length: 3 }, () => st('service', 'cm_notice_take', () => ({ p_key: 'a'.repeat(32), p_window_s: 3600, p_max: 3 }), { check: ((r: Record<string, unknown>) => expect(r).toEqual({ retry_after: 0 })) as never })),
      st('service', 'cm_notice_take', () => ({ p_key: 'a'.repeat(32), p_window_s: 3600, p_max: 3 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBeGreaterThan(0)) as never }),
      st('service', 'cm_notice_take', () => ({ p_key: 'b'.repeat(32), p_window_s: 3600, p_max: 3 }), { check: ((r: { retry_after: number }) => expect(r.retry_after).toBe(0)) as never }),
      st('service', 'cm_notice_take', () => ({ p_key: 'short', p_window_s: 3600, p_max: 3 }), bad('body_invalid')),
      st('anon', 'cm_notice_take', () => ({ p_key: 'c'.repeat(32), p_window_s: 3600, p_max: 3 }), bad('permission_denied')),
    ],
  },
  {
    id: 'edits.histories-go-with-the-words', title: 'deleting a message or a post deletes its edit history; the daily job purges old post edits',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('yuna'), p_message: msgId(c, 'm'), p_body: 'edited words' }), {}),
      st('service', 'cm_post_create', (c) => POST('yuna', {})(c), { save: 'p' }),
      st('service', 'cm_post_edit', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'p'), p_title: 'A fine title edited', p_body: doc('edited'), p_body_text: 'edited' }), {}),
      setup(async (c) => expect(await c.driver.editCounts()).toEqual({ messages: 1, posts: 1 })),
      st('service', 'cm_delete_message', (c) => ({ p_actor: c.u('yuna'), p_message: msgId(c, 'm') }), {}),
      setup(async (c) => expect(await c.driver.editCounts()).toEqual({ messages: 0, posts: 1 })),
      st('service', 'cm_daily', (c) => ({ p_day: new Date(c.driver.now()).toISOString().slice(0, 10) }), { advance: 31 * DAY }),
      setup(async (c) => expect(await c.driver.editCounts()).toEqual({ messages: 0, posts: 0 })),
      st('service', 'cm_post_edit', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'p'), p_title: 'A fine title again', p_body: doc('again'), p_body_text: 'again' }), {}),
      setup(async (c) => expect(await c.driver.editCounts()).toEqual({ messages: 0, posts: 1 })),
      st('service', 'cm_post_delete', (c) => ({ p_actor: c.u('yuna'), p_post: postId(c, 'p') }), {}),
      setup(async (c) => expect(await c.driver.editCounts()).toEqual({ messages: 0, posts: 0 })),
    ],
  },
  {
    id: 'rooms.staff-room-and-platform-ban', title: 'a member cannot react in a staff room; a platform-banned account reads and subscribes to nothing',
    steps: [
      st('service', 'cm_send', SEND('lucie', 'lounge_mods'), { save: 'sm' }),
      st('service', 'cm_react', (c) => ({ p_actor: c.u('hanbyul'), p_message: msgId(c, 'sm'), p_reaction: 'love', p_on: true }), bad('not_member')),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.stay_general}` }), { check: ((r: boolean) => expect(r).toBe(true)) as never }),
      setup(async (c) => c.driver.setPlatformBan('hanbyul')),
      st('hanbyul', 'cm_topic_ok', (c) => ({ p_topic: `cm:c:${c.w.channel.stay_general}` }), { check: ((r: boolean) => expect(r).toBe(false)) as never }),
      st('hanbyul', 'cm_history', (c) => ({ p_channel: c.w.channel.stay_general }), bad('not_member')),
    ],
  },
  {
    id: 'members.join-and-leave-are-rate-limited', title: 'an account that joins and leaves again and again waits',
    steps: [
      ...Array.from({ length: 5 }, () => [
        st('service', 'cm_join', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.anime }), {}),
        st('service', 'cm_leave', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.anime }), {}),
      ]).flat(),
      st('service', 'cm_join', (c) => ({ p_actor: c.u('pablo'), p_space: c.w.space.anime }), bad('rate_limited')),
    ],
  },
  {
    id: 'gifs.media-hosts-are-the-provider-s-own', title: 'a media row must use a host of its provider, https and no port',
    steps: [
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('h1', { provider: 'klipy' })] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('h2', { thumb_url: 'https://media.fixture.test:8443/h2/t.webp' })] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('h3', { still_url: 'https://static.klipy.com/h3/s.webp' })] }), bad('gif_invalid')),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('h4', { provider: 'klipy', thumb_url: 'https://static.klipy.com/h4/t.webp', thumb_loop_url: 'https://media.klipy.com/h4/t.mp4', still_url: 'https://static.klipy.com/h4/s.webp', loop_url: 'https://media.klipy.com/h4/l.mp4', webm_url: 'https://cdn.klipy.com/h4/l.webm' })] }), { check: ((r: { upserted: number }) => expect(r.upserted).toBe(1)) as never }),
      st('service', 'cm_gif_media_upsert', () => ({ p_rows: [gifRow('h5')] }), { check: ((r: { upserted: number }) => expect(r.upserted).toBe(1)) as never }),
    ],
  },
  {
    id: 'bell.titles-are-the-words-not-the-type', title: 'every community notification carries the words of plan 8.9 as its title, and a grouped reply names its actors; the type code stays in the type',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_send', (c) => ({ ...SEND('mira', 'stay_general')(c), p_reply_to: msgId(c, 'm') }), {}),
      setup(async (c) => expect(await c.driver.bellTitles('yuna')).toEqual(['@mira_reads replied to your message'])),
      st('service', 'cm_send', (c) => ({ ...SEND('sol', 'stay_general')(c), p_reply_to: msgId(c, 'm') }), {}),
      st('service', 'cm_send', (c) => ({ ...SEND('noor', 'stay_general')(c), p_reply_to: msgId(c, 'm') }), {}),
      setup(async (c) => { expect(await c.driver.bellTitles('yuna')).toEqual(['@mira_reads and 2 others replied to your message']); expect(await c.driver.bell('yuna')).toEqual(['cm_reply']); }),
      st('service', 'cm_post_create', (c) => POST('hanbyul', {})(c), { save: 'p' }),
      st('service', 'cm_comment', (c) => ({ p_actor: c.u('mira'), p_post: postId(c, 'p'), p_body: 'a comment' }), {}),
      setup(async (c) => expect(await c.driver.bellTitles('hanbyul')).toEqual(['@mira_reads commented on your post'])),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'member', p_target_id: c.u('yuna'), p_actions: [{ action: 'warn' }], p_rule: 'R5', p_reason: 'Fan wars.' }), { save: 'act' }),
      st('service', 'cm_appeal', (c) => ({ p_actor: c.u('yuna'), p_bundle: bundle(c, 'act'), p_body: 'It was a joke.' }), { save: 'ap' }),
      st('service', 'cm_appeal_decide', (c) => ({ p_actor: c.u('mingi'), p_appeal: (c.v.ap as { appeal_id: number }).appeal_id, p_outcome: 'upheld', p_note: 'It stands.' }), {}),
      setup(async (c) => expect((await c.driver.bellTitles('yuna')).slice(1)).toEqual(['A moderator removed your message. See why.', 'Your appeal was decided.'])),
      setup(async (c) => expect(await c.driver.bellTitles('teo')).toContain('You are now a moderator of Stray Kids.')),
    ],
  },
];

export const CASE_IDS: readonly string[] = CASES.map((c) => c.id);

// The appointment cases (AM08). Kept apart from CASES: the SQL runner of CASES applies the C files only, and the rule of the private file AM08 is not in that chain. They run on the
// fake store (appoint-cases.test.ts) and on the SQL with AM08 applied (sql/am08.test.ts).
export const APPOINT_CASES: ContractCase[] = [
  {
    id: 'spaces.appointment-needs-an-approved-application', title: 'the owner appoints by name; a space admin appoints only from an approved application, and every refusal about the person reads the same',
    steps: [
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('mira'), p_role: 'moderator' }), bad('not_eligible')),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('kai'), p_role: 'moderator' }), bad('not_eligible')),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('team'), p_role: 'moderator' }), bad('not_eligible')),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target: c.u('mira'), p_role: 'moderator' }), bad('forbidden')),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_target: c.u('kai'), p_role: 'moderator' }), bad('not_eligible', () => ({ reason: 'age' }))),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('mira'), p_space_target: 'bts', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), { save: 'a' }),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('mingi'), p_application: (c.v.a as { application_id: number }).application_id, p_status: 'accepted' }), {}),
      // approved for another space: still refused here
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('mira'), p_role: 'moderator' }), bad('not_eligible')),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('mingi'), p_application: (c.v.a as { application_id: number }).application_id, p_status: 'declined' }), {}),
      st('service', 'cm_apply', (c) => ({ p_actor: c.u('noor'), p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true }), { save: 'b' }),
      st('service', 'cm_application_decide', (c) => ({ p_actor: c.u('mingi'), p_application: (c.v.b as { application_id: number }).application_id, p_status: 'accepted' }), {}),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('dawoon'), p_space: c.w.space.stay, p_target: c.u('noor'), p_role: 'moderator' }), { check: ((r: { member: { role: string } }) => expect(r.member.role).toBe('moderator')) as never }),
      st('service', 'cm_grant_role', (c) => ({ p_actor: c.u('mingi'), p_space: c.w.space.stay, p_target: c.u('mira'), p_role: 'moderator' }), { check: ((r: { member: { role: string } }) => expect(r.member.role).toBe('moderator')) as never }),
    ],
  },
];

// ---------------------------------------------------------------------------------------------
// COMMUNITY-V2 CM-3c: the sticker cases (CM-ST01 and CM-ST02). Kept apart from CASES on purpose: the SQL runners (sql/contract-cases.test.ts) apply the C files only,
// and the two sticker files are not in that chain yet. They run on the fake store now (stickers-cases.test.ts) and on the SQL once the chain has them.

const STICKER = (who: string, id: string, extra: Record<string, unknown> = {}) => (c: Ctx): Record<string, unknown> => ({
  p_actor: c.u(who), p_channel: c.w.channel.stay_general, p_kind: 'sticker', p_embed: { kind: 'sticker', id }, p_nonce: nonce(), ...extra,
});
const stickerList = (r: unknown): Array<{ id: string; free: boolean; unlocked: boolean; is_new: boolean; threshold: number | null }> => (r as { stickers: never[] }).stickers;

export const STICKER_CASES: ContractCase[] = [
  {
    id: 'stickers.a-free-sticker-is-a-message-that-cannot-be-edited', title: 'a free sticker is stored as a sticker message with no text; it cannot be edited, it can be deleted',
    steps: [
      st('service', 'cm_send', STICKER('hanbyul', 'hi'), { save: 'm', check: ((r: { created: boolean; message: { kind: string; body: string | null; embed: unknown } }) => { expect(r.created).toBe(true); expect(r.message.kind).toBe('sticker'); expect(r.message.body ?? '').toBe(''); expect(r.message.embed).toEqual({ kind: 'sticker', id: 'hi' }); }) as never }),
      st('service', 'cm_edit_message', (c) => ({ p_actor: c.u('hanbyul'), p_message: msgId(c, 'm'), p_body: 'hello' }), bad('forbidden', () => ({ reason: 'sticker' }))),
      st('service', 'cm_delete_message', (c) => ({ p_actor: c.u('hanbyul'), p_message: msgId(c, 'm') }), {}),
    ],
  },
  {
    id: 'stickers.shape-and-closed-list', title: 'a sticker carries its id and nothing else: no text, no extra key, no id outside the list',
    steps: [
      st('service', 'cm_send', (c) => ({ ...STICKER('hanbyul', 'hi')(c), p_embed: null }), bad('body_invalid')),
      st('service', 'cm_send', (c) => ({ ...STICKER('hanbyul', 'hi')(c), p_embed: { kind: 'sticker', id: 'hi', extra: 1 } }), bad('body_invalid')),
      st('service', 'cm_send', (c) => ({ ...STICKER('hanbyul', 'hi')(c), p_body: 'hello' }), bad('body_invalid')),
      st('service', 'cm_send', STICKER('hanbyul', 'not-a-sticker'), bad('forbidden', () => ({ reason: 'sticker_locked' }))),
    ],
  },
  {
    id: 'stickers.locked-until-earned', title: 'a sticker to earn is refused until the sync writes it; the list says new until it is seen; the sync never writes twice',
    steps: [
      setup(async (c) => c.driver.setPlays('mira', 0)),
      st('service', 'cm_send', STICKER('mira', 'fighting'), bad('forbidden', () => ({ reason: 'sticker_locked' }))),
      st('mira', 'cm_sticker_list', () => ({}), { check: ((r: unknown) => {
        const l = stickerList(r);
        expect(l.length).toBe(16);
        expect(l.filter((s) => s.free).every((s) => s.unlocked)).toBe(true);
        expect(l.filter((s) => !s.free).some((s) => s.unlocked)).toBe(false);
      }) as never }),
      st('service', 'cm_sticker_sync', (c) => ({ p_actor: c.u('mira') }), { check: ((r: { unlocked: string[]; progress: Record<string, { have: number; need: number }> }) => { expect(r.unlocked).toEqual([]); expect(r.progress.fighting).toEqual({ have: 0, need: 5 }); }) as never }),
      setup(async (c) => c.driver.setPlays('mira', 5)),
      st('service', 'cm_sticker_sync', (c) => ({ p_actor: c.u('mira') }), { check: ((r: { unlocked: string[]; progress: Record<string, unknown> }) => { expect(r.unlocked).toContain('fighting'); expect(Object.keys(r.progress)).not.toContain('fighting'); }) as never }),
      st('mira', 'cm_sticker_list', () => ({}), { check: ((r: unknown) => { const s = stickerList(r).find((x) => x.id === 'fighting')!; expect([s.unlocked, s.is_new]).toEqual([true, true]); }) as never }),
      st('service', 'cm_send', STICKER('mira', 'fighting'), { check: ((r: { message: { kind: string } }) => expect(r.message.kind).toBe('sticker')) as never }),
      st('service', 'cm_sticker_seen', (c) => ({ p_actor: c.u('mira'), p_sticker: 'fighting' }), { check: ((r: unknown) => expect(r).toEqual({ ok: true })) as never }),
      st('mira', 'cm_sticker_list', () => ({}), { check: ((r: unknown) => expect(stickerList(r).find((x) => x.id === 'fighting')!.is_new).toBe(false)) as never }),
      st('service', 'cm_sticker_sync', (c) => ({ p_actor: c.u('mira') }), { check: ((r: { unlocked: string[] }) => expect(r.unlocked).not.toContain('fighting')) as never }),
    ],
  },
  {
    id: 'stickers.repeat-and-rate', title: 'the third same sticker in a row is a duplicate; a trusted member has 3 stickers in 30 seconds',
    steps: [
      st('service', 'cm_send', STICKER('hanbyul', 'hi'), {}),
      st('service', 'cm_send', STICKER('hanbyul', 'hi'), {}),
      st('service', 'cm_send', STICKER('hanbyul', 'hi'), bad('duplicate')),
      st('service', 'cm_send', STICKER('hanbyul', 'gg'), {}),
      st('service', 'cm_send', STICKER('hanbyul', 'love'), bad('rate_limited')),
      st('service', 'cm_send', STICKER('hanbyul', 'love'), { advance: 31_000 }),
    ],
  },
  {
    id: 'stickers.blocks-and-sanctions-apply', title: 'a sticker reply to someone who blocked you is refused, and a muted member cannot send one',
    steps: [
      st('service', 'cm_send', SEND('yuna', 'stay_general'), { save: 'm' }),
      st('service', 'cm_block', (c) => ({ p_actor: c.u('yuna'), p_other: c.u('hanbyul'), p_kind: 'block', p_on: true }), {}),
      st('service', 'cm_send', (c) => ({ ...STICKER('hanbyul', 'hi')(c), p_reply_to: msgId(c, 'm') }), bad('blocked')),
      st('service', 'cm_mod_act', (c) => ({ p_actor: c.u('lucie'), p_space: c.w.space.stay, p_target_type: 'message', p_target_id: String(msgId(c, 'm')), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' }), {}),
      st('service', 'cm_send', STICKER('yuna', 'hi'), bad('muted')),
    ],
  },
  {
    id: 'stickers.who-may-call', title: 'the list is open to a guest (free ones open), the sync and the seen call are for the service role, a Team account is refused',
    steps: [
      st('anon', 'cm_sticker_list', () => ({}), { check: ((r: unknown) => { const l = stickerList(r); expect(l.filter((s) => s.unlocked).map((s) => s.free)).toEqual(Array(8).fill(true)); }) as never }),
      st('hanbyul', 'cm_sticker_sync', (c) => ({ p_actor: c.u('hanbyul') }), bad('permission_denied')),
      st('hanbyul', 'cm_sticker_seen', (c) => ({ p_actor: c.u('hanbyul'), p_sticker: 'hi' }), bad('permission_denied')),
      st('service', 'cm_sticker_sync', (c) => ({ p_actor: c.u('team') }), bad('team_account')),
      st('service', 'cm_sticker_seen', (c) => ({ p_actor: c.u('team'), p_sticker: 'hi' }), bad('team_account')),
    ],
  },
];
