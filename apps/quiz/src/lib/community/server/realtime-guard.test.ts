// CM-7: the Realtime quota guard. The limits come from the environment (bad values fall back), near the line new subscriptions stop and optional
// messages go first, at the cap every message goes except the safety ones, the windows roll, sendAll goes through the guard, and the ticket route answers it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RT_DEFAULTS, RealtimeGuard, rtLimits, useRealtimeGuard } from './realtime-guard';
import { realtimeGuard } from './realtime-guard';
import { route } from './route';
import { ticketHandler, useOnboardedReader } from './realtime-ticket';
import { msgNew, msgReactions, msgRemoved, sendAll, useBroadcaster } from './send';

import type { NextRequest } from 'next/server';
import type { CmMessageOut } from '../contract.types';
import type { BroadcastMessage } from './send';
import type { VerifiedUser } from './session';

const ev = (event: string): Pick<BroadcastMessage, 'event'> => ({ event } as never);
const tiny = { sendsPerMinute: 10, sendsPerDay: 100, opensPerMinute: 3, opensPerUserPerMinute: 2, nearPercent: 50 };

describe('rtLimits', () => {
  it('the defaults are conservative and used when nothing is set', () => {
    expect(rtLimits({})).toEqual(RT_DEFAULTS);
    expect(RT_DEFAULTS.sendsPerDay).toBeLessThanOrEqual(30_000);
  });
  it('reads the four environment names', () => {
    expect(rtLimits({ COMMUNITY_RT_SENDS_PER_MINUTE: '50', COMMUNITY_RT_SENDS_PER_DAY: '9000', COMMUNITY_RT_OPENS_PER_MINUTE: '7', COMMUNITY_RT_NEAR_PERCENT: '60' })).toEqual({ sendsPerMinute: 50, sendsPerDay: 9000, opensPerMinute: 7, opensPerUserPerMinute: 4, nearPercent: 60 });
  });
  it('a bad, zero, negative, decimal or too big value falls back to the default', () => {
    for (const bad of ['', 'abc', '0', '-5', '1.5', '1e3', '99999999999', ' ']) {
      expect(rtLimits({ COMMUNITY_RT_SENDS_PER_MINUTE: bad, COMMUNITY_RT_NEAR_PERCENT: bad }).sendsPerMinute).toBe(RT_DEFAULTS.sendsPerMinute);
    }
    expect(rtLimits({ COMMUNITY_RT_NEAR_PERCENT: '100' }).nearPercent).toBe(RT_DEFAULTS.nearPercent);
  });
});

describe('RealtimeGuard', () => {
  let t = Date.UTC(2026, 11, 24, 12, 0, 0);
  const guard = (): RealtimeGuard => new RealtimeGuard(() => tiny, () => t);
  beforeEach(() => { t = Date.UTC(2026, 11, 24, 12, 0, 0); });

  it('under the near line everything goes and a subscription is allowed', () => {
    const g = guard();
    expect(g.admitSends([ev('m'), ev('r'), ev('dm_typing')]).length).toBe(3);
    expect(g.admitOpen('a').open).toBe(true);
    expect(g.state().level).toBe('ok');
  });

  it('near the line (50 percent of the minute cap) new subscriptions stop and the optional messages go first', () => {
    const g = guard();
    expect(g.admitSends(Array.from({ length: 5 }, () => ev('m'))).length).toBe(5);
    expect(g.state().level).toBe('near');
    const open = g.admitOpen('a');
    expect(open.open).toBe(false);
    expect(open.retry_after_s).toBeGreaterThanOrEqual(1);
    expect(open.retry_after_s).toBeLessThanOrEqual(60);
    const out = g.admitSends([ev('dm_typing'), ev('dm_seen'), ev('r'), ev('m'), ev('n')]);
    expect(out.map((m) => m.event)).toEqual(['m', 'n']);
    expect(g.state().dropped).toBe(3);
  });

  it('at the cap every message goes except a kick, a removal, a room state and a gif removal', () => {
    const g = guard();
    g.admitSends(Array.from({ length: 10 }, () => ev('m')));
    expect(g.state().level).toBe('full');
    const out = g.admitSends([ev('m'), ev('e'), ev('n'), ev('dm'), ev('k'), ev('d'), ev('s'), ev('gif_removed')]);
    expect(out.map((m) => m.event)).toEqual(['k', 'd', 's', 'gif_removed']);
  });

  it('a batch is cut in the middle when it crosses the cap', () => {
    const g = guard();
    const out = g.admitSends(Array.from({ length: 15 }, () => ev('m')));
    expect(out.length).toBe(10);
  });

  it('the minute window rolls: sends and opens start again', () => {
    const g = guard();
    g.admitSends(Array.from({ length: 10 }, () => ev('m')));
    expect(g.admitOpen('a').open).toBe(false);
    t += 60_000;
    expect(g.state()).toMatchObject({ level: 'ok', minute: 0, opens: 0 });
    expect(g.admitOpen('a').open).toBe(true);
  });

  it('the instance total of opens refuses the 4th fan of a minute but never moves the send level', () => {
    const g = guard();
    expect(['a', 'b', 'c', 'd'].map((u) => g.admitOpen(u).open)).toEqual([true, true, true, false]);
    expect(g.state()).toMatchObject({ level: 'ok', refused: 1, opens: 3 });
    expect(g.admitSends([ev('r')]).length).toBe(1);
  });

  it('one fan hammering the ticket is cut at their own cap, does not change another fan\'s ticket, the opens total or the send level', () => {
    const g = guard();
    const hammer = Array.from({ length: 40 }, () => g.admitOpen('hammer').open);
    expect(hammer.filter(Boolean).length).toBe(2);
    expect(g.state()).toMatchObject({ level: 'ok', opens: 2, refused: 38 });
    expect(g.admitOpen('other').open).toBe(true);
    expect(g.admitSends([ev('dm_typing'), ev('r')]).length).toBe(2);
    t += 60_000;
    expect(g.admitOpen('hammer').open).toBe(true);
  });

  it('the per fan table is bounded: it never grows past its limit, a new fan past it is refused to polling', () => {
    const g = new RealtimeGuard(() => ({ ...tiny, opensPerMinute: 1_000_000 }), () => t);
    for (let i = 0; i < 50_000; i++) g.admitOpen(`u${i}`);
    expect(g.admitOpen('new-one').open).toBe(false);
    expect(g.admitOpen('u1').open).toBe(true);
  });

  it('the day cap stops the broadcasts after the minutes roll, and the next UTC day starts again', () => {
    const g = guard();
    let sent = 0;
    for (let i = 0; i < 12; i++) { sent += g.admitSends(Array.from({ length: 10 }, () => ev('m'))).length; t += 60_000; }
    expect(sent).toBe(100);
    expect(g.state().level).toBe('full');
    t = Date.UTC(2026, 11, 25, 0, 5, 0);
    expect(g.state().level).toBe('ok');
  });
});

