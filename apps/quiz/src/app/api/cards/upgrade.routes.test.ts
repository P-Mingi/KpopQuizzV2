// KpopCards CARDS-UPGRADE-1 (lane A): the new routes of the contract's section 5 and the changed ones (open, state, collection, player, wish) against a recording stand-in
// for Supabase (nothing leaves the process). Every route answers 404 not_found with its flag off, before the session, the origin and any read; with it on, the guards keep
// their order, the answers are the contract's shapes, and a database refusal maps to its code. The invariant 11 spy test: with every flag off the server calls no function of
// 131 to 138 and calls cards_open with 127's named arguments only.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  team: false,
  serviceMade: 0,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  fromCalls: [] as string[],
  rpcResult: {} as Record<string, { data?: unknown; error?: { message: string } | null }>,
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  maybe: {} as Record<string, unknown>,
}));

vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'hub' }));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: async () => h.team }));

function builder(table: string): unknown {
  h.fromCalls.push(table);
  const filters: Array<[string, unknown]> = [];
  const rowsOf = (): Array<Record<string, unknown>> => (h.tables[table] ?? []).filter((r) => filters.every(([k, v]) => !(k in r) || r[k] === v));
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'in', 'order', 'gt', 'limit']) b[m] = () => b;
  b.eq = (k: string, v: unknown) => { filters.push([k, v]); return b; };
  b.maybeSingle = async () => ({ data: h.maybe[table] ?? null, error: null });
  b.then = (res: (v: unknown) => unknown) => res({ data: rowsOf(), error: null, count: rowsOf().length });
  b.range = async (from: number, to: number) => ({ data: (h.tables[table] ?? []).slice(from, to + 1), error: null });
  return b;
}
const db = {
  from: (t: string) => builder(t),
  rpc: async (fn: string, args: Record<string, unknown>) => {
    h.rpcCalls.push({ fn, args });
    const r = h.rpcResult[fn];
    return { data: r?.data ?? null, error: r?.error ?? null };
  },
};
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) } }),
  createServiceRoleClient: () => { h.serviceMade += 1; return db; },
}));

import { GET as convertGet, POST as convertPost } from './convert/route';
import { GET as collection } from './collection/route';
import { GET as groupGet, POST as groupPost } from './group/route';
import { POST as groupClaim } from './group/claim/route';
import { GET as inviteGet, POST as invitePost } from './invite/route';
import { POST as inviteAccept } from './invite/accept/route';
import { POST as open } from './open/route';
import { POST as panoStar } from './pano-star/route';
import { GET as player } from './player/[nickname]/route';
import { GET as state } from './state/route';
import { POST as toploaders } from './toploaders/route';
import { POST as waitAnswer } from './wait/answer/route';
import { POST as waitStart } from './wait/start/route';
import { GET as welcomeGet } from './welcome/route';
import { POST as welcomeClaim } from './welcome/claim/route';
import { POST as wish } from './wish/route';
import { GET as wishlist } from './wishlist/route';
import { POST as zone } from './zone/route';
import { resetCatalogCache } from '@/lib/cards/catalog';
import { resetRateLimits } from '@/lib/kpopcards/rate-limit';
import { resetWorldCache } from '@/lib/kpopcards/server';
import { ERROR_STATUS } from '@/lib/kpopcards/contract';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

