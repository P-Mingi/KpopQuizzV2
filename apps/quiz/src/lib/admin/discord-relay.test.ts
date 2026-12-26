// AD-7 bis: the relay of the test button refuses a missing key, a bad or old signature, sends once a minute, and writes no secret.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({ claim: 'claimed' as 'claimed' | 'taken' | 'unavailable' }));
vi.mock('@/lib/admin/cron-lock', () => ({ claimRun: async () => state.claim, finishRun: async () => {} }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));
vi.mock('@/lib/site/cron', () => ({ cronForSite: () => null }));

import * as relayRoute from '@/app/api/discord-test-relay/route';
import { POST } from '@/app/api/discord-test-relay/route';
import { useDiscord } from '@/lib/community/server/discord';

import { askRelay, signRelay, verifyRelay } from './discord-relay';

const KEY = 'test-only-relay-key-0123456789';
const HOOK = 'https://discord.com/api/webhooks/123456789012345678/DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD';
const sent: string[] = [];
const net = async (_url: string, init: { body: string }) => { sent.push(init.body); return { status: 204, headers: { get: () => null } }; };

const call = async (body: unknown): Promise<[number, string]> => {
  const res = await POST(new NextRequest('https://kpop.example.test/api/discord-test-relay', { method: 'POST', body: JSON.stringify(body) }));
  return [res.status, ((await res.json()) as { outcome: string }).outcome];
};
const signed = (ts = Date.now(), key = KEY) => ({ channel: 'partners', ts, sig: signRelay(key, 'partners', ts) });

beforeEach(() => {
  sent.length = 0;
  state.claim = 'claimed';
  vi.stubEnv('ADMIN_RELAY_SECRET', KEY);
  useDiscord({ fetch: net as never, env: { DISCORD_PARTNERS_WEBHOOK_URL: HOOK } });
});
afterEach(() => { useDiscord(null); vi.unstubAllEnvs(); });

describe('the signature', () => {
  it('holds for five minutes, for its own room and key only', () => {
    const now = 1_800_000_000_000;
    expect(verifyRelay(KEY, signed(now), now + 299_000)).toBe('partners');
    expect(verifyRelay(KEY, signed(now), now + 301_000)).toBeNull();
    expect(verifyRelay(KEY, signed(now), now - 301_000)).toBeNull();
    expect(verifyRelay(KEY, { ...signed(now), channel: 'urgent' }, now)).toBeNull();
    expect(verifyRelay(KEY, signed(now, 'another-relay-key-0123456789'), now)).toBeNull();
    for (const bad of [null, {}, { channel: 'partners', ts: now, sig: 'x' }, { channel: 'other', ts: now, sig: 'x' }]) expect(verifyRelay(KEY, bad, now)).toBeNull();
  });
});

describe('the route', () => {
  it('sends a fixed test text to the room', async () => {
    expect(await call(signed())).toEqual([200, 'sent']);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Partenaires');
    expect(sent[0]).not.toContain(KEY);
  });

  it('refuses a missing key, a bad signature and an old one, and sends nothing', async () => {
    expect(await call({ channel: 'partners', ts: Date.now(), sig: 'f'.repeat(64) })).toEqual([401, 'refused']);
    expect(await call(signed(Date.now() - 600_000))).toEqual([401, 'refused']);
    vi.stubEnv('ADMIN_RELAY_SECRET', '');
    expect(await call(signed())).toEqual([503, 'relay_not_configured']);
    expect(sent).toHaveLength(0);
  });

  it('a room without a webhook is not configured; a second test in the minute waits', async () => {
    const ts = Date.now();
    expect(await call({ channel: 'urgent', ts, sig: signRelay(KEY, 'urgent', ts) })).toEqual([200, 'not_configured']);
    state.claim = 'taken';
    expect(await call(signed())).toEqual([200, 'too_soon']);
    expect(sent).toHaveLength(0);
  });
});

describe('askRelay', () => {
  it('says "non configuré" without the key and never calls out', async () => {
    const send = vi.fn();
    expect(await askRelay('urgent', {}, send as never)).toBe('relay_not_configured');
    expect(send).not.toHaveBeenCalled();
  });
  it('posts a signature the other side accepts, to kpopquiz, and survives a failure', async () => {
    const send = vi.fn(async (_url: string, _init: { body: string }) => new Response(JSON.stringify({ outcome: 'sent' })));
    expect(await askRelay('daily', { ADMIN_RELAY_SECRET: KEY, VERCEL_ENV: 'production' }, send as never)).toBe('sent');
    const [url, init] = send.mock.calls[0]!;
    expect(url).toMatch(/\/api\/discord-test-relay$/);
    expect(verifyRelay(KEY, JSON.parse(init.body))).toBe('daily');
    expect(init.body).not.toContain(KEY);
    expect(await askRelay('daily', { ADMIN_RELAY_SECRET: KEY }, (async () => { throw new Error('down'); }) as never)).toBe('unavailable');
  });
});

describe('the relay answers nothing but POST', () => {
  it.each(['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const)('%s is the admin 404, never stored or indexed', async (method) => {
    const res = relayRoute[method]();
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(await res.json()).toEqual({ error: 'Not found.', code: 'not_found' });
  });
});
