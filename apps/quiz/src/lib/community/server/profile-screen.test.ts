// AUTOMOD-1 piece 6: the username, display name and bio screens (pure parts and the bio through the engine).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { buildTermSet } from '../filters';
import { useFilterReader } from '../filters/load';

import { BIO_CATEGORIES, nameViews, screenBio, screenDisplayName, screenUsername } from './profile-screen';
import { useFakeCommunity } from './rpc';

const ok = { ok: true };
const refused = { ok: false, error: 'This username is not available' };

describe('screenUsername', () => {
  it.each(['admin', 'kpopquiz_admin', 'adm1n', '4dmin', 'a_d_m_i_n', 'the.admin', 'moderator_lou', 'm0derator', 'kpopquiz', 'k_popquiz', 'bunnyverse_fan', 'otakuquiz1', 'mod', 'mod_squad', 'the_mod', 'mod2', 'm0d', 'staff', 'staff_ari', 'jae_staff1'])('refuses %s (staff, platform or brand)', (name) => {
    expect(screenUsername(name)).toEqual(refused);
  });

  it.each(['official', 'official_bts', '0fficial', 'verified_fan', 'hybe_fan', 'bighit', 'smtown', 'pledis_x', 'weverse_kr', 'jyp', 'jyp_fan', 'ador', 'support', 'bts_support'])('refuses %s (official, verified, agency)', (name) => {
    expect(screenUsername(name)).toEqual(refused);
  });

  it.each(['model_fan', 'modern_stay', 'modest', 'adore_you', 'stay_forever', 'felix_fan', 'jae_newbie', 'army_2020', 'supporter'])('keeps %s (a segment never hits inside a word)', (name) => {
    expect(screenUsername(name)).toEqual(ok);
  });

  it('segment bounds are the start, the end, _ . - and a digit', () => {
    expect(screenUsername('x_mod_y').ok).toBe(false);
    expect(screenUsername('mod3').ok).toBe(false);
    expect(screenUsername('amod').ok).toBe(true);
    expect(screenUsername('modx').ok).toBe(true);
  });

  it('reads "rn" as "m" and "vv" as "w"', () => {
    expect(nameViews('adrnin').joined).toContain('admin');
    expect(screenUsername('adrnin').ok).toBe(false);
  });
});

describe('screenDisplayName', () => {
  it.each(['Jae ✔', '✅ Jae', 'Jae☑', 'verified', 'Verified Jae', 'V3rified', 'v e r i f i e d', 'ｖｅｒｉｆｉｅｄ', 'ver​ified'])('refuses %j', (name) => {
    expect(screenDisplayName(name)).toEqual({ ok: false, error: 'This display name is not available' });
  });
  it.each(['Jae', 'Stay for Felix', 'Official fan', 'Mod squad', 'Seungmin ♥'])('keeps %j', (name) => {
    expect(screenDisplayName(name)).toEqual(ok);
  });
});

describe('screenBio', () => {
  const lists = { terms: buildTermSet([{ term: 'idiotface', action: 'block' }]), linkAllow: [] };
  let d: ReturnType<typeof fakeDriver>;
  beforeEach(async () => {
    d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
    useFilterReader({ data: async () => lists, space: async () => ({ names: [], titles: [] }) });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { useFakeCommunity(null); useFilterReader(null); vi.restoreAllMocks(); });
  const uid = (): string => d.world.user.hanbyul!;

  it('keeps an ordinary bio and writes nothing to the journal', async () => {
    expect(await screenBio(uid(), 'Stay since 2019. Felix is my bias.')).toEqual(ok);
    expect(d.store.automodDecisions).toHaveLength(0);
  });

  it('refuses contact details with the engine message and journals the decision (no text in it)', async () => {
    const r = await screenBio(uid(), 'dm me on discord: jaefan#1234 or jae.fan@example.com');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(10);
    const row = d.store.automodDecisions[0]!;
    expect(row).toMatchObject({ surface: 'profile', verdict: 'block', target_type: 'profile', target_id: uid(), space_id: null });
    expect(JSON.stringify(row)).not.toContain('jaefan');
  });

  it('refuses abuse', async () => {
    expect((await screenBio(uid(), 'you are an idiotface')).ok).toBe(false);
  });

  it('does not refuse what is not a profile matter (a link on the list is the engine own business, here only the five categories count)', async () => {
    expect(BIO_CATEGORIES).toEqual(['contact', 'abuse', 'sexual_idol', 'grooming', 'doxxing']);
    expect((await screenBio(uid(), 'I love the airport fashion of my bias')).ok).toBe(true);
  });
});
