// LOT-F F5x: the age of the RECIPIENT is read with the service role, never with the author's session (cm_profiles_select_own only lets a user read their own row).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ rows: new Map<string, string>(), serviceCalls: 0, sessionCalls: 0, fail: false }));

vi.mock('@/lib/supabase/server', () => {
  // the author's session: RLS shows only the author's own row, so any other user gives no row
  const sessionDb = {
    from: () => ({ select: () => ({ eq: (_c: string, id: string) => ({ limit: async () => { h.sessionCalls++; return { data: id === 'author' && h.rows.has('author') ? [{ age_band: h.rows.get('author') }] : [], error: null }; } }) }) }),
  };
  const serviceDb = {
    from: () => ({ select: () => ({ eq: (_c: string, id: string) => ({ limit: async () => { h.serviceCalls++; return h.fail ? { data: null, error: { message: 'down' } } : { data: h.rows.has(id) ? [{ age_band: h.rows.get(id) }] : [], error: null }; } }) }) }),
  };
  return { createServerClient: async () => sessionDb, createServiceRoleClient: () => serviceDb };
});

import { ageContextFor, dmAgeKind, publicAgeKind } from './age-context';
import { useOtherAgeBandReader } from './age-other';

beforeEach(() => { h.rows.clear(); h.serviceCalls = 0; h.sessionCalls = 0; h.fail = false; useOtherAgeBandReader(null); });
afterEach(() => { useOtherAgeBandReader(null); });

describe('the recipient read does not depend on the author session', () => {
  it('a minor recipient is seen as minor even though the author session returns no row for others', async () => {
    h.rows.set('author', '18p'); h.rows.set('kid', '13_14'); h.rows.set('grown', '18p');
    expect(await publicAgeKind('kid')).toBe('minor');
    expect(await publicAgeKind('grown')).toBe('adult');
    const got = await ageContextFor('author', 'kid');
    expect(got).toEqual({ recipient: 'minor', author: 'adult' });
    expect(h.sessionCalls).toBe(0);
    expect(h.serviceCalls).toBeGreaterThan(0);
  });
  it('fails closed: unreadable or no profile is unknown (undefined public, unknown in a DM)', async () => {
    h.rows.set('kid', '15_17');
    h.fail = true;
    expect(await publicAgeKind('kid')).toBeUndefined();
    expect(await dmAgeKind('kid')).toBe('unknown');
    h.fail = false;
    expect(await publicAgeKind('ghost')).toBeUndefined();
    expect(await dmAgeKind('ghost')).toBe('unknown');
  });
  it('only the coarse kind comes out, never the band', async () => {
    h.rows.set('kid', '15_17');
    const ctx = await ageContextFor('author', 'kid');
    expect(JSON.stringify(ctx)).not.toMatch(/15_17|18p|13_14|u13/);
  });
});
