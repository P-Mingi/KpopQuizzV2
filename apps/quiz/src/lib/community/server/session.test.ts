import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';

import { useFakeCommunity } from './rpc';
import { staffGate, useTestSession, verifiedUser } from './session';

type D = ReturnType<typeof fakeDriver>;
let d: D;
beforeEach(async () => {
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
});
afterEach(() => {
  useFakeCommunity(null);
  useTestSession(null);
});

describe('staffGate: staff of a space of the site, at aal2', () => {
  const as = (k: string, aal: 'aal1' | 'aal2'): void => useTestSession(async () => ({ id: d.world.user[k]!, aal }));
  it('lets the owner, a space admin, a moderator and a probation moderator at aal2', async () => {
    for (const k of ['mingi', 'dawoon', 'lucie', 'teo']) {
      as(k, 'aal2');
      expect(await staffGate('kpop'), k).toEqual({ ok: true, userId: d.world.user[k] });
    }
  });
  it('refuses a fan, a guest, and staff at aal1', async () => {
    as('sol', 'aal2');
    expect(await staffGate('kpop')).toEqual({ ok: false, reason: 'not_staff' });
    useTestSession(async () => null);
    expect(await staffGate('kpop')).toEqual({ ok: false, reason: 'signed_out' });
    as('lucie', 'aal1');
    expect(await staffGate('kpop')).toEqual({ ok: false, reason: 'aal1' });
  });
  it('staff of the anime Lounge is not staff of a kpop-only reading by a plain moderator', async () => {
    as('kenji', 'aal2');
    expect((await staffGate('anime')).ok).toBe(true);
  });
  it('reads the session from the override', async () => {
    as('sol', 'aal1');
    expect(await verifiedUser()).toEqual({ id: d.world.user.sol, aal: 'aal1' });
  });
});
