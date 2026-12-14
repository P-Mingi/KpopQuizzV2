// AUTOMOD-1 piece 10: the owner console routes for the rules (overview and mode switch).
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { RULES } from '../filters/rules';

import { adminDispatch } from './admin-handlers';
import { useFakeCommunity } from './rpc';

let d: ReturnType<typeof fakeDriver>;
const go = async (method: string, path: string, body?: unknown, who = 'mingi', headers: Record<string, string> = {}): Promise<{ status: number; body: any }> => {
  const req = new NextRequest(`http://localhost/api/admin/community/${path}`, { method, headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const r = await adminDispatch(method, req, path.split('/'), d.world.user[who]!);
  return { status: r.status, body: await r.json() };
};

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
});
afterEach(() => { useFakeCommunity(null); vi.unstubAllEnvs(); });

describe('rules overview and mode switch', () => {
  it('the overview lists the stored rules and the 7-day counts', async () => {
    const r = await go('GET', 'automod');
    expect(r.status).toBe(200);
    expect(Array.isArray(r.body.rules)).toBe(true);
    expect(Array.isArray(r.body.counts)).toBe(true);
  });

  it('switches a rule to shadow and back, and the overview shows it', async () => {
    const id = RULES[0]!.id;
    const a = await go('POST', 'automod/rules', { id, mode: 'shadow', note: 'watch first' });
    expect([a.status, a.body.rule]).toEqual([200, { id, mode: 'shadow', note: 'watch first', updated_at: expect.any(String) }]);
    expect((await go('GET', 'automod')).body.rules.find((x: { id: string }) => x.id === id)).toMatchObject({ mode: 'shadow' });
    expect((await go('POST', 'automod/rules', { id, mode: 'on' })).body.rule.mode).toBe('on');
  });

  it('refuses an unknown rule, a bad mode and a body of another shape', async () => {
    expect((await go('POST', 'automod/rules', { id: 'not_a_rule', mode: 'off' })).status).toBe(400);
    expect((await go('POST', 'automod/rules', { id: RULES[0]!.id, mode: 'maybe' })).status).toBe(400);
    expect((await go('POST', 'automod/rules', { id: RULES[0]!.id, mode: 'on', extra: 1 })).status).toBe(400);
  });

  it('a write from another origin is refused and a fan who is not staff cannot switch a rule', async () => {
    expect((await go('POST', 'automod/rules', { id: RULES[0]!.id, mode: 'off' }, 'mingi', { origin: 'https://evil.example' })).status).toBe(403);
    const r = await go('POST', 'automod/rules', { id: RULES[0]!.id, mode: 'off' }, 'sol');
    expect(r.status).toBeGreaterThanOrEqual(403);
    expect((await go('GET', 'automod', undefined, 'sol')).status).toBeGreaterThanOrEqual(403);
  });
});
