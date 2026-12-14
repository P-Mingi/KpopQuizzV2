import { beforeEach, describe, expect, it, vi } from 'vitest';

// UX-1 Q9: the reads behind "Also for {Group}:" fail closed, and the Cards door reads nothing with the bridge off.
const state = {
  playable: {} as Record<string, number> | Error,
  info: { qualifies: false, songs: 0 } as { qualifies: boolean; songs: number } | Error,
  nameAll: false,
  wma: [] as string[],
  bridge: false,
  cards: 0,
  section: null as string | null,
};
const reads: string[] = [];

vi.mock('@/lib/ux-v1/p3/data', () => ({
  getPlayableSongs: async () => { if (state.playable instanceof Error) throw state.playable; return state.playable; },
}));
vi.mock('@/lib/db/queries/group-hub', () => ({
  getGroupBlindtestInfo: async () => { if (state.info instanceof Error) throw state.info; return state.info; },
}));
vi.mock('@/lib/name-all/server', () => ({ nameAllPageExists: async () => state.nameAll }));
vi.mock('@/lib/personality/data', () => ({ getWmaGroupSlugs: async () => state.wma }));
vi.mock('@/lib/cards-bridge/flags', () => ({ cardsBridgesKpopOn: () => state.bridge }));
vi.mock('@/lib/cards-bridge/group', () => ({
  readGroupCards: async () => { reads.push('cards'); return Array.from({ length: state.cards }, (_, i) => ({ n: i })); },
  readGroupCollection: async () => { reads.push('section'); return state.section; },
}));
vi.mock('@/lib/cards-bridge/links', () => ({
  BINDER_PATH: '/kpopcards/collection',
  cardsHref: (p: string) => `/auth/passport/out?to=hub&next=${encodeURIComponent(p)}&via=k.pp`,
}));

const ENHYPEN = { id: 42, slug: 'enhypen', name: 'ENHYPEN' };

beforeEach(() => {
  Object.assign(state, { playable: {}, info: { qualifies: false, songs: 0 }, nameAll: false, wma: [], bridge: false, cards: 0, section: null });
  reads.length = 0;
});

describe('UX-1 Q9: loadAlsoFor', () => {
  it('ENHYPEN with a blind test, Name them all and Which member: three links, the blind test named with its group', async () => {
    Object.assign(state, { playable: { enhypen: 20 }, nameAll: true, wma: ['bts', 'enhypen'] });
    const { loadAlsoFor } = await import('./play-formats-server');
    expect(await loadAlsoFor(ENHYPEN)).toEqual([
      { href: '/blindtest/group-enhypen', text: 'ENHYPEN blind test' },
      { href: '/enhypen-name-all-members', text: 'Name them all' },
      { href: '/which-enhypen-member-are-you', text: 'Which member are you?' },
    ]);
    expect(reads).toEqual([]);
  });

  it('the blind test also comes from a pool that fills a round (the hub rule); failed reads are no link, never a dead one', async () => {
    Object.assign(state, { playable: new Error('down'), info: { qualifies: true, songs: 25 } });
    const { loadAlsoFor } = await import('./play-formats-server');
    expect(await loadAlsoFor(ENHYPEN)).toEqual([{ href: '/blindtest/group-enhypen', text: 'ENHYPEN blind test' }]);
    Object.assign(state, { playable: new Error('down'), info: new Error('down') });
    expect(await loadAlsoFor(ENHYPEN)).toEqual([]);
  });

  it('with the Cards bridge on and cards in the catalog: the binder section through the signed-in jump, nofollow', async () => {
    Object.assign(state, { bridge: true, cards: 3, section: 'enhypen' });
    const { loadAlsoFor } = await import('./play-formats-server');
    expect(await loadAlsoFor(ENHYPEN)).toEqual([
      { href: '/auth/passport/out?to=hub&next=%2Fkpopcards%2Fcollection%2Fenhypen&via=k.pp', text: 'Cards', external: true, nofollow: true },
    ]);
  });
});

describe('UX-1 Q9: groupCardsDoor', () => {
  it('bridge off: null, and nothing is read', async () => {
    const { groupCardsDoor } = await import('./play-formats-server');
    expect(await groupCardsDoor('enhypen')).toBeNull();
    expect(reads).toEqual([]);
  });

  it('bridge on: no card is no door; a hub that drew its Cards block reads the section only; no section is the whole binder, followed', async () => {
    state.bridge = true;
    const { groupCardsDoor } = await import('./play-formats-server');
    expect(await groupCardsDoor('enhypen')).toBeNull();
    reads.length = 0;
    expect(await groupCardsDoor('enhypen', true)).toEqual({ href: '/auth/passport/out?to=hub&next=%2Fkpopcards%2Fcollection&via=k.pp', nofollow: false });
    expect(reads).toEqual(['section']);
  });
});
