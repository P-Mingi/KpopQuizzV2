// MOD12: a fan of 13 or 14 can report through the route; a fan under 13 cannot. The band is the fake store's, set at onboarding.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { canReport } from '@/components/community/cm/safety/report-model';

import { fakeDriver, seedWorld } from '../contract-cases';

import { postReport } from './handlers';
import { useFakeCommunity } from './rpc';
import { useTeamChecker, useTestSession } from './session';

let d: ReturnType<typeof fakeDriver>;
let me: { id: string; aal: 'aal1' | 'aal2' } | null = null;
const req = (body: unknown): NextRequest => new NextRequest('http://localhost/api/community/reports', { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify(body) });

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  useTestSession(async () => me);
});
afterEach(() => { useFakeCommunity(null); useTestSession(null); useTeamChecker(null); vi.unstubAllEnvs(); });

describe('MOD12 on the route', () => {
  it('a fan of 13 reports and the report is filed', async () => {
    me = { id: d.world.user.bean!, aal: 'aal1' };
    expect(d.store.cmProfiles.get(d.world.user.bean!)?.age_band).toBe('13_14');
    const r = await postReport(req({ target_type: 'member', target_id: d.world.user.sol!, reason: 'spam', space: d.world.space.stay }));
    expect([r.status, (await r.json()).ok]).toEqual([200, true]);
    expect(d.store.reports.at(-1)).toMatchObject({ reporter_id: d.world.user.bean, reason: 'spam' });
  });

  it('a fan under 13 is refused with 403 under_age and nothing is filed', async () => {
    await d.call('service', 'cm_onboard', { p_actor: d.world.user.tiny, p_birth_ym: '2018-02-01', p_rules_version: 1 });
    const before = d.store.reports.length;
    me = { id: d.world.user.tiny!, aal: 'aal1' };
    const r = await postReport(req({ target_type: 'member', target_id: d.world.user.sol!, reason: 'spam', space: d.world.space.stay }));
    expect([r.status, (await r.json()).error]).toEqual([403, 'under_age']);
    expect(d.store.reports.length).toBe(before);
  });
});

describe('MOD12 in the interface', () => {
  it('the report button stays for none, under_15 and guests, and goes for under_13', () => {
    expect(canReport('none')).toBe(true);
    expect(canReport('under_15')).toBe(true);
    expect(canReport(null)).toBe(true);
    expect(canReport(undefined)).toBe(true);
    expect(canReport('under_13')).toBe(false);
  });
});