const ME = '11111111-1111-4111-8111-111111111111';
const user = (id: string): VerifiedUser => ({ id, aal: 'aal1' } as VerifiedUser);
const make = (u: VerifiedUser | null) => route({ auth: 'user', site: 'kpop', env: {} as never, getUser: async () => u }, ticketHandler);
const req = (init: RequestInit = {}): NextRequest => new Request('https://kpopquiz.org/api/community/realtime', { method: 'GET', ...init }) as unknown as NextRequest;
const msg = { id: 1, channel_id: 5, seq: 1, status: 'visible', body: 'hi' } as unknown as CmMessageOut;

describe('sendAll and the ticket route', () => {
  beforeEach(() => { process.env.NET_COMMUNITY = '1'; useOnboardedReader(async () => true); useRealtimeGuard(new RealtimeGuard(() => ({ ...tiny, sendsPerMinute: 4 }))); });
  afterEach(() => { useOnboardedReader(null); delete process.env.NET_COMMUNITY; useBroadcaster(null); useRealtimeGuard(null); });

  it('sendAll sends what the guard lets through, counts what it held back, and never reports a failure for it', async () => {
    const sent: string[] = [];
    useBroadcaster(async (m) => { sent.push(...m.map((x) => String(x.event))); return true; });
    expect(await sendAll(Array.from({ length: 4 }, () => msgNew(msg)))).toBe(true);
    expect(await sendAll([msgNew(msg), msgReactions(5, 1, {} as never)])).toBe(true);
    expect(sent).toEqual(['m', 'm', 'm', 'm']);
    expect(await sendAll([msgRemoved(5, 1, 'hidden')])).toBe(true);
    expect(sent.at(-1)).toBe('d');
    expect(realtimeGuard().state().dropped).toBe(2);
  });

  it('a non onboarded account (or a failed read) is refused and never consumes the instance cap', async () => {
    useRealtimeGuard(new RealtimeGuard(() => ({ ...tiny, opensPerMinute: 1, sendsPerMinute: 100, sendsPerDay: 1000 })));
    useOnboardedReader(async (id) => id === ME);
    for (let i = 0; i < 10; i++) {
      const r = await make(user('22222222-2222-4222-8222-222222222222'))(req());
      expect(await r.json()).toMatchObject({ open: false });
    }
    useOnboardedReader(async () => { throw new Error('down'); });
    expect(await (await make(user(ME))(req())).json()).toMatchObject({ open: false });
    expect(realtimeGuard().state()).toMatchObject({ opens: 0, refused: 0, level: 'ok' });
    useOnboardedReader(async (id) => id === ME);
    expect(await (await make(user(ME))(req())).json()).toMatchObject({ open: true });
  });

  it('kq-security: a fan calling the ticket again and again is cut before the database read, and another fan still gets a ticket', async () => {
    useRealtimeGuard(new RealtimeGuard(() => ({ ...tiny, opensPerMinute: 100, sendsPerMinute: 100, sendsPerDay: 1000 })));
    const cap = realtimeGuard()['limits']().opensPerUserPerMinute * 3;
    let reads = 0;
    useOnboardedReader(async (id) => { reads += 1; return id === ME; });
    const other = '22222222-2222-4222-8222-222222222222';
    for (let i = 0; i < cap + 20; i++) expect(await (await make(user(other))(req())).json()).toMatchObject({ open: false });
    expect(reads).toBe(cap);
    expect(await (await make(user(ME))(req())).json()).toMatchObject({ open: true });
    expect(reads).toBe(cap + 1);
  });

  it('flag off is a 404, no session is a 401, a foreign Origin is a 403', async () => {
    delete process.env.NET_COMMUNITY;
    expect((await make(user(ME))(req())).status).toBe(404);
    process.env.NET_COMMUNITY = '1';
    expect((await make(null)(req())).status).toBe(401);
    expect((await make(user(ME))(req({ headers: { origin: 'https://evil.example' } }))).status).toBe(403);
  });

  it('answers open true, then open false with the seconds to wait once the line is reached, no-store', async () => {
    const ok = await make(user(ME))(req());
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toBe('no-store');
    expect(await ok.json()).toEqual({ open: true, retry_after_s: 0 });
    useBroadcaster(async () => true);
    await sendAll(Array.from({ length: 4 }, () => msgNew(msg)));
    const refused = await (await make(user(ME))(req())).json();
    expect(refused.open).toBe(false);
    expect(refused.retry_after_s).toBeGreaterThanOrEqual(1);
  });
});
