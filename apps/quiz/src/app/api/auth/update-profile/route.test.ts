// AUTOMOD-1 piece 6: update-profile screens the username, display name and bio when the community is on, and changes nothing when it is off.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildTermSet } from '@/lib/community/filters';
import { useFilterReader } from '@/lib/community/filters/load';

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  profile: { id: 'u1', username: 'fan_one', display_name: 'Fan One', bio: 'Stay since 2019', avatar_kind: 'photo' } as Record<string, unknown>,
  updates: [] as Array<Record<string, unknown>>,
  taken: false,
}));

vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from() {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'neq', 'in']) q[m] = () => q;
      q.single = async () => ({ data: state.profile, error: null });
      q.maybeSingle = async () => ({ data: state.taken ? { id: 'other' } : null });
      q.update = (u: Record<string, unknown>) => { state.updates.push(u); return q; };
      return q;
    },
  }),
  createServiceRoleClient: () => ({ from: () => ({ select: () => ({ order: () => ({ range: async () => ({ data: [], error: null }) }), range: async () => ({ data: [], error: null }) }) }) }),
}));

import { POST } from './route';

const post = (body: unknown) => POST(new NextRequest('https://kpopquiz.org/api/auth/update-profile', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  state.user = { id: 'u1' }; state.updates = []; state.taken = false;
  useFilterReader({ data: async () => ({ terms: buildTermSet([{ term: 'idiotface', action: 'block' }]), linkAllow: [] }), space: async () => ({ names: [], titles: [] }) });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { useFilterReader(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('with the community on', () => {
  beforeEach(() => vi.stubEnv('NET_COMMUNITY', '1'));

  it('refuses a staff or brand username like its other errors (400 with an error string)', async () => {
    for (const username of ['kpopquiz_admin', 'adm1n_x', 'official_bts', 'mod_squad']) {
      const r = await post({ username });
      expect([r.status, await r.json()], username).toEqual([400, { error: 'This username is not available' }]);
    }
    expect(state.updates).toHaveLength(0);
  });

  it('accepts an ordinary username', async () => {
    const r = await post({ username: 'felix_fan' });
    expect(r.status).toBe(200);
    expect(state.updates[0]).toMatchObject({ username: 'felix_fan' });
  });

  it('does not judge the username the account already has', async () => {
    state.profile = { ...state.profile, username: 'bts_support' };
    const r = await post({ username: 'bts_support', bio: 'same bio' });
    expect(r.status).toBe(200);
    state.profile = { ...state.profile, username: 'fan_one' };
  });

  it('refuses a display name with a check mark or "verified"', async () => {
    for (const display_name of ['Jae ✔', 'Verified Jae', '✅ Jae']) {
      const r = await post({ display_name });
      expect([r.status, await r.json()], display_name).toEqual([400, { error: 'This display name is not available' }]);
    }
    expect((await post({ display_name: 'Jae' })).status).toBe(200);
  });

  it('refuses a bio with contact details or abuse, accepts an ordinary one, and does not re-judge an unchanged one', async () => {
    const contact = await post({ bio: 'add my snap: jaefan_99' });
    expect(contact.status).toBe(400);
    expect(typeof (await contact.json()).error).toBe('string');
    expect((await post({ bio: 'you idiotface' })).status).toBe(400);
    expect((await post({ bio: 'Felix is my bias' })).status).toBe(200);
    state.profile = { ...state.profile, bio: 'add my snap: jaefan_99' };
    expect((await post({ bio: 'add my snap: jaefan_99' })).status).toBe(200);
  });
});

describe('with the community off nothing changes', () => {
  beforeEach(() => vi.stubEnv('NET_COMMUNITY', ''));

  it('accepts what the community screen would refuse', async () => {
    const r = await post({ username: 'kpopquiz_admin', display_name: 'Verified ✔', bio: 'add my snap: jaefan_99' });
    expect(r.status).toBe(200);
    expect(state.updates[0]).toMatchObject({ username: 'kpopquiz_admin', display_name: 'Verified ✔', bio: 'add my snap: jaefan_99' });
  });
});

describe('the handles of the Team accounts', () => {
  it('a member cannot rename to oq_creator_NN; the account that holds one can still save', async () => {
    const r = await post({ username: 'oq_creator_99' });
    expect([r.status, await r.json()]).toEqual([400, { error: 'This username is reserved' }]);
    expect(state.updates).toHaveLength(0);
    state.profile = { ...state.profile, username: 'oq_creator_14' };
    expect((await post({ username: 'oq_creator_14', display_name: 'Desk' })).status).toBe(200);
    state.profile = { ...state.profile, username: 'fan_one' };
    expect((await post({ username: 'otakuquiz_team' })).status).toBe(400);
    state.profile = { ...state.profile, username: 'otakuquiz_team' };
    expect((await post({ username: 'otakuquiz_team', display_name: 'Desk' })).status).toBe(200);
    state.profile = { ...state.profile, username: 'fan_one' };
  });
});
