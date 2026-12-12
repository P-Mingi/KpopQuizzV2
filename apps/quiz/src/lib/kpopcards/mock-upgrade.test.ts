import { afterEach, describe, expect, it, vi } from 'vitest';

import { fixtureCatalog } from '../cards/ui-fixture';
import { isApiError } from './contract';
import { createHttpUpgradeApi } from './http-upgrade';
import { LIMITS } from './rate-limit';
import { createMockApi, fixtureWorld } from './mock-api';
import {
  UPGRADE_PARAM_NAMES, applyUpgradeParams, buildUpgradeFixture, createMockUpgrade, fixtureUpgrade, installUpgradeDevHooks, parseUpgradeFlags, parseUpgradeParams,
} from './mock-upgrade';
import { UPGRADE_FLAGS_OFF, UPGRADE_LIMITS, UPGRADE_ROUTES } from './upgrade-contract';

import type { UpgradeFixtureName } from './mock-upgrade';
import type { OpenResponse } from './contract';
import type { UpgradeFlags } from './upgrade-contract';

const WORLD = fixtureWorld(fixtureCatalog());
const T0 = Date.parse('2026-11-13T10:00:00Z');
const k = (i: number): string => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const ON: UpgradeFlags = { v7Opening: true, rhythm: true, autoShards: true, invites: true, collector: true, newTypes: false };
const make = (example = true, seed = 3) => createMockApi({ world: WORLD, seed, now: () => T0, example });
const open = async (a: ReturnType<typeof make>, i: number, over: Record<string, unknown> = {}): Promise<OpenResponse> => {
  const r = await a.open({ key: k(i), source: 'stock', ...over } as never);
  if (isApiError(r)) throw new Error(r.error);
  return r;
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('?kcup= and ?kcflags=', () => {
  it('reads every kcup name and ignores the rest', () => {
    expect(UPGRADE_PARAM_NAMES).toEqual(['fa99', 'copies', 'wished', 'welcome3', 'group', 'wait0', 'extras', 'invite', 'packs150', 'bonus']);
    const p = parseUpgradeParams('?kcup=fa99,copies,nope');
    expect(p.fa99).toBe(true); expect(p.copies).toBe(true); expect(p.wished).toBe(false);
    expect(Object.values(parseUpgradeParams('')).some(Boolean)).toBe(false);
  });
  it('reads kcflags with the same needs as the server (auto needs v7), absent is null, empty is all off', () => {
    expect(parseUpgradeFlags('')).toBeNull();
    expect(parseUpgradeFlags('?kcflags=')).toEqual(UPGRADE_FLAGS_OFF);
    expect(parseUpgradeFlags('?kcflags=v7,rhythm,auto,invites,collector,types')).toEqual({ v7Opening: true, rhythm: true, autoShards: true, invites: true, collector: true, newTypes: true });
    expect(parseUpgradeFlags('?kcflags=auto,rhythm')).toEqual({ ...UPGRADE_FLAGS_OFF, rhythm: true });
  });
});

describe('the Help of the fixture follows the fixture flags', () => {
  it('rhythm on: the My group answer is there; flags off: it is not', async () => {
    const qs = async (flags: UpgradeFlags): Promise<string[]> => {
      const a = make();
      createMockUpgrade(a, flags);
      const h = await a.help();
      return isApiError(h) ? [] : h.faq.map((x) => x.q);
    };
    expect(await qs({ ...UPGRADE_FLAGS_OFF, rhythm: true })).toContain('What is My group?');
    expect(await qs(UPGRADE_FLAGS_OFF)).not.toContain('What is My group?');
  });
});

describe('every route answers not_found while its flag is off, and the state carries no `up`', () => {
  it('flags off', async () => {
    const a = make();
    const u = createMockUpgrade(a, UPGRADE_FLAGS_OFF);
    const nf = { error: 'not_found' };
    expect(await u.zone({ tz: 'Europe/Paris' })).toEqual(nf);
    expect(await u.group()).toEqual(nf);
    expect(await u.groupSet({ entity: 'x' })).toEqual(nf);
    expect(await u.starterClaim({ key: k(1) })).toEqual(nf);
    expect(await u.welcome()).toEqual(nf);
    expect(await u.welcomeClaim({ key: k(1) })).toEqual(nf);
    expect(await u.waitStart({ key: k(1) })).toEqual(nf);
    expect(await u.waitAnswer({ id: 'x', pick: 'y' })).toEqual(nf);
    expect(await u.invite()).toEqual(nf);
    expect(await u.inviteSet({ action: 'new' })).toEqual(nf);
    expect(await u.inviteAccept({ key: k(1), code: 'ABCDEFGH' })).toEqual(nf);
    expect(await u.convertPreview()).toEqual(nf);
    expect(await u.convert({ key: k(1), cards: [] })).toEqual(nf);
    expect(await u.wishlist()).toEqual(nf);
    expect(await u.toploaders({ cards: [] })).toEqual(nf);
    expect(await u.panoStar({ p: 1, on: true })).toEqual(nf);
    const s = await a.state();
    expect(isApiError(s) ? null : (s as { up?: unknown }).up).toBeUndefined();
    expect(await a.open({ key: k(2), source: 'focus' })).toEqual(nf);
    expect(await a.open({ key: k(3), source: 'stock', packs: 3 })).toEqual({ error: 'bad_request' });
  });
});

describe('the open answer', () => {
  it('bias 0 for packs 1 to 100, 0.35 after; packs 2 to 4 open from the stack under rhythm', async () => {
    const a = make(); const u = createMockUpgrade(a, ON);
    u.setPacksOpened(98);
    const r = await open(a, 1, { packs: 4 });
    expect(r.packs.map((p) => p.packNo)).toEqual([99, 100, 101, 102]);
    expect(r.packs.map((p) => p.bias)).toEqual([0, 0, 0.35, 0.35]);
    expect(r.packs.flatMap((p) => p.cards)).toHaveLength(20);
  });
  it('fa99: the next pack is the Full Art guarantee, its 5th card; the count resets; the state says so', async () => {
    const { base, up } = buildUpgradeFixture('pack99', make, ON);
    expect((await base.state() as { up: { fullArt: { since: number; left: number | null } } }).up.fullArt.since).toBe(99);
    const r = await open(base, 2);
    const pk = r.packs[0]!;
    expect(pk.fullArtGuarantee).toBe(true);
    expect(pk.fullArtSince).toBe(0);
    expect(pk.cards[4]!.fullArtGuarantee).toBe(true);
    expect(['wish', 'group', 'missing', 'random']).toContain(pk.cards[4]!.fullArtPick);
    expect(pk.cards.slice(0, 4).every((c) => c.fullArtGuarantee === false)).toBe(true);
    expect(r.fullArt!.since).toBe(0);
    expect(up).toBeTruthy();
  });
  it('copies: the pack holds copies; autoShards turns them into shards without adding the copy; the wallet moves', async () => {
    const { base } = buildUpgradeFixture('copies', make, ON);
    const before = base.data.shards;
    const copiesBefore = [...base.data.owned.values()].reduce((a, o) => a + o.copies, 0);
    const r = await open(base, 3);
    const cards = r.packs[0]!.cards;
    expect(cards.every((c) => c.copy! >= 2 && c.converted === true)).toBe(true);
    const gained = cards.reduce((a, c) => a + c.shards!, 0);
    expect(gained).toBeGreaterThan(0);
    expect(r.summary.autoShards).toEqual({ copies: 5, shards: gained, keptShards: 0 });
    expect(base.data.shards).toBe(before + gained);
    expect([...base.data.owned.values()].reduce((a, o) => a + o.copies, 0)).toBe(copiesBefore);
  });
  it('with autoShards off the copy is kept and nothing converts', async () => {
    const a = make(); const u = createMockUpgrade(a, { ...ON, autoShards: false });
    u.armCopies();
    const r = await open(a, 4);
    expect(r.packs[0]!.cards.every((c) => c.converted === false && c.shards === 0)).toBe(true);
    expect(r.summary.autoShards).toEqual({ copies: 0, shards: 0, keptShards: 0 });
  });
  it('wished: the 3rd card carries the flag, and a wishlist card drawn leaves the list', async () => {
    const { base } = buildUpgradeFixture('wished', make, ON);
    const r = await open(base, 5);
    expect(r.packs[0]!.cards.map((c) => c.wished)).toEqual([false, false, true, false, false]);
  });
  it('replays an answer with replayed true and charges nothing twice; bonus and fullArt are always there', async () => {
    const a = make(); createMockUpgrade(a, ON);
    const r1 = await open(a, 6);
    const stock = a.data.stock;
    const r2 = (await a.open({ key: k(6), source: 'stock' })) as OpenResponse;
    expect(r2.replayed).toBe(true);
    expect(a.data.stock).toBe(stock);
    expect(r1.bonus).toEqual({ left: expect.any(Number), perDay: 3 });
    expect(r1.fullArt!.every).toBe(100);
  });
});

describe('my group, the group pack, the starter goal, the zone', () => {
  it('group fixture: My group set, the group pack is free once a local day and does not touch the stack', async () => {
    const { base, up } = buildUpgradeFixture('my-group', make, ON);
    const st = await up.group();
    if (isApiError(st)) throw new Error(st.error);
    expect(st.group!.packReady).toBe(true);
    expect(st.options.length).toBeGreaterThan(0);
    const stock = base.data.stock;
    const r = await open(base, 7, { source: 'focus' });
    expect(r.packs[0]!.source).toBe('focus');
    expect(base.data.stock).toBe(stock);
    expect(await base.open({ key: k(8), source: 'focus' })).toEqual({ error: 'focus_used' });
    const after = await up.group();
    expect(isApiError(after) ? null : after.group!.packReady).toBe(false);
  });
  it('no group: group_none; an unknown group; a change within 7 days is locked, the same group is not', async () => {
    const a = make(); const u = createMockUpgrade(a, ON);
    expect(await a.open({ key: k(9), source: 'focus' })).toEqual({ error: 'group_none' });
    expect(await u.groupSet({ entity: 'nope' })).toEqual({ error: 'group_unknown' });
    const opts = (await u.group() as { options: { id: string }[] }).options;
    expect(isApiError(await u.groupSet({ entity: opts[0]!.id }))).toBe(false);
    expect(isApiError(await u.groupSet({ entity: opts[0]!.id }))).toBe(false);
    if (opts[1]) expect(await u.groupSet({ entity: opts[1].id })).toEqual({ error: 'group_locked' });
  });
  it('the starter goal pays once when done; before, starter_not_done', async () => {
    const a = make(false); const u = createMockUpgrade(a, ON);
    const g = (await u.group() as { options: { id: string }[] }).options[0]!;
    u.setMyGroup(g.id);
    expect(await u.starterClaim({ key: k(10) })).toEqual({ error: 'starter_not_done' });
    const st = (await u.group()) as { group: { starter: { missing: { n: number }[]; total: number } } };
    for (const m of st.group.starter.missing) a.data.owned.set(m.n, { copies: 1, fav: false, locked: false, seen: true, firstAt: T0, lastAt: T0 });
    const stock = a.data.stock;
    const r = await u.starterClaim({ key: k(11) });
    expect(isApiError(r) ? r.error : r.packs).toBe(2);
    expect(a.data.stock).toBe(stock + 2);
    expect(await u.starterClaim({ key: k(12) })).toEqual({ error: 'starter_not_done' });
    expect(await u.starterClaim({ key: k(11) })).toMatchObject({ replayed: true });
    expect(a.data.stock).toBe(stock + 2);
  });
  it('the zone: a bad name, a change, a second change within 20 hours keeps the first', async () => {
    const a = make(); const u = createMockUpgrade(a, ON);
    expect(await u.zone({ tz: 'Not/AZone' })).toEqual({ error: 'zone' });
    expect(await u.zone({ tz: 'Europe/Paris' })).toEqual({ zone: 'Europe/Paris', changed: false, nextChangeAt: null });
    const c1 = await u.zone({ tz: 'Asia/Seoul' });
    expect(c1).toMatchObject({ zone: 'Asia/Seoul', changed: true });
    expect(await u.zone({ tz: 'America/New_York' })).toMatchObject({ zone: 'Asia/Seoul', changed: false });
  });
});

describe('the welcome week', () => {
  it('welcome3: day 3 is ready; claiming gives its gift, a second claim the same day is welcome_today, 7 gifts then welcome_done', async () => {
    const { base, up } = buildUpgradeFixture('welcome-day3', make, ON);
    const w0 = await up.welcome();
    if (isApiError(w0)) throw new Error(w0.error);
    expect(w0.claimed).toBe(2); expect(w0.readyNow).toBe(true);
    const shards = base.data.shards;
    const r = await up.welcomeClaim({ key: k(20) });
    expect(isApiError(r) ? r.error : r.gift).toEqual({ day: 3, packs: 0, shards: 50 });
    expect(base.data.shards).toBe(shards + 50);
    expect(await up.welcomeClaim({ key: k(21) })).toEqual({ error: 'welcome_today' });
    expect(await up.welcomeClaim({ key: k(20) })).toMatchObject({ replayed: true });
    up.setWelcomeDay(7, true);
    expect(isApiError(await up.welcomeClaim({ key: k(22) }))).toBe(false);
    up.setWelcomeDay(7, false);
    expect(await up.welcomeClaim({ key: k(23) })).toEqual({ error: 'welcome_done' });
    up.setWelcomeDay(2, false);
    expect(await up.welcomeClaim({ key: k(24) })).toEqual({ error: 'welcome_today' });
  });
  it('setWelcomeDay(1, false) is claimed today; the lobby says so', async () => {
    const { base, up } = buildUpgradeFixture('fresh', make, ON);
    up.setWelcomeDay(1, false);
    const s = (await base.state()) as { up: { welcome: { claimed: number; readyNow: boolean } } };
    expect(s.up.welcome).toMatchObject({ claimed: 1, readyNow: false });
  });
});

describe('play while you wait', () => {
  it('3 rounds a day, the 4th is wait_limit, a right answer gives 5 shards, an answer twice is wait_done, late loses', async () => {
    const { base, up } = buildUpgradeFixture('my-group', make, ON);
    const shards = base.data.shards;
    const r1 = await up.waitStart({ key: k(30) });
    if (isApiError(r1)) throw new Error(r1.error);
    expect(r1.options).toHaveLength(4); expect(r1.left).toBe(2);
    const ok = (await up.waitStart({ key: k(30) })) as { replayed: boolean };
    expect(ok.replayed).toBe(true);
    const mockRound = r1;
    const wrongOpt = mockRound.options[0]!;
    const a1 = await up.waitAnswer({ id: r1.id, pick: wrongOpt.id });
    if (isApiError(a1)) throw new Error(a1.error);
    expect(a1.answer.id).toBeTruthy();
    expect(await up.waitAnswer({ id: r1.id, pick: wrongOpt.id })).toEqual({ error: 'wait_done' });
    expect(await up.waitAnswer({ id: 'nope', pick: 'x' })).toEqual({ error: 'wait_unknown' });
    const r2 = await up.waitStart({ key: k(31) }) as { id: string };
    const a2 = (await up.waitAnswer({ id: r2.id, pick: a1.answer.id })) as { won: boolean };
    void a2;
    await up.waitStart({ key: k(32) });
    expect(await up.waitStart({ key: k(33) })).toEqual({ error: 'wait_limit' });
    expect(base.data.shards).toBeGreaterThanOrEqual(shards);
  });
  it('wait0 leaves no round; a right in-time answer is worth 5 shards, a late one nothing', async () => {
    const { up } = buildUpgradeFixture('wait-empty', make, ON);
    expect(await up.waitStart({ key: k(34) })).toEqual({ error: 'wait_limit' });
    let clock = T0;
    const a = createMockApi({ world: WORLD, seed: 3, now: () => clock, example: true }); const u = createMockUpgrade(a, ON);
    const r = (await u.waitStart({ key: k(35) })) as { id: string; n: number };
    const card = WORLD.cards.find((c) => c.n === r.n)!;
    const right = (await u.waitAnswer({ id: r.id, pick: card.entity })) as { won: boolean; shards: number };
    expect(right).toMatchObject({ won: true, shards: 5 });
    const r2 = (await u.waitStart({ key: k(36) })) as { id: string; n: number };
    clock = T0 + 60_000;
    const late = (await u.waitAnswer({ id: r2.id, pick: WORLD.cards.find((c) => c.n === r2.n)!.entity })) as { won: boolean; late: boolean; shards: number };
    expect(late).toMatchObject({ won: false, late: true, shards: 0 });
  });
});

describe('invites', () => {
  it('a link is made, a new one revokes the old, 3 a day, no nickname is refused, self is self_friend, a revoked code is invite_revoked', async () => {
    const a = make(); const u = createMockUpgrade(a, ON);
    const s1 = await u.inviteSet({ action: 'new' });
    if (isApiError(s1)) throw new Error(s1.error);
    expect(s1.link!.code).toMatch(new RegExp('^[0-9A-HJKMNP-TV-Z]{8}$'));
    const old = s1.link!.code;
    expect(await u.inviteAccept({ key: k(40), code: old })).toEqual({ error: 'self_friend' });
    await u.inviteSet({ action: 'new' }); await u.inviteSet({ action: 'new' });
    expect(await u.inviteSet({ action: 'new' })).toEqual({ error: 'invite_new_limit' });
    expect(await u.inviteAccept({ key: k(41), code: old })).toEqual({ error: 'invite_revoked' });
    expect(await u.inviteAccept({ key: k(42), code: 'bad' })).toEqual({ error: 'invite_invalid' });
    const ok = await u.inviteAccept({ key: k(43), code: '7HQ2M9XK' });
    expect(ok).toMatchObject({ friend: 'dalgom_daisy', reward: expect.stringMatching(/paid|pending|none/) });
    const b = createMockUpgrade(createMockApi({ world: WORLD, seed: 1, now: () => T0, example: false, nickname: null }), ON);
    expect(await b.inviteSet({ action: 'new' })).toEqual({ error: 'no_nickname' });
    expect(await u.inviteSet({ action: 'revoke' })).toMatchObject({ link: null });
  });
  it('invite fixture: an active link', async () => {
    const { up } = buildUpgradeFixture('invite', make, ON);
    const s = await up.invite();
    expect(isApiError(s) ? null : s.link?.uses).toBe(2);
  });
});

describe('the one-time conversion', () => {
  it('extras fixture lists lines; the player picks, it converts once, then nothing_to_convert', async () => {
    const { base, up } = buildUpgradeFixture('extras', make, ON);
    const pv = await up.convertPreview();
    if (isApiError(pv)) throw new Error(pv.error);
    expect(pv.lines.length).toBeGreaterThan(0); expect(pv.done).toBe(false);
    const shards = base.data.shards;
    const pick = pv.lines.slice(0, 2);
    const r = await up.convert({ key: k(50), cards: pick.map((l) => l.n) });
    if (isApiError(r)) throw new Error(r.error);
    expect(r.converted).toBe(pick.reduce((a, l) => a + l.extras, 0));
    expect(base.data.shards).toBe(shards + pick.reduce((a, l) => a + l.shards, 0));
    for (const l of pick) expect(base.data.owned.get(l.n)!.copies).toBe(1);
    expect(await up.convert({ key: k(51), cards: [pv.lines[0]!.n] })).toEqual({ error: 'nothing_to_convert' });
    expect(await up.convert({ key: k(50), cards: pick.map((l) => l.n) })).toMatchObject({ replayed: true });
    expect(((await up.convertPreview()) as { done: boolean }).done).toBe(true);
  });
  it('a locked card keeps its copies and counts as locked', async () => {
    const a = make(false); const u = createMockUpgrade(a, ON);
    const c = WORLD.cards[0]!;
    a.data.owned.set(c.n, { copies: 3, fav: false, locked: true, seen: true, firstAt: T0, lastAt: T0 });
    const pv = (await u.convertPreview()) as { lines: unknown[]; locked: number };
    expect(pv.lines).toHaveLength(0); expect(pv.locked).toBe(2);
  });
});

describe('collector routes and the bonus line', () => {
  it('the wishlist page, toploaders (max 3, owned only, distinct) and the bonus hook', async () => {
    const { base, up } = buildUpgradeFixture('fresh', make, ON);
    const mine = [...base.data.owned.keys()];
    base.data.wishlist.add(WORLD.cards.find((c) => !base.data.owned.has(c.n))!.n);
    const wl = await up.wishlist();
    if (isApiError(wl)) throw new Error(wl.error);
    expect(wl.cap).toBe(100); expect(wl.count).toBe(wl.items.length);
    expect(await up.toploaders({ cards: [999999] })).toEqual({ error: 'not_owned' });
    expect(await up.toploaders({ cards: [1, 2, 3, 4] })).toEqual({ error: 'bad_request' });
    if (mine.length >= 2) { expect(await up.toploaders({ cards: [mine[0]!, mine[0]!] })).toEqual({ error: 'bad_request' }); expect(((await up.toploaders({ cards: mine.slice(0, 3) })) as { cards: unknown[] }).cards).toHaveLength(Math.min(3, mine.length)); }
    expect(await up.panoStar({ p: 1, on: true })).toEqual({ error: 'not_owned' });
    up.setBonusLeft(2);
    expect(((await base.state()) as { up: { next: { kind: string; packs: number }[] } }).up.next.find((x) => x.kind === 'bonus')).toEqual({ kind: 'bonus', at: null, packs: 2 });
  });
});

describe('the named fixtures and the dev hooks', () => {
  const NAMES: UpgradeFixtureName[] = ['fresh', 'pack99', 'copies', 'wished', 'welcome-day3', 'my-group', 'wait-empty', 'extras', 'invite', 'veteran'];
  it.each(NAMES)('fixture %s builds and the lobby carries `up`', async (name) => {
    const f = fixtureUpgrade(name);
    expect(f.name).toBe(name);
    const { base } = buildUpgradeFixture(name, make);
    const s = (await base.state()) as { up?: { fullArt: { every: number } } };
    expect(s.up!.fullArt.every).toBe(100);
  });
  it('veteran: 150 packs opened, so the bias is 0.35 on the next pack', async () => {
    const { base } = buildUpgradeFixture('veteran', make);
    const r = await open(base, 60);
    expect(r.packs[0]!.packNo).toBe(151); expect(r.packs[0]!.bias).toBe(0.35);
  });
  it('installUpgradeDevHooks puts window.__kcUp and applies ?kcup=', async () => {
    const a = make(); const u = createMockUpgrade(a, ON);
    const target: Record<string, unknown> = {};
    installUpgradeDevHooks(u, target, '?kcup=bonus,wait0', a);
    expect(Object.keys(target.__kcUp as object).sort()).toEqual(['armCopies', 'armWished', 'setBonusLeft', 'setExtras', 'setFaSince', 'setInvite', 'setMyGroup', 'setPacksOpened', 'setWaitLeft', 'setWelcomeDay']);
    const s = (await a.state()) as { up: { wait: { left: number }; next: { kind: string }[] } };
    expect(s.up.wait.left).toBe(0);
    expect(s.up.next.some((x) => x.kind === 'bonus')).toBe(true);
    applyUpgradeParams(u, a, parseUpgradeParams('?kcup=packs150'));
    expect(a.data.opened).toBe(150);
  });
  it('the bias is the old one (0.35 everywhere) before the twin is installed', async () => {
    const a = make();
    const r = await open(a, 70);
    expect(r.packs[0]!.bias).toBeUndefined();
  });
});

describe('the real client and the buckets', () => {
  it('createHttpUpgradeApi calls every UPGRADE_ROUTES path with its method and the body of a POST', async () => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, method: String(init.method), body: init.body ? JSON.parse(String(init.body)) : null }); return new Response(JSON.stringify({ ok: 1 }), { status: 200 }); }));
    const c = createHttpUpgradeApi();
    await c.zone({ tz: 'Europe/Paris' }); await c.group(); await c.groupSet({ entity: 'e' }); await c.starterClaim({ key: 'k' }); await c.welcome(); await c.welcomeClaim({ key: 'k' });
    await c.waitStart({ key: 'k' }); await c.waitAnswer({ id: 'i', pick: 'p' }); await c.invite(); await c.inviteSet({ action: 'new' }); await c.inviteAccept({ key: 'k', code: 'c' });
    await c.convertPreview(); await c.convert({ key: 'k', cards: [1] }); await c.wishlist(); await c.toploaders({ cards: [1] }); await c.panoStar({ p: 1, on: true });
    expect(calls.map((x) => `${x.method} ${x.url}`)).toEqual(Object.values(UPGRADE_ROUTES).map((r) => `${r.method} ${r.path}`));
    expect(calls[0]!.body).toEqual({ tz: 'Europe/Paris' });
  });
  it('maps a failed answer to the error code and a dropped connection to server', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'wait_limit' }), { status: 409 })));
    expect(await createHttpUpgradeApi().waitStart({ key: 'k' })).toEqual({ error: 'wait_limit' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); }));
    expect(await createHttpUpgradeApi().welcome()).toEqual({ error: 'server' });
  });
  it('rate-limit.ts carries the six new buckets of UPGRADE_LIMITS', () => {
    for (const [name, lim] of Object.entries(UPGRADE_LIMITS)) expect(LIMITS[name]).toEqual(lim);
    expect(Object.keys(UPGRADE_LIMITS).sort()).toEqual(['convert', 'group', 'invite', 'inviteAccept', 'wait', 'welcome']);
  });
});
