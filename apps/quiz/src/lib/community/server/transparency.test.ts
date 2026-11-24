import { afterEach, describe, expect, it } from 'vitest';

import { loadApplySpaces, loadSpaceRules, loadTransparency, spaceLabelOf, useSpacesReader, useTransparencyReader } from './transparency';

import type { StatsDayRow } from '../transparency';
import type { PublicSpaceRow } from './transparency';

const NOW = new Date('2026-11-05T10:00:00.000Z');

const october = (site: 'kpop' | 'anime' | 'hub'): StatsDayRow[] =>
  Array.from({ length: 31 }, (_, i) => ({ site_id: site, space_id: null, day: `2026-10-${String(i + 1).padStart(2, '0')}`, messages: i === 0 ? 50 : 0, posts: 0, actions: {}, median_review_s: null }));

afterEach(() => {
  useTransparencyReader(null);
  useSpacesReader(null);
});

describe('transparency loader', () => {
  it('asks each site for the months before the current one and builds the blocks', async () => {
    const calls: Array<[string, string, string]> = [];
    useTransparencyReader(async (site, from, to) => {
      calls.push([site, from, to]);
      return site === 'kpop' ? october('kpop') : [];
    });
    const out = await loadTransparency(NOW);
    expect(calls.map((c) => c[0]).sort()).toEqual(['anime', 'hub', 'kpop']);
    for (const c of calls) {
      expect(c[2]).toBe('2026-11-01');
      expect(c[1] < '2026-06-01' && c[1] > '2026-03-01').toBe(true);
    }
    expect(out.map((s) => s.latest?.month ?? null)).toEqual(['2026-10', null, null]);
  });
  it('a reader that fails reads as no data for that site, never an error', async () => {
    useTransparencyReader(async (site) => {
      if (site === 'anime') throw new Error('table missing');
      return october('kpop');
    });
    const out = await loadTransparency(NOW);
    expect(out[0]!.latest?.month).toBe('2026-10');
    expect(out[1]!.latest).toBeNull();
  });
  it('a site that returns nothing shows no block', async () => {
    useTransparencyReader(async () => []);
    expect((await loadTransparency(NOW)).every((s) => s.latest === null)).toBe(true);
  });
});

const SPACES: PublicSpaceRow[] = [
  { slug: 'k-pop-lounge', name: 'K-pop Lounge', kind: 'lounge', status: 'open', rules_extra: [] },
  { slug: 'stray-kids', name: 'STAY', kind: 'fandom', status: 'open', rules_extra: ['Keep stream party links in the pinned post.'] },
  { slug: 'bts', name: 'BTS', kind: 'fandom', status: 'planned', rules_extra: [] },
  { slug: 'old', name: 'Old', kind: 'fandom', status: 'closed', rules_extra: ['x'] },
];

describe('public space reads', () => {
  it('labels: a fandom space says space, a Lounge keeps its name', () => {
    expect(spaceLabelOf(SPACES[0]!)).toBe('K-pop Lounge');
    expect(spaceLabelOf(SPACES[1]!)).toBe('STAY space');
  });
  it('space rules: only open spaces with rules, S1 to S3', async () => {
    useSpacesReader(async () => SPACES);
    expect(await loadSpaceRules('kpop')).toEqual([{ label: 'STAY space', rules: [{ code: 'S1', text: 'Keep stream party links in the pinned post.' }] }]);
  });
  it('apply spaces: every space that is not closed', async () => {
    useSpacesReader(async () => SPACES);
    expect(await loadApplySpaces('kpop')).toEqual([{ target: 'k-pop-lounge', label: 'K-pop Lounge' }, { target: 'stray-kids', label: 'STAY space' }, { target: 'bts', label: 'BTS space' }]);
  });
  it('a failing read is an empty list', async () => {
    useSpacesReader(async () => { throw new Error('x'); });
    expect(await loadSpaceRules('kpop')).toEqual([]);
    expect(await loadApplySpaces('kpop')).toEqual([]);
  });
});

describe('loadPublicStaff (U1): who moderates', () => {
  it('lists active staff of the site through the public read, and fails soft to none', async () => {
    const { fakeDriver, seedWorld } = await import('../contract-cases');
    const { useFakeCommunity } = await import('./rpc');
    const d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
    const { loadPublicStaff } = await import('./transparency');
    const staff = await loadPublicStaff('kpop');
    expect(staff.some((x) => x.handle === 'mingi')).toBe(true); // active global staff; moderators away for 30 days are never listed
    expect(staff.some((x) => x.handle === 'teo_army')).toBe(false); // probation is never listed
    useFakeCommunity(null);
  });
});