const ORIGIN = 'http://localhost:3021';
const K = '11111111-2222-3333-4444-555555555555';
const ROUND = '99999999-2222-3333-4444-555555555555';
const req = (path: string, body?: unknown, headers: Record<string, string> = {}): NextRequest =>
  new NextRequest(`${ORIGIN}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { host: 'localhost:3021', origin: ORIGIN, 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const keyed = (path: string, body: unknown): NextRequest => req(path, body, { 'idempotency-key': K });

const CARD_ROWS = [
  { card_no: 1, num: 'BV1-0001', entity_id: 'idol:A', rarity: 'C', edition: 'std', photo_id: 1, part: 0 },
  { card_no: 2, num: 'BV1-0002', entity_id: 'idol:A', rarity: 'R', edition: 'holo', photo_id: null, part: 0 },
  { card_no: 3, num: 'BV1-0003', entity_id: 'group:G', rarity: 'C', edition: 'std', photo_id: null, part: 0 },
  { card_no: 4, num: 'BV1-0004', entity_id: 'idol:A', rarity: 'UR', edition: 'gold', photo_id: null, part: 0 },
  { card_no: 5, num: 'BV1-0005', entity_id: 'idol:A', rarity: 'U', edition: 'stage', photo_id: null, part: 0 },
  { card_no: 6, num: 'BV1-0006', entity_id: 'idol:A', rarity: 'L', edition: 'full', photo_id: null, part: 0 },
];
const ENTITY_ROWS = [
  { id: 'group:G', kind: 'group', name: 'Group', group_id: null, debut_year: 2015, sort_key: 'g', lock_reasons: {} },
  { id: 'idol:A', kind: 'idol', name: 'Idol A', group_id: 'group:G', debut_year: 2015, sort_key: 'g1', lock_reasons: {} },
];
const PLAYER = {
  wallet: { stock: 3, anchor: '2026-11-12T10:30:00+00:00', paris_day: '2026-11-12', ads_today: 2, timer_today: 4, shards: 12, packs_opened: 7, seen_at: '2026-11-12T10:30:00+00:00', created_at: '2026-11-01T10:00:00+00:00' },
  owned: [{ n: 4, copies: 2, fav: true, locked: false, seen: true, first: '2026-11-12T09:00:00+00:00', last: '2026-11-12T09:00:00+00:00', fpn: 3 }, { n: 1, copies: 3, fav: false, locked: false, seen: true, first: '2026-11-12T09:00:00+00:00', last: '2026-11-12T09:00:00+00:00', fpn: 2 }],
  wishlist: [2], gold_count: 3, claimed: [],
  week: { week_start: '2026-11-09', packs_opened: 7, kpopdle_wins: 1, new_cards: 3, claimed: false },
  prefs: { sound: true, vibration: true, theme: 'all' },
  recent: [], bonus_earned: 0, bonus_today: 0, daily_used: false, last: null,
};
const OPENED = {
  replayed: false, owned_before: 1, owned_after: 5, finished: [],
  packs: [{ id: 'pack-1', pack_no: 8, source: 'stock', theme: 'all', group: null, golden: false, guarantee: false, new_count: 4,
    cards: [1, 2, 3, 4, 5].map((n) => ({ n, isNew: n !== 4, completesPair: false, golden: false, guarantee: false })) }],
};
// 132's answer: the new keys of the contract's section 3.4, snake_case where the database writes them so.
const OPENED_132 = {
  replayed: false, owned_before: 1, owned_after: 5, finished: [], auto: true, fa_since: 12, fa_left: 88, shards: 40, shards_kept: 0,
  packs: [{ id: 'pack-1', pack_no: 8, source: 'stock', theme: 'all', group: null, golden: false, guarantee: false, new_count: 3, bias: 0, fa_guarantee: false, fa_since: 12, shards_gained: 1, kept_gained: 0,
    cards: [1, 2, 3, 4, 5].map((n) => ({ n, isNew: n !== 1, completesPair: false, golden: false, guarantee: false, copy: n === 1 ? 4 : 1, converted: n === 1, shards: n === 1 ? 1 : 0, kept: false, wished: n === 2, fa_guarantee: n === 5, fa_pick: n === 5 ? 'wish' : null })) }],
};
const MYGROUP = {
  group: { id: 'group:G', slug: 'G', name: 'Group' }, set_at: '2026-11-10T10:00:00+00:00', change_from: '2026-11-17T10:00:00+00:00', pack_ready: true, next_at: '2026-11-12T23:00:00+00:00', zone: 'Europe/Paris',
  starter: { owned: 1, total: 2, done: false, claimed: false, reward_packs: 2, missing: [3] },
};
const WELCOME = { days: [[2, 0], [2, 0], [0, 50], [3, 0], [0, 100], [3, 0], [5, 100]].map(([p, s], i) => ({ day: i + 1, packs: p, shards: s, claimed_at: null })), claimed: 0, ready_now: true, next_at: null, done: false };
const INVITE = { link: { code: '7HQ2M9XK', created_at: '2026-11-12T10:00:00+00:00', uses: 2, cap: 50 }, rewarded: 1, reward_cap: 10, reward_packs: 1, friends: 2, friend_cap: 100 };
const CONVERT = { lines: [{ n: 1, edition: 'std', extras: 2, kept: 0, shards: 2, kept_shards: 0 }], copies: 2, shards: 2, kept_shards: 0, locked: 0, done: false };

const FLAG_ENV = { v7Opening: 'NET_CARDS_V7_OPENING', rhythm: 'NET_CARDS_RHYTHM', autoShards: 'NET_CARDS_AUTO_SHARDS', invites: 'NET_CARDS_INVITES', collector: 'NET_CARDS_COLLECTOR', newTypes: 'NET_CARDS_NEW_TYPES' } as const;
const flagsOn = (...ks: Array<keyof typeof FLAG_ENV>): void => { for (const k of ks) vi.stubEnv(FLAG_ENV[k], '1'); };
const flagsOff = (): void => { for (const k of Object.values(FLAG_ENV)) vi.stubEnv(k, ''); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-12T10:30:00Z'));
  h.user = { id: 'u1' };
  h.team = false;
  h.serviceMade = 0;
  h.rpcCalls = [];
  h.fromCalls = [];
  h.maybe = { profiles: { username: 'tester', id: 'u2' } };
  h.tables = { cards_catalog: CARD_ROWS, cards_entities: ENTITY_ROWS, cards_photos: [], cards_group_types: [{ entity_id: 'group:G', gender: 'girl' }] };
  h.rpcResult = {
    cards_player: { data: PLAYER }, cards_open: { data: OPENED }, cards_prefs_get: { data: { sound: true, vibration: true, theme: 'all' } },
    cards_wish: { data: { on: true, count: 51 } }, cards_craft: { data: { replayed: false, card_no: 2, rarity: 'R', cost: 300, shards: 12, finished: [] } },
    cards_claim: { data: { replayed: false, target: 'holo', packs: 3, shards: 0 } }, cards_daily_group: { data: 'group:G' },
    cards_profile: { data: { nickname: 'tester', owned: 2, showcase: [4], badges: [], friend: false, me: true, wishlist: [2] } },
    // the lot (131 to 138)
    cards_tz_set: { data: { zone: 'Asia/Seoul', changed: true, next_change_at: '2026-11-13T06:30:00+00:00' } },
    cards_my_group_get: { data: MYGROUP }, cards_my_group_set: { data: MYGROUP },
    cards_group_options: { data: [{ id: 'group:G', slug: 'G', name: 'Group', cards: 12, members: 3 }] },
    cards_starter_claim: { data: { packs: 2, replayed: false, stock_after: 5 } },
    cards_welcome_get: { data: WELCOME }, cards_welcome_claim: { data: { day: 1, packs: 2, shards: 0, replayed: false, stock_after: 5, shards_after: 12 } },
    cards_wait_start: { data: { id: ROUND, card_no: 4, options: [{ id: 'idol:A', name: 'Idol A' }, { id: 'idol:B', name: 'Idol B' }, { id: 'idol:C', name: 'Idol C' }, { id: 'idol:D', name: 'Idol D' }], ends_at: '2026-11-12T10:30:10+00:00', left: 2, replayed: false } },
    cards_wait_answer: { data: { won: true, late: false, answer: { id: 'idol:A', name: 'Idol A' }, shards: 5, left: 2, shards_after: 17 } },
    cards_invite_get: { data: INVITE }, cards_invite_set: { data: INVITE },
    cards_invite_accept: { data: { friend: 'tester', already: false, reward: 'pending', replayed: false } },
    cards_invite_settle: { data: { paid: true } },
    cards_convert_preview: { data: CONVERT }, cards_convert: { data: { converted: 2, shards: 2, kept_shards: 0, replayed: false, shards_after: 14, kept_after: 0 } },
    cards_fa_count: { data: 12 },
    cards_wishlist: { data: [{ card_no: 2, in_packs: true, price: 300 }, { card_no: 6, in_packs: true, price: 6400 }] },
    cards_toploaders_set: { data: [4, 1] }, cards_toploaders_get: { data: [4] }, cards_pano_star: { data: { p: 1, on: true, starred: 1 } },
  };
  flagsOff();
  vi.stubEnv('NET_CARDS', '1');
  vi.stubEnv('NET_CARDS_BRIDGES', '1');
  vi.stubEnv('NET_IP_HASH_SALT', 'test-salt');
  resetCatalogCache();
  resetWorldCache();
  resetRateLimits();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** Every new route of section 5 but the share image: its name in UPGRADE_ROUTES, the call, a valid body. */
const CALLS: Record<keyof typeof UPGRADE_ROUTES, () => Promise<Response>> = {
  zone: () => zone(req('/api/cards/zone', { tz: 'Asia/Seoul' })),
  group: () => groupGet(req('/api/cards/group')),
  groupSet: () => groupPost(req('/api/cards/group', { entity: 'group:G' })),
  starterClaim: () => groupClaim(keyed('/api/cards/group/claim', {})),
  welcome: () => welcomeGet(req('/api/cards/welcome')),
  welcomeClaim: () => welcomeClaim(keyed('/api/cards/welcome/claim', {})),
  waitStart: () => waitStart(keyed('/api/cards/wait/start', {})),
  waitAnswer: () => waitAnswer(req('/api/cards/wait/answer', { id: ROUND, pick: 'idol:A' })),
  invite: () => inviteGet(req('/api/cards/invite')),
  inviteSet: () => invitePost(req('/api/cards/invite', { action: 'new' })),
  inviteAccept: () => inviteAccept(keyed('/api/cards/invite/accept', { code: '7HQ2-M9XK' })),
  convertPreview: () => convertGet(req('/api/cards/convert')),
  convert: () => convertPost(keyed('/api/cards/convert', { cards: [1] })),
  wishlist: () => wishlist(req('/api/cards/wishlist')),
  toploaders: () => toploaders(req('/api/cards/toploaders', { cards: [4, 1] })),
  panoStar: () => panoStar(req('/api/cards/pano-star', { p: 1, on: true })),
};
const NAMES = Object.keys(CALLS) as Array<keyof typeof CALLS>;
/** The flags a route needs to be open (autoShards needs v7Opening: the reader's rule). */
const ON = (name: keyof typeof CALLS): Array<keyof typeof FLAG_ENV> => (UPGRADE_ROUTES[name].flag === 'autoShards' ? ['v7Opening', 'autoShards'] : [UPGRADE_ROUTES[name].flag]);
const FN_OF: Record<keyof typeof CALLS, string> = {
  zone: 'cards_tz_set', group: 'cards_my_group_get', groupSet: 'cards_my_group_set', starterClaim: 'cards_starter_claim', welcome: 'cards_welcome_get', welcomeClaim: 'cards_welcome_claim',
  waitStart: 'cards_wait_start', waitAnswer: 'cards_wait_answer', invite: 'cards_invite_get', inviteSet: 'cards_invite_set', inviteAccept: 'cards_invite_accept',
  convertPreview: 'cards_convert_preview', convert: 'cards_convert', wishlist: 'cards_wishlist', toploaders: 'cards_toploaders_set', panoStar: 'cards_pano_star',
};

describe('the flag of each route: off, a 404 not_found before anything else', () => {
  it('covers the 16 routes of section 5', () => {
    expect(NAMES).toHaveLength(16);
    expect(NAMES.sort()).toEqual(Object.keys(UPGRADE_ROUTES).sort());
  });
  it.each(NAMES)('%s with every flag off: 404, no session read, no service client, no database call', async (name) => {
    for (const user of [{ id: 'u1' }, null]) {
      h.user = user;
      const res = await CALLS[name]();
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    expect(h.serviceMade).toBe(0);
    expect(h.rpcCalls).toEqual([]);
    expect(h.fromCalls).toEqual([]);
  });
  it.each(NAMES)('%s stays closed when only the OTHER flags are on', async (name) => {
    flagsOn(...(['v7Opening', 'rhythm', 'autoShards', 'invites', 'collector', 'newTypes'] as const).filter((k) => !ON(name).includes(k)));
    // autoShards needs v7Opening: leaving v7Opening on and autoShards off is the closed state for convert
    expect((await CALLS[name]()).status).toBe(404);
    expect(h.rpcCalls.filter((c) => c.fn === FN_OF[name])).toEqual([]);
  });
  it('convert reads as off with NET_CARDS_AUTO_SHARDS on and NET_CARDS_V7_OPENING off (the effective flag)', async () => {
    flagsOn('autoShards');
    expect((await CALLS.convertPreview()).status).toBe(404);
    expect((await CALLS.convert()).status).toBe(404);
    expect(h.rpcCalls).toEqual([]);
  });
  it('the build and NET_CARDS still close every route (404) even with the flag on', async () => {
    flagsOn('rhythm', 'invites', 'collector', 'v7Opening', 'autoShards');
    vi.stubEnv('NET_CARDS', '0');
    for (const name of NAMES) expect((await CALLS[name]()).status, name).toBe(404);
    expect(h.rpcCalls).toEqual([]);
  });
});

describe('with the flag on: the guards keep their order', () => {
  it.each(NAMES)('%s: 401 signed out, 403 Team, 403 another origin (writes), and the call is made once all pass', async (name) => {
    flagsOn(...ON(name));
    h.user = null;
    expect((await CALLS[name]()).status).toBe(401);
    h.user = { id: 'u1' };
    h.team = true;
    expect((await CALLS[name]()).status).toBe(403);
    h.team = false;
    expect(h.rpcCalls.filter((c) => c.fn === FN_OF[name])).toEqual([]);
    const res = await CALLS[name]();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(h.rpcCalls.filter((c) => c.fn === FN_OF[name]).length).toBeGreaterThanOrEqual(1);
  });
  it('a write from another origin is a 403 and a keyed write without a key is a 400 idem_missing', async () => {
    flagsOn('rhythm', 'invites', 'collector', 'v7Opening', 'autoShards');
    const evil = { origin: 'https://evil.example' };
    expect((await zone(req('/api/cards/zone', { tz: 'Asia/Seoul' }, evil))).status).toBe(403);
    expect((await welcomeClaim(req('/api/cards/welcome/claim', {}, evil))).status).toBe(403);
    for (const [call, path] of [[groupClaim, '/api/cards/group/claim'], [welcomeClaim, '/api/cards/welcome/claim'], [waitStart, '/api/cards/wait/start'], [convertPost, '/api/cards/convert']] as const) {
      const res = await call(req(path, { cards: [1] }));
      expect(res.status, path).toBe(ERROR_STATUS.idem_missing);
      expect(await res.json()).toEqual({ error: 'idem_missing' });
    }
    const r = await inviteAccept(req('/api/cards/invite/accept', { code: '7HQ2M9XK' }));
    expect(r.status).toBe(ERROR_STATUS.idem_missing);
    expect(h.rpcCalls).toEqual([]);
  });
  it('a refused body is a 400 bad_request before any call', async () => {
    flagsOn('rhythm', 'invites', 'collector', 'v7Opening', 'autoShards');
    const bad: Array<Promise<Response>> = [
      zone(req('/api/cards/zone', { tz: '' })), zone(req('/api/cards/zone', {})), groupPost(req('/api/cards/group', { entity: 'idol:A' })), groupPost(req('/api/cards/group', {})),
      waitAnswer(req('/api/cards/wait/answer', { id: 'x', pick: 'idol:A' })), waitAnswer(req('/api/cards/wait/answer', { id: ROUND })),
      invitePost(req('/api/cards/invite', { action: 'burn' })), inviteAccept(keyed('/api/cards/invite/accept', {})),
      convertPost(keyed('/api/cards/convert', { cards: [] })), convertPost(keyed('/api/cards/convert', { cards: ['a'] })),
      toploaders(req('/api/cards/toploaders', { cards: [1, 2, 3, 4] })), toploaders(req('/api/cards/toploaders', { cards: [0] })), toploaders(req('/api/cards/toploaders', {})),
      panoStar(req('/api/cards/pano-star', { p: 1 })), panoStar(req('/api/cards/pano-star', { p: 'a', on: true })),
    ];
    for (const res of await Promise.all(bad)) {
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad_request' });
    }
    expect(h.rpcCalls).toEqual([]);
  });
  it('the group change is limited to 10 an hour (429 rate_limited on the 11th) and the others use the write bucket', async () => {
    flagsOn('rhythm');
    for (let i = 0; i < 10; i++) expect((await CALLS.groupSet()).status).toBe(200);
    const res = await CALLS.groupSet();
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_my_group_set')).toHaveLength(10);
  });
});

describe('with the flag on: the answers are the contract\'s shapes', () => {
  const json = async (name: keyof typeof CALLS): Promise<any> => { flagsOn(...ON(name)); const r = await CALLS[name](); expect(r.status).toBe(200); return r.json(); };

  it('zone', async () => {
    expect(await json('zone')).toEqual({ zone: 'Asia/Seoul', changed: true, nextChangeAt: '2026-11-13T06:30:00.000Z' });
    expect(h.rpcCalls.find((c) => c.fn === 'cards_tz_set')!.args).toEqual({ p_user: 'u1', p_tz: 'Asia/Seoul', p_now: '2026-11-12T10:30:00.000Z' });
  });
  it('group and groupSet: the group, its starter goal with the missing cards, and the options', async () => {
    const g = await json('group');
    expect(g.group).toMatchObject({ group: { id: 'group:G', slug: 'G', name: 'Group', kind: 'group' }, packReady: true, nextAt: '2026-11-12T23:00:00.000Z', changeFrom: '2026-11-17T10:00:00.000Z' });
    expect(g.group.starter).toMatchObject({ owned: 1, total: 2, done: false, claimed: false, rewardPacks: 2 });
    expect(g.group.starter.missing.map((c: { n: number }) => c.n)).toEqual([3]);
    expect(g.options).toEqual([{ id: 'group:G', slug: 'G', name: 'Group', kind: 'group', cards: 12, members: 3 }]);
    expect(g.zone).toBe('Europe/Paris');
    expect(await json('groupSet')).toEqual(g);
    expect(h.rpcCalls.find((c) => c.fn === 'cards_my_group_set')!.args).toMatchObject({ p_entity: 'group:G' });
  });
  it('starterClaim, welcomeClaim, waitAnswer, inviteAccept and convert carry the lobby state with `up`', async () => {
    flagsOn('rhythm', 'invites', 'collector', 'v7Opening', 'autoShards');
    for (const name of ['starterClaim', 'welcomeClaim', 'waitAnswer', 'inviteAccept', 'convert'] as const) {
      const j = await (await CALLS[name]()).json();
      expect(j.state.up, name).toMatchObject({ fullArt: { since: 12, left: 88, every: 100 }, zone: 'Europe/Paris' });
      expect(j.state.up.myGroup.group.id).toBe('group:G');
    }
    expect(await (await CALLS.starterClaim()).json()).toMatchObject({ packs: 2, replayed: false });
  });
  it('welcome', async () => {
    const j = await json('welcome');
    expect(j).toMatchObject({ claimed: 0, readyNow: true, nextAt: null, done: false });
    expect(j.days).toHaveLength(7);
    expect(j.days[2]).toEqual({ gift: { day: 3, packs: 0, shards: 50 }, claimedAt: null });
    const c = await (async () => { flagsOn('rhythm'); return (await CALLS.welcomeClaim()).json(); })();
    expect(c).toMatchObject({ gift: { day: 1, packs: 2, shards: 0 }, replayed: false });
    expect(c.welcome.days).toHaveLength(7);
    expect(h.rpcCalls.find((x) => x.fn === 'cards_welcome_claim')!.args).toMatchObject({ p_key: K });
  });
  it('waitStart: the round without the answer; waitAnswer: the verdict', async () => {
    const r = await json('waitStart');
    expect(r).toEqual({ id: ROUND, n: 4, options: [{ id: 'idol:A', name: 'Idol A' }, { id: 'idol:B', name: 'Idol B' }, { id: 'idol:C', name: 'Idol C' }, { id: 'idol:D', name: 'Idol D' }], endsAt: '2026-11-12T10:30:10.000Z', left: 2, replayed: false });
    expect(JSON.stringify(r)).not.toMatch(/answer/);
    const a = await json('waitAnswer');
    expect(a).toMatchObject({ won: true, late: false, answer: { id: 'idol:A', name: 'Idol A' }, shards: 5, left: 2 });
    expect(h.rpcCalls.find((c) => c.fn === 'cards_wait_answer')!.args).toMatchObject({ p_id: ROUND, p_pick: 'idol:A' });
  });
  it('invite: the link with its url, the counters; inviteSet makes the code here (the database refuses a taken one); inviteAccept takes the code without the hyphen', async () => {
    const i = await json('invite');
    expect(i).toEqual({ link: { code: '7HQ2M9XK', url: 'https://bunnyverse.org/kpopcards/add/7HQ2M9XK', createdAt: '2026-11-12T10:00:00.000Z', uses: 2, cap: 50 }, rewarded: 1, rewardCap: 10, rewardPacks: 1, friends: 2, friendCap: 100 });
    await json('inviteSet');
    const set = h.rpcCalls.find((c) => c.fn === 'cards_invite_set')!.args;
    expect(set).toMatchObject({ p_user: 'u1', p_action: 'new' });
    expect(String(set.p_code)).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
    const r = await json('inviteAccept');
    expect(r).toMatchObject({ friend: 'tester', already: false, reward: 'pending' });
    expect(h.rpcCalls.find((c) => c.fn === 'cards_invite_accept')!.args).toMatchObject({ p_code: '7HQ2M9XK', p_key: K });
  });
  it('inviteSet draws a new code when the database says the code is taken (pack), at most 4 times', async () => {
    flagsOn('invites');
    let n = 0;
    h.rpcResult.cards_invite_set = { get data() { n += 1; return n < 3 ? null : INVITE; }, get error() { return n < 3 ? { message: 'cards: pack' } : null; } } as never;
    const res = await CALLS.inviteSet();
    expect(res.status).toBe(200);
    const codes = h.rpcCalls.filter((c) => c.fn === 'cards_invite_set').map((c) => c.args.p_code);
    expect(codes).toHaveLength(3);
    expect(new Set(codes).size).toBe(3);
  });
  it('convert: the preview and the conversion of the listed cards', async () => {
    const p = await json('convertPreview');
    expect(p).toEqual({ lines: [{ n: 1, edition: 'std', extras: 2, kept: 0, shards: 2, keptShards: 0 }], copies: 2, shards: 2, keptShards: 0, locked: 0, done: false });
    const c = await json('convert');
    expect(c).toMatchObject({ converted: 2, shards: 2, keptShards: 0, replayed: false });
    expect(h.rpcCalls.find((x) => x.fn === 'cards_convert')!.args).toMatchObject({ p_cards: [1], p_key: K });
  });
  it('wishlist: the cards with their craft price in free shards, the cap 100', async () => {
    const j = await json('wishlist');
    expect(j).toMatchObject({ count: 2, cap: 100, shardsToCraft: 6700, freeShards: 12 });
    expect(j.items.map((x: { n: number; craft: number; issued: boolean }) => [x.n, x.craft, x.issued])).toEqual([[2, 300, true], [6, 6400, true]]);
  });
  it('toploaders and panoStar', async () => {
    const t = await json('toploaders');
    expect(t.cards.map((c: { n: number }) => c.n)).toEqual([4, 1]);
    expect(h.rpcCalls.find((c) => c.fn === 'cards_toploaders_set')!.args).toEqual({ p_user: 'u1', p_cards: [4, 1] });
    expect(await json('panoStar')).toEqual({ p: 1, on: true, starred: 1 });
  });
});

describe('a database refusal maps to its code and status', () => {
  const CASES: Array<[keyof typeof CALLS, string, string]> = [
    ['zone', 'cards: zone', 'zone'], ['groupSet', 'cards: group_unknown', 'group_unknown'], ['groupSet', 'cards: group_locked', 'group_locked'],
    ['starterClaim', 'cards: group_none', 'group_none'], ['starterClaim', 'cards: starter_not_done', 'starter_not_done'], ['starterClaim', 'cards: idem_conflict', 'idem_conflict'],
    ['welcomeClaim', 'cards: welcome_done', 'welcome_done'], ['welcomeClaim', 'cards: welcome_today', 'welcome_today'],
    ['waitStart', 'cards: wait_limit', 'wait_limit'], ['waitStart', 'cards: wait_none', 'wait_none'], ['waitAnswer', 'cards: wait_unknown', 'wait_unknown'], ['waitAnswer', 'cards: wait_done', 'wait_done'],
    ['inviteSet', 'cards: no_nickname', 'no_nickname'], ['inviteSet', 'cards: invite_new_limit', 'invite_new_limit'],
    ['inviteAccept', 'cards: invite_invalid', 'invite_invalid'], ['inviteAccept', 'cards: invite_revoked', 'invite_revoked'], ['inviteAccept', 'cards: invite_full', 'invite_full'],
    ['inviteAccept', 'cards: self', 'self_friend'], ['inviteAccept', 'cards: friend_limit', 'friend_limit'], ['inviteAccept', 'cards: no_nickname', 'no_nickname'],
    ['convert', 'cards: nothing_to_convert', 'nothing_to_convert'], ['convert', 'cards: idem_conflict', 'idem_conflict'],
    ['toploaders', 'cards: not_owned', 'not_owned'], ['toploaders', 'cards: pack', 'pack'], ['panoStar', 'cards: not_owned', 'not_owned'],
  ];
  it.each(CASES)('%s: %s', async (name, message, code) => {
    flagsOn(...ON(name));
    h.rpcResult[FN_OF[name]] = { data: null, error: { message } };
    const res = await CALLS[name]();
    expect(res.status).toBe(ERROR_STATUS[code as keyof typeof ERROR_STATUS]);
    expect(await res.json()).toEqual({ error: code });
  });
  it('a bad code of an invite is invite_invalid before any call', async () => {
    flagsOn('invites');
    const res = await inviteAccept(keyed('/api/cards/invite/accept', { code: 'not a code!' }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'invite_invalid' });
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_invite_accept')).toEqual([]);
  });
});

describe('POST /api/cards/open after the lot', () => {
  const body = (o: Record<string, unknown>): NextRequest => keyed('/api/cards/open', { source: 'stock', ...o });
  const openArgs = (): Record<string, unknown> => h.rpcCalls.find((c) => c.fn === 'cards_open')!.args;

  it('packs 2 to 4 are a 400 while NET_CARDS_RHYTHM is off, 1 and 5 as today', async () => {
    for (const n of [0, 2, 3, 4, 6]) expect((await open(body({ packs: n }))).status, String(n)).toBe(400);
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_open')).toEqual([]);
    h.rpcResult.cards_open = { data: { ...OPENED, packs: [OPENED.packs[0], OPENED.packs[0], OPENED.packs[0], OPENED.packs[0], OPENED.packs[0]] } };
    expect((await open(body({ packs: 5 }))).status).toBe(200);
    expect((openArgs().p_draws as unknown[]).length).toBe(5);
  });
  it('under NET_CARDS_RHYTHM 2, 3 and 4 packs of the stack send as many plans; 0 and 6 and a non-stack source are refused', async () => {
    flagsOn('rhythm');
    for (const n of [2, 3, 4]) {
      h.rpcCalls = [];
      expect((await open(body({ packs: n }))).status, String(n)).toBe(200);
      expect((openArgs().p_draws as unknown[]).length).toBe(n);
    }
    for (const b of [{ packs: 0 }, { packs: 6 }, { source: 'daily', packs: 2 }, { source: 'shards', packs: 3 }, { source: 'focus', packs: 2 }]) expect((await open(body(b))).status, JSON.stringify(b)).toBe(400);
  });
  it('the group pack: a 400 bad_request while NET_CARDS_RHYTHM is off (as before the lot), before any call', async () => {
    const res = await open(body({ source: 'focus' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'bad_request' });
    expect(h.rpcCalls).toEqual([]);
  });
  it('the group pack: the server sends the stored group and no theme; without a group it is group_none; a second one in the day is focus_used', async () => {
    flagsOn('rhythm');
    expect((await open(body({ source: 'focus' }))).status).toBe(200);
    expect(openArgs()).toMatchObject({ p_source: 'focus', p_theme: null, p_focus: 'group:G' });
    expect((openArgs().p_draws as unknown[]).length).toBe(1);
    h.rpcResult.cards_my_group_get = { data: { ...MYGROUP, group: null, starter: null } };
    const none = await open(body({ source: 'focus' }));
    expect(none.status).toBe(ERROR_STATUS.group_none);
    expect(await none.json()).toEqual({ error: 'group_none' });
    h.rpcResult.cards_my_group_get = { data: MYGROUP };
    h.rpcResult.cards_open = { data: null, error: { message: 'cards: focus_used' } };
    const used = await open(body({ source: 'focus' }));
    expect(used.status).toBe(ERROR_STATUS.focus_used);
    expect(await used.json()).toEqual({ error: 'focus_used' });
  });
  it('p_auto only when NET_CARDS_AUTO_SHARDS is effective, p_new_types only when NET_CARDS_NEW_TYPES is on', async () => {
    await open(body({}));
    expect(Object.keys(openArgs()).sort()).toEqual(['p_ads_limit', 'p_bonus_cap', 'p_draws', 'p_focus', 'p_key', 'p_now', 'p_source', 'p_theme', 'p_timer_cap', 'p_user']);
    h.rpcCalls = [];
    flagsOn('autoShards');
    await open(body({}));
    expect(openArgs()).not.toHaveProperty('p_auto');
    h.rpcCalls = [];
    flagsOn('v7Opening');
    await open(body({}));
    expect(openArgs()).toMatchObject({ p_auto: true });
    expect(openArgs()).not.toHaveProperty('p_new_types');
    h.rpcCalls = [];
    flagsOn('newTypes');
    await open(body({}));
    expect(openArgs()).toMatchObject({ p_auto: true, p_new_types: true });
  });
  it('maps the new keys of 132 to the contract\'s names, and fills fullArt (and bonus under RHYTHM)', async () => {
    flagsOn('rhythm', 'v7Opening', 'autoShards');
    h.rpcResult.cards_open = { data: OPENED_132 };
    const j = await (await open(body({}))).json();
    const p = j.packs[0];
    expect(p).toMatchObject({ fullArtGuarantee: false, fullArtSince: 12, bias: 0, shardsGained: 1, keptGained: 0 });
    expect(p.cards[0]).toMatchObject({ n: 1, copy: 4, converted: true, shards: 1, kept: false, wished: false, fullArtGuarantee: false });
    expect(p.cards[1].wished).toBe(true);
    expect(p.cards[4]).toMatchObject({ fullArtGuarantee: true, fullArtPick: 'wish' });
    expect(JSON.stringify(j.packs)).not.toMatch(/fa_guarantee|fa_pick|fa_since|shards_gained|kept_gained/);
    expect(j.summary.autoShards).toEqual({ copies: 1, shards: 1, keptShards: 0 });
    expect(j.fullArt).toMatchObject({ since: 12, left: 88, every: 100 });
    expect(j.bonus).toEqual({ left: expect.any(Number), perDay: expect.any(Number) });
    expect(j.state.up.fullArt.since).toBe(12);
  });
  it('fullArt.left is null while the database says no Full Art card is in packs, and an answer stored before 132 has none of the new fields', async () => {
    flagsOn('rhythm');
    h.rpcResult.cards_open = { data: { ...OPENED_132, fa_left: null } };
    expect((await (await open(body({}))).json()).fullArt).toMatchObject({ since: 12, left: null, pick: null });
    h.rpcResult.cards_open = { data: OPENED };
    const old = await (await open(body({}))).json();
    expect(old.fullArt).toBeUndefined();
    expect(old.packs[0]).not.toHaveProperty('fullArtGuarantee');
    expect(old.packs[0].cards[0]).not.toHaveProperty('copy');
    expect(old.summary).not.toHaveProperty('autoShards');
  });
  it('settles the pending invite reward after an opening, only while NET_CARDS_INVITES is on, and before the stack is read', async () => {
    await open(body({}));
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_invite_settle')).toEqual([]);
    flagsOn('invites');
    await open(body({}));
    const names = h.rpcCalls.map((c) => c.fn);
    expect(names.indexOf('cards_invite_settle')).toBeGreaterThan(names.lastIndexOf('cards_open'));
    expect(names.indexOf('cards_invite_settle')).toBeLessThan(names.lastIndexOf('cards_player'));
  });
  it('a failed opening settles nothing', async () => {
    flagsOn('invites');
    h.rpcResult.cards_open = { data: null, error: { message: 'cards: empty' } };
    expect((await open(body({}))).status).toBe(ERROR_STATUS.empty);
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_invite_settle')).toEqual([]);
  });
});

describe('the state, the player page, the collection and the wishlist route', () => {
  it('GET /state: no `up` while every flag is off; filled when one is effective, each part null or empty while its flag is off', async () => {
    const off = await (await state(req('/api/cards/state'))).json();
    expect(off).not.toHaveProperty('up');
    flagsOn('collector');
    const only = (await (await state(req('/api/cards/state'))).json()).up;
    expect(only).toMatchObject({ fullArt: { since: 12, left: 88, every: 100, pick: 'group' }, myGroup: null, welcome: null, next: [], wait: null, convert: null, invite: null });
    flagsOn('rhythm', 'invites', 'v7Opening', 'autoShards');
    const up = (await (await state(req('/api/cards/state'))).json()).up;
    expect(up.myGroup.group.id).toBe('group:G');
    expect(up.welcome).toEqual({ claimed: 0, readyNow: true, next: { day: 1, packs: 2, shards: 0 }, done: false });
    expect(up.next.map((x: { kind: string }) => x.kind)).toEqual(['daily', 'group', 'timer']);
    expect(up.wait).toEqual({ left: 3, perDay: 3, reward: 5, canPlay: true });
    expect(up.convert).toEqual({ extras: 2, shards: 2, keptShards: 0, done: false });
    expect(up.invite).toEqual({ friends: 2, rewarded: 1, rewardCap: 10 });
  });
  it('GET /state: a failed read of the lot leaves `up` out and the lobby whole', async () => {
    flagsOn('rhythm');
    h.rpcResult.cards_fa_count = { data: null, error: { message: 'function cards_fa_count does not exist' } };
    const j = await (await state(req('/api/cards/state'))).json();
    expect(j).not.toHaveProperty('up');
    expect(j.stock).toBe(3);
  });
  it('the Full Art counter counts the rounds started today from the player\'s zone', async () => {
    flagsOn('rhythm');
    h.tables.cards_prefs = [{ user_id: 'u1', tz: 'Asia/Seoul' }];
    h.maybe.cards_prefs = { tz: 'Asia/Seoul' };
    h.tables.cards_wait_rounds = [{ user_id: 'u1', local_day: '2026-11-12' }, { user_id: 'u1', local_day: '2026-11-12' }, { user_id: 'u1', local_day: '2026-11-11' }];
    const up = (await (await state(req('/api/cards/state'))).json()).up;
    expect(up.wait.left).toBe(1);
  });
  it('GET /player/{nickname}: toploaders only under COLLECTOR', async () => {
    const call = async (): Promise<any> => (await player(req('/api/cards/player/tester'), { params: Promise.resolve({ nickname: 'tester' }) })).json();
    expect(await call()).not.toHaveProperty('toploaders');
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_toploaders_get')).toEqual([]);
    flagsOn('collector');
    expect((await call()).toploaders.map((c: { n: number }) => c.n)).toEqual([4]);
    expect(h.rpcCalls.find((c) => c.fn === 'cards_toploaders_get')!.args).toEqual({ p_user: 'u2' });
  });
  it('GET /collection: `starred` on each panorama only under COLLECTOR', async () => {
    h.tables.cards_catalog = [
      { card_no: 1, num: 'BV1-0001', entity_id: 'group:G', rarity: 'C', edition: 'std', photo_id: 1, part: 1 }, { card_no: 2, num: 'BV1-0002', entity_id: 'group:G', rarity: 'C', edition: 'std', photo_id: 1, part: 2 },
      ...CARD_ROWS.slice(0, 2).map((c, i) => ({ ...c, card_no: 10 + i, num: `BV1-001${i}` })),
    ];
    h.tables.cards_photos = [{ id: 1, slot: 1, source: 'commons', source_page: 'p', author: 'A', author_url: null, licence: 'CC BY 4.0', licence_url: 'l', share_alike: false, modified: 'm', focal_x: 50, focal_y: 30,
      storage_path: 'g', source_path: 'images/group-photos/g.jpg', file_focal_x: 50, file_focal_y: 30, small_2x: false, parts: 2, file_parts: 2, file_pano: true }];
    h.tables.cards_panoramas = [{ pano_no: 1, num: 'P-0001', entity_id: 'group:G', rarity: 'C', edition: 'std', photo_id: 1, parts: 2, first_card: 1 }];
    h.tables.cards_panoramas_owned = [{ user_id: 'u1', pano_no: 1, granted_at: '2026-11-12T10:00:00+00:00', source: 'pack', seen: false, starred: true }];
    const items = async (): Promise<any[]> => (await (await collection(req('/api/cards/collection'))).json()).panoramas.items;
    expect((await items())[0]).not.toHaveProperty('starred');
    resetWorldCache();
    flagsOn('collector');
    expect((await items())[0].starred).toBe(true);
    h.tables.cards_panoramas_owned = [{ user_id: 'u1', pano_no: 1, granted_at: '2026-11-12T10:00:00+00:00', source: 'pack', seen: false, starred: false }];
    expect((await items())[0].starred).toBe(false);
  });
  it('POST /wish passes the database\'s answer through; the cap of 100 is the SQL\'s (wish_limit)', async () => {
    const res = await wish(req('/api/cards/wish', { n: 3, on: true }));
    expect(await res.json()).toEqual({ n: 3, on: true, count: 51 });
    h.rpcResult.cards_wish = { data: null, error: { message: 'cards: wish_limit' } };
    const full = await wish(req('/api/cards/wish', { n: 3, on: true }));
    expect(full.status).toBe(ERROR_STATUS.wish_limit);
  });
});

describe('invariant 11: with every flag off the server calls nothing of 131 to 138 and cards_open gets 127\'s named arguments only', () => {
  const LOT = ['cards_credit', 'cards_tz_of', 'cards_local_day', 'cards_tz_set', 'cards_group_options', 'cards_starter_goal', 'cards_focus_used_local', 'cards_my_group_get', 'cards_my_group_set',
    'cards_starter_claim', 'cards_copy_shards', 'cards_is_variant', 'cards_fa_count', 'cards_fa_pick', 'cards_craft_price', 'cards_convert_preview', 'cards_convert', 'cards_welcome_get',
    'cards_welcome_claim', 'cards_wait_start', 'cards_wait_answer', 'cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle', 'cards_wishlist',
    'cards_toploaders_get', 'cards_toploaders_set', 'cards_pano_star'];
  const LOT_TABLES = ['cards_prefs', 'cards_wait_rounds', 'cards_my_group', 'cards_invites', 'cards_welcome', 'cards_toploaders', 'cards_convert_log', 'cards_starter_claims'];

  it('state, open (1 and 5 packs, daily, shards), claim, craft, collection, player and wish', async () => {
    h.rpcResult.cards_open = { data: { ...OPENED, packs: [OPENED.packs[0], OPENED.packs[0], OPENED.packs[0], OPENED.packs[0], OPENED.packs[0]] } };
    const calls: Array<() => Promise<Response>> = [
      () => state(req('/api/cards/state')),
      () => open(keyed('/api/cards/open', { source: 'stock' })),
      () => open(keyed('/api/cards/open', { source: 'stock', packs: 5 })),
      () => open(keyed('/api/cards/open', { source: 'daily' })),
      () => open(keyed('/api/cards/open', { source: 'shards', theme: 'girls' })),
      () => collection(req('/api/cards/collection')),
      () => player(req('/api/cards/player/tester'), { params: Promise.resolve({ nickname: 'tester' }) }),
      () => wish(req('/api/cards/wish', { n: 3, on: true })),
    ];
    for (const c of calls) expect((await c()).status).toBe(200);
    const opens = h.rpcCalls.filter((c) => c.fn === 'cards_open');
    expect(opens).toHaveLength(4);
    for (const o of opens) expect(Object.keys(o.args).sort()).toEqual(['p_ads_limit', 'p_bonus_cap', 'p_draws', 'p_focus', 'p_key', 'p_now', 'p_source', 'p_theme', 'p_timer_cap', 'p_user']);
    expect(h.rpcCalls.filter((c) => LOT.includes(c.fn))).toEqual([]);
    expect(h.fromCalls.filter((t) => LOT_TABLES.includes(t))).toEqual([]);
    const s = await (await state(req('/api/cards/state'))).json();
    expect(s).not.toHaveProperty('up');
  });
  it('the same holds with only NET_CARDS_NEW_TYPES on (lane E\'s flag): no function of the lot is read for the lobby', async () => {
    flagsOn('newTypes');
    await state(req('/api/cards/state'));
    // a flag is effective, so the Full Art counter is read; nothing of the other parts
    expect(h.rpcCalls.filter((c) => LOT.includes(c.fn)).map((c) => c.fn).sort()).toEqual(['cards_fa_count', 'cards_my_group_get']);
  });
});
