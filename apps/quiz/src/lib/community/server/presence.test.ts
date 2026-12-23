// CM-2 (D5): the duty state the filters read, the safe fallback, the cache, and "I'm on duty".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';

import { useEngineRpc } from './engine-rpc';
import { COVERAGE_RETRY_MS, COVERAGE_TTL_MS, dutySet, readCoverage, resetCoverageCache, unstaffedNow, useCoverageReader } from './presence';
import { useFakeCommunity } from './rpc';

const STAFFED = { staffed: true, mode: 'presence', last_seen_at: '2026-12-23T10:00:00Z' };
const UNSTAFFED = { staffed: false, mode: 'presence', last_seen_at: null };
const NOON_PARIS = Date.parse('2026-12-14T12:00:00Z');
const NIGHT_PARIS = Date.parse('2026-12-14T02:00:00Z');

beforeEach(() => { useFakeCommunity(null); useCoverageReader(null); useEngineRpc(null); resetCoverageCache(); });
afterEach(() => { useFakeCommunity(null); useCoverageReader(null); useEngineRpc(null); resetCoverageCache(); vi.restoreAllMocks(); });

describe('unstaffedNow follows cm_coverage, not the clock of Paris', () => {
  it('a moderator on duty at 02:00 in Paris: not night', async () => {
    useCoverageReader(async () => STAFFED);
    expect(await unstaffedNow(NIGHT_PARIS)).toBe(false);
  });
  it('nobody on duty at noon in Paris: night', async () => {
    useCoverageReader(async () => UNSTAFFED);
    expect(await unstaffedNow(NOON_PARIS)).toBe(true);
  });
  it('an unreadable state is unstaffed, at any hour', async () => {
    for (const reader of [async () => { throw new Error('db down'); }, async () => null, async () => 'staffed', async () => ({ staffed: 'yes' })]) {
      useCoverageReader(reader);
      expect(await unstaffedNow(NOON_PARIS)).toBe(true);
      expect(await unstaffedNow(NIGHT_PARIS)).toBe(true);
    }
  });
  it('the real call goes through cm_coverage with the service role caller', async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    useEngineRpc(async (name, args) => { calls.push([name, args]); return STAFFED; });
    expect(await unstaffedNow(NIGHT_PARIS)).toBe(false);
    expect(calls).toEqual([['cm_coverage', {}]]);
  });
  it('without the AM04 function (not live) it is unstaffed too', async () => {
    useEngineRpc(async () => { throw Object.assign(new Error('missing'), { code: 'not_live' }); });
    expect(await unstaffedNow(NOON_PARIS)).toBe(true);
  });
});

describe('the cache', () => {
  it('reads once for 30 seconds, then again', async () => {
    let n = 0; let t = 1_000_000;
    useCoverageReader(async () => { n += 1; return STAFFED; });
    await readCoverage(() => t);
    t += COVERAGE_TTL_MS - 1;
    await readCoverage(() => t);
    expect(n).toBe(1);
    t += 2;
    await readCoverage(() => t);
    expect(n).toBe(2);
  });
  it('a failed read is retried after 10 seconds, not at every message, and is unstaffed meanwhile', async () => {
    let n = 0; let t = 5_000_000; let ok = false;
    useCoverageReader(async () => { n += 1; if (!ok) throw new Error('down'); return STAFFED; });
    expect(await readCoverage(() => t)).toBeNull();
    t += COVERAGE_RETRY_MS - 1;
    expect(await readCoverage(() => t)).toBeNull();
    expect(n).toBe(1);
    ok = true; t += 2;
    expect(await readCoverage(() => t)).toEqual(STAFFED);
    expect(n).toBe(2);
  });
});

describe('the fake store (tests and local development only)', () => {
  it('has no presence, so it keeps the old day window', async () => {
    const d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
    expect(await unstaffedNow(NOON_PARIS)).toBe(false);
    expect(await unstaffedNow(NIGHT_PARIS)).toBe(true);
  });
});

describe('dutySet', () => {
  it('calls cm_duty_set with the caller and returns the state', async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    useEngineRpc(async (name, args) => { calls.push([name, args]); return STAFFED; });
    expect(await dutySet('u-1', true)).toEqual(STAFFED);
    expect(await dutySet('u-1', false)).toEqual(STAFFED);
    expect(calls).toEqual([['cm_duty_set', { p_actor: 'u-1', p_on: true }], ['cm_duty_set', { p_actor: 'u-1', p_on: false }]]);
  });
  it('forgets the cached state, so the next read sees the change', async () => {
    let staffed = false; let n = 0;
    useEngineRpc(async (name) => { n += 1; return name === 'cm_duty_set' ? (staffed = true, STAFFED) : { ...UNSTAFFED, staffed }; });
    expect(await unstaffedNow(NOON_PARIS)).toBe(true);
    await dutySet('u-1', true);
    expect(await unstaffedNow(NOON_PARIS)).toBe(false);
    expect(n).toBe(3);
  });
  it('an unreadable answer is unstaffed, and a refusal of the database goes up', async () => {
    useEngineRpc(async () => 'nope');
    expect((await dutySet('u-1', true)).staffed).toBe(false);
    useEngineRpc(async () => { throw new Error('cm:forbidden'); });
    await expect(dutySet('u-1', true)).rejects.toThrow();
  });
});
