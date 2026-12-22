// AUTOMOD-1 piece 11: the daily job purges the decision log after cm_daily, and a failed purge never fails the day.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';

import { runDaily } from './crons';
import { useFakeCommunity } from './rpc';

type D = ReturnType<typeof fakeDriver>;
let d: D;
const row = (over: Record<string, unknown> = {}): Record<string, unknown> => ({ site_id: 'kpop', space_id: null, target_type: null, target_id: null, author_id: 'a0000000-0000-4000-8000-000000000001', surface: 'chat', verdict: 'block', effect: 'blocked', rules: [{ id: 'contact_email', version: 1, mode: 'on', category: 'contact' }], engine_version: 'am1-0', night: false, spans: [], legal_hold: false, ...over });

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
});
afterEach(() => { useFakeCommunity(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('community-daily and the decision log', () => {
  it('calls cm_automod_purge after cm_daily and reports how many rows went', async () => {
    const calls: string[] = [];
    const orig = d.store.rpc_cm_daily.bind(d.store);
    d.store.rpc_cm_daily = ((...a: Parameters<typeof orig>) => { calls.push('cm_daily'); return orig(...a); }) as typeof orig;
    const op = d.store.rpc_cm_automod_purge.bind(d.store);
    d.store.rpc_cm_automod_purge = ((...a: Parameters<typeof op>) => { calls.push('cm_automod_purge'); return op(...a); }) as typeof op;
    const r = await runDaily(new Date(d.store.now()));
    expect(calls).toEqual(['cm_daily', 'cm_automod_purge']);
    expect(r).toMatchObject({ ok: true, automod_purged: 0 });
  });

  it('purges rows older than 730 days except under legal hold', async () => {
    const svc = (): Promise<unknown> => d.call('service', 'cm_automod_log', { p_rows: [row(), row({ legal_hold: true })] });
    await svc();
    const old = new Date(d.store.now() - 731 * 86_400_000).toISOString();
    for (const x of d.store.automodDecisions) x.at = old;
    await svc();
    expect(d.store.automodDecisions).toHaveLength(4);
    const r = await runDaily(new Date(d.store.now()));
    expect(r.automod_purged).toBe(1);
    expect(d.store.automodDecisions).toHaveLength(3);
    expect(d.store.automodDecisions.filter((x) => x.legal_hold)).toHaveLength(2);
  });

  it('a failed purge is logged and the day still answers ok', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    d.store.rpc_cm_automod_purge = (() => { throw new Error('function does not exist'); }) as never;
    const r = await runDaily(new Date(d.store.now()));
    expect(r).toMatchObject({ ok: true, automod_purged: null });
    expect(err).toHaveBeenCalled();
  });

  it('flag off: nothing runs', async () => {
    vi.stubEnv('NET_COMMUNITY', '');
    expect(await runDaily()).toEqual({ ok: true, skipped: 'disabled' });
  });
});
