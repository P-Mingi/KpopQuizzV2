// CM-2 (AM04 on the app side): p_channel and the effects of cm_filter_hit (D2, D3), the alerts of cm_send, "I'm on duty" (D5), the hourly sweep, the brigade alert.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { CmError, topicChannel } from '../types';

import { chatWorld, ctx, freshNonce, post } from './chat-test-support';
import { messagesPost } from './chat-handlers';
import { runSweep } from './crons';
import { p0AlertMail, useMailPort } from './email';
import { useEngineRpc } from './engine-rpc';
import { getDuty, postDuty } from './handlers';
import { recordHit } from './guard';
import { useEffectSink } from './notify';
import { resetCoverageCache, useCoverageReader } from './presence';
import { useFakeCommunity } from './rpc';
import { useTestSession } from './session';

import type { Mail } from './email';
import type { ChatWorld } from './chat-test-support';
import type { CmEffects } from '../contract.types';

const U = 'https://kpopquiz.org/api/community';
const sent: Array<{ to: string; mail: Mail }> = [];
const mail = (): void => useMailPort({ emailOf: async () => null, staffEmails: async () => ['owner@example.test'], send: async (to, m) => { sent.push({ to, mail: m }); return true; } });
const subjects = (): string[] => sent.map((s) => s.mail.subject);

