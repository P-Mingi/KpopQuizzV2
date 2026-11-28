// SEO-2B, A6-15 (owner option A) and A6-09: on the hubs of lib/seo/games-lead.ts the "{Group} games" section comes first, before "Ways to play"
// and the quiz list, and opens with the formats the result pages reward (name all, the blind test, which member); every other hub keeps the
// order it had. Same setup as hub-games.test.ts.

import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HubGrowthData } from '@/lib/ux-v1/p3/growth-data';

const state = vi.hoisted(() => ({ data: null as unknown }));

vi.mock('next/link', async () => {
  const { createElement: h } = await import('react');
  return { default: ({ href, children, prefetch: _p, ...rest }: { href: string; children?: React.ReactNode; prefetch?: boolean }) => h('a', { href, ...rest }, children) };
});
vi.mock('@/lib/ux-v1/p3/growth-data', () => ({ getHubGrowth: async () => state.data }));
vi.mock('./loader', () => ({ HubFansPickedLoader: () => null, HubQuizzesLoader: () => null, HubNotifyLoader: () => null }));

import { HubGrowth } from './hub-growth';

const group = { id: 7, slug: 'stray-kids', name: 'Stray Kids', fandom_name: 'STAY' };

function growth(ways: Partial<HubGrowthData['ways']>): HubGrowthData {
  return {
    ways: {
      slug: 'stray-kids', name: 'Stray Kids', quizzes: 29, songs: 21,
      nameAll: { href: '/stray-kids-name-all-members', members: 8, perfectPct: null },
      whichMember: { href: '/which-stray-kids-member-are-you', results: null },
      thisOrThat: null, live: true,
      ...ways,
    },
    fansPicked: null, recentPlays: null, btPlays: null, firstCreator: null,
  };
}

async function render(published: number, songs: number): Promise<string> {
  return renderToStaticMarkup(await HubGrowth({ group, published, songs, children: null }));
}


beforeEach(() => { state.data = growth({}); });

const order = (html: string): string[] => [...html.matchAll(/<li><a href="([^"]+)"/g)].map((m) => m[1]!);

describe('A6-15, A6-09: the games section of a lead hub', () => {
  it('GAMES_LEAD holds the hubs the audit measured over the bar, and leadWithFormats puts the formats first', async () => {
    const { GAMES_LEAD, leadWithFormats } = await import('@/lib/seo/games-lead');
    expect([...GAMES_LEAD].sort()).toEqual(['cortis', 'illit', 'stray-kids']);
    const keys = leadWithFormats(['quizzes', 'blindtest', 'name-all', 'which-member', 'this-or-that', 'live'].map((key) => ({ key, href: key, title: key, line: key }))).map((g) => g.key);
    expect(keys).toEqual(['name-all', 'blindtest', 'which-member', 'this-or-that', 'live', 'quizzes']);
  });

  it('a lead hub: the section is the first block, before Ways to play, its formats first', async () => {
    const html = renderToStaticMarkup(await HubGrowth({ group, published: 29, songs: 21, children: null, gamesLead: true }));
    expect(html.indexOf('id="games"')).toBeGreaterThanOrEqual(0);
    expect(html.indexOf('id="games"')).toBeLessThan(html.indexOf('data-testid="hub-ways"'));
    expect(order(html).slice(0, 3)).toEqual(['/stray-kids-name-all-members', '/blindtest/group-stray-kids', '/which-stray-kids-member-are-you']);
    expect(order(html)).toContain('#hub-quizzes');
  });

  it('any other hub: the section stays last, in its order', async () => {
    const html = await render(29, 21);
    expect(html.indexOf('data-testid="hub-ways"')).toBeLessThan(html.indexOf('id="games"'));
    expect(order(html)[0]).toBe('#hub-quizzes');
  });
});