afterEach(() => { useEngineRpc(null); useCoverageReader(null); resetCoverageCache(); useMailPort(null); useEffectSink(null); useTestSession(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('chat: a refusal tells the database which room, and sends what comes back (D2, D3)', () => {
  let w: ChatWorld;
  beforeEach(async () => { sent.length = 0; w = await chatWorld(); mail(); });
  afterEach(() => w.done());

  const sendText = async (body: string): Promise<{ status: number; json: Record<string, any> }> => {
    w.as('hanbyul');
    const channel = w.d.world.channel.stay_general;
    const r = await messagesPost(post(`${U}/channels/${channel}/messages`, { kind: 'text', client_nonce: freshNonce(), body }), ctx({ id: String(channel) }));
    return { status: r.status, json: await r.json() };
  };

  it('a refusal in a room of a space the author is not in sends no p_channel (no lock by strangers)', async () => {
    const seen: Array<Record<string, unknown>> = [];
    const orig = w.store.rpc_cm_filter_hit.bind(w.store);
    w.store.rpc_cm_filter_hit = ((a: Parameters<typeof orig>[0]) => { seen.push(a as never); return orig(a); }) as typeof orig;
    w.as('hanbyul');
    const channel = w.d.world.channel.anime_general;
    const r = await messagesPost(post(`${U}/channels/${channel}/messages`, { kind: 'text', client_nonce: freshNonce(), body: 'add me on insta, same name' }), ctx({ id: String(channel) }));
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(seen).toHaveLength(1);
    for (const a of seen) { expect(a).not.toHaveProperty('p_channel'); expect(a.p_space ?? null).toBeNull(); }
  });
  it('recordHit drops the room when no space comes with it', async () => {
    const calls: Array<Record<string, unknown>> = [];
    const { recordHit: chatHit } = await import('./chat-http');
    useFakeCommunity(null);
    const spy = vi.spyOn(await import('./rpc'), 'cmService').mockReturnValue({ call: async (_n: string, a: Record<string, unknown>) => { calls.push(a); return { hits_24h: 1, flagged: false }; } } as never);
    await chatHit('u-1', 'contact', 'chat', null, 7);
    await chatHit('u-1', 'contact', 'chat', 3, 7);
    expect(calls[0]).not.toHaveProperty('p_channel');
    expect(calls[1]).toMatchObject({ p_channel: 7, p_space: 3 });
    spy.mockRestore();
  });
  it('passes p_channel, and mails the raid alert and tells the room', async () => {
    const stay = w.d.world.space.stay; const channel = w.d.world.channel.stay_general;
    const seen: Array<Record<string, unknown>> = [];
    const orig = w.store.rpc_cm_filter_hit.bind(w.store);
    w.store.rpc_cm_filter_hit = ((a: Parameters<typeof orig>[0]) => {
      seen.push(a as never);
      const fx: CmEffects = { alerts: [{ kind: 'lockdown', space_id: stay, ref: `R3:${channel}` }], room_state: [{ channel_id: channel }] };
      return { ...orig(a), effects: fx };
    }) as typeof orig;
    const r = await sendText('add me on insta, same name');
    expect([r.status, r.json.error]).toEqual([422, 'contact_blocked']);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ p_channel: channel, p_space: stay, p_category: 'contact', p_channel_kind: 'chat' });
    expect(subjects().some((s) => s.startsWith('Room lockdown'))).toBe(true);
    // the room is told its state changed: a broadcast on the topic of that room
    expect(w.sent.some((m) => m.event === 's' && m.topic === topicChannel(channel))).toBe(true);
  });

  it('an answer without effects (before AM04) changes nothing', async () => {
    const r = await sendText('add me on insta, same name');
    expect(r.status).toBe(422);
    expect(sent).toEqual([]);
  });

  it('a failing cm_filter_hit never changes what the fan is told', async () => {
    w.store.rpc_cm_filter_hit = (() => { throw new Error('boom'); }) as never;
    const r = await sendText('add me on insta, same name');
    expect([r.status, r.json.error]).toEqual([422, 'contact_blocked']);
  });

  it('the alerts of a stored message (cm_send) are mailed too', async () => {
    const stay = w.d.world.space.stay; const channel = w.d.world.channel.stay_general;
    const orig = w.store.rpc_cm_send.bind(w.store);
    w.store.rpc_cm_send = ((a: Parameters<typeof orig>[0]) => {
      const out = orig(a);
      return { ...out, effects: { ...(out.effects ?? {}), alerts: [{ kind: 'raid', space_id: stay, ref: `R2:${channel}` }] } };
    }) as typeof orig;
    const r = await sendText('what a stage that was');
    expect(r.status).toBe(200);
    expect(subjects().some((s) => s.startsWith('Raid guard'))).toBe(true);
  });

});

describe('posts and comments: the effects of a refusal are sent too (guard.recordHit)', () => {
  it('applies what cm_filter_hit returns and still swallows a failure', async () => {
    const seen: CmEffects[] = [];
    useEffectSink({ roomState: () => void seen.push({ room_state: [] }) });
    const effects: CmEffects = { room_state: [{ channel_id: 1 }] };
    await recordHit({ call: async () => ({ hits_24h: 1, flagged: false, effects }) } as never, 'u-1', { kind: 'block', error: 'blocked_term', message: null, spans: [], care: false, category: 'abuse' }, 'board', 5);
    expect(seen).toHaveLength(1);
    await expect(recordHit({ call: async () => { throw new Error('down'); } } as never, 'u-1', { kind: 'block', error: 'blocked_term', message: null, spans: [], care: false, category: 'abuse' }, 'board', 5)).resolves.toBeUndefined();
  });
});

describe('the brigade alert', () => {
  it('has its own subject and goes to the staff like the others', () => {
    const m = p0AlertMail({ kind: 'brigade', space_name: 'STAY space', ref: 'brigade:message:9' }, 'https://kpopquiz.org', 'KpopQuiz');
    expect(m.subject).toBe('Possible brigade in STAY space on KpopQuiz');
    expect(m.text).not.toContain('brigade:message:9');
  });
});

describe('I\'m on duty (D5): the routes', () => {
  let d: ReturnType<typeof fakeDriver>;
  let me: { id: string; aal: 'aal1' | 'aal2' } | null = null;
  const as = (k: string, aal: 'aal1' | 'aal2' = 'aal2'): void => { me = { id: d.world.user[k]!, aal }; };
  const req = (method: string, body?: unknown, headers: Record<string, string> = {}): NextRequest => new NextRequest('http://localhost/api/community/mod/duty', {
    method, headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const calls: Array<[string, Record<string, unknown>]> = [];
  beforeEach(async () => {
    vi.stubEnv('NET_COMMUNITY', '1');
    d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
    useTestSession(async () => me);
    calls.length = 0;
    me = null;
    useEngineRpc(async (name, args) => { calls.push([name, args]); return { staffed: true, mode: 'presence', last_seen_at: '2026-12-23T10:00:00Z' }; });
    useCoverageReader(async () => ({ staffed: true, mode: 'presence', last_seen_at: '2026-12-23T10:00:00Z' }));
  });
  afterEach(() => useFakeCommunity(null));

  it('a moderator at aal2 turns it on and off, for themselves only', async () => {
    as('lucie');
    const on = await postDuty(req('POST', { on: true }));
    expect([on.status, await on.json()]).toEqual([200, { staffed: true, last_seen_at: '2026-12-23T10:00:00Z' }]);
    await postDuty(req('POST', { on: false }));
    expect(calls).toEqual([['cm_duty_set', { p_actor: d.world.user.lucie, p_on: true }], ['cm_duty_set', { p_actor: d.world.user.lucie, p_on: false }]]);
  });
  it('reads the state', async () => {
    as('lucie');
    const r = await getDuty(req('GET'));
    expect([r.status, await r.json()]).toEqual([200, { staffed: true, last_seen_at: '2026-12-23T10:00:00Z' }]);
  });
  it('a fan, a guest and a moderator at aal1 get 404 and nothing is called', async () => {
    for (const w of [() => as('sol'), () => { me = null; }, () => as('lucie', 'aal1')]) {
      w();
      expect((await postDuty(req('POST', { on: true }))).status).toBe(404);
      expect((await getDuty(req('GET'))).status).toBe(404);
    }
    expect(calls).toEqual([]);
  });
  it('refuses a foreign Origin, a bad shape and an extra key, before any call', async () => {
    as('lucie');
    expect((await postDuty(req('POST', { on: true }, { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await postDuty(req('POST', { on: 'yes' }))).status).toBe(400);
    expect((await postDuty(req('POST', { on: true, user: 'x' }))).status).toBe(400);
    expect((await postDuty(req('POST', {}))).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it('the flag off: 404 and nothing is called', async () => {
    vi.stubEnv('NET_COMMUNITY', '');
    as('lucie');
    expect((await postDuty(req('POST', { on: true }))).status).toBe(404);
    expect(calls).toEqual([]);
  });
  it('the database refusing a caller who is not staff is a clean error, never a stack', async () => {
    useEngineRpc(async () => { throw new CmError('forbidden', { reason: 'not_staff' }); });
    as('lucie');
    const r = await postDuty(req('POST', { on: true }));
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ error: 'forbidden' });
  });
});

describe('the hourly sweep (held messages)', () => {
  beforeEach(async () => {
    vi.stubEnv('NET_COMMUNITY', '1');
    const d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
  });
  afterEach(() => useFakeCommunity(null));

  it('flag off: nothing is called', async () => {
    vi.stubEnv('NET_COMMUNITY', '');
    const calls: string[] = [];
    useEngineRpc(async (n) => { calls.push(n); return {}; });
    expect(await runSweep()).toEqual({ ok: true, skipped: 'disabled' });
    expect(calls).toEqual([]);
  });
  it('calls cm_automod_sweep, tells the rooms what expired and reports the count', async () => {
    const removed: string[] = [];
    useEffectSink({ removed: (x) => void removed.push(...x.map((i) => `${i.channel_id}:${i.id}:${i.status}`)) });
    const calls: Array<[string, Record<string, unknown>]> = [];
    useEngineRpc(async (n, a) => { calls.push([n, a]); return { expired: 2, effects: { removed: [{ channel_id: 7, id: 11, status: 'deleted' }, { channel_id: 7, id: 12, status: 'deleted' }] } }; });
    expect(await runSweep()).toEqual({ ok: true, expired: 2 });
    expect(calls).toEqual([['cm_automod_sweep', {}]]);
    expect(removed).toEqual(['7:11:deleted', '7:12:deleted']);
  });
  it('a malformed answer counts zero and sends nothing', async () => {
    useEngineRpc(async () => 'ok');
    expect(await runSweep()).toEqual({ ok: true, expired: 0 });
  });
  it('AM04 not applied (not_live) is a skip, any other failure is thrown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useEngineRpc(async () => { throw new CmError('not_live'); });
    expect(await runSweep()).toEqual({ ok: true, skipped: 'not_live' });
    useEngineRpc(async () => { throw new CmError('internal'); });
    await expect(runSweep()).rejects.toThrow();
  });
});

describe('the sweep route', () => {
  it('answers 401 without the cron secret and never reaches the database', async () => {
    const calls: string[] = [];
    useEngineRpc(async (n) => { calls.push(n); return {}; });
    vi.stubEnv('CRON_SECRET', 'a-secret-for-the-test');
    vi.stubEnv('NET_COMMUNITY', '1');
    const { GET } = await import('@/app/api/cron/community-sweep/route');
    const url = 'https://kpopquiz.org/api/cron/community-sweep';
    expect((await GET(new NextRequest(url))).status).toBe(401);
    expect((await GET(new NextRequest(url, { headers: { authorization: 'Bearer wrong' } }))).status).toBe(401);
    expect(calls).toEqual([]);
  });
  it('with the secret and the flag off it answers disabled and calls nothing; with no secret set it is closed', async () => {
    const calls: string[] = [];
    useEngineRpc(async (n) => { calls.push(n); return {}; });
    vi.stubEnv('CRON_SECRET', 'a-secret-for-the-test');
    vi.stubEnv('NET_COMMUNITY', '');
    const { GET } = await import('@/app/api/cron/community-sweep/route');
    const url = 'https://kpopquiz.org/api/cron/community-sweep';
    const ok = await GET(new NextRequest(url, { headers: { authorization: 'Bearer a-secret-for-the-test' } }));
    expect([ok.status, await ok.json()]).toEqual([200, { ok: true, skipped: 'disabled' }]);
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(new NextRequest(url, { headers: { authorization: 'Bearer ' } }))).status).toBe(401);
    expect(calls).toEqual([]);
  });
});
