// KpopCards CARDS-UPGRADE-1, review fix R1-2: My group pinned at the top of the full collection page (NET_CARDS_RHYTHM, decision 5).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import type { AdsContext } from '@/lib/cards/ads';
import type { LobbyUpgrade, UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';

const slim = buildSlim(buildFixtureCatalog());
const ctx: Record<string, unknown> = {};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards/collection' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { BinderView } from './binder-view';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const on = (o: Partial<UpgradeFlags>): UpgradeFlags => ({ ...UPGRADE_FLAGS_OFF, ...o });
const sec = slim.sections.find((s) => s.ns.length > 1 && !s.panos)!;
const mine = (slug: string): LobbyUpgrade['myGroup'] => ({ group: { id: 'group:Q1', slug, name: sec.name, kind: 'group' }, packReady: true, nextAt: '2026-12-09T23:00:00Z', changeFrom: null, starter: { owned: 1, total: 4, done: false, claimed: false, rewardPacks: 2, missing: [] } });
const lobbyOf = (myGroup: LobbyUpgrade['myGroup']): Record<string, unknown> => ({ up: { myGroup } });
const owned = new Map(sec.ns.slice(0, 2).map((n) => [n, { copies: 1, fav: false, locked: false, seen: true, firstAt: 0, lastAt: 0, packNo: 1, how: 'pack' }] as const));

const page = (flags: UpgradeFlags, over: Record<string, unknown>, only: string | null = null): string => {
  for (const k of Object.keys(ctx)) delete ctx[k];
  Object.assign(ctx, {
    status: 'ready', now: Date.parse('2026-12-09T09:00:00Z'), catalog: slim, owned, lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: null,
    state: null, lobby: null, fixture: false, demo: false, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null,
    newSet: new Set(), socialHidden: false, panoByP: new Map(), panoOwned: new Set(), upgrade: flags, kcu: null, ...over,
  });
  return renderToStaticMarkup(createElement(BinderView, { ads: ADS_OFF, only }));
};
beforeAll(() => { vi.useFakeTimers({ now: Date.parse('2026-12-09T09:00:00Z'), toFake: ['Date'] }); });

describe('My group pinned on the collection page', () => {
  it('no pin with the flag off, even when the server sent a group', () => {
    expect(page(UPGRADE_FLAGS_OFF, { lobby: lobbyOf(mine(sec.id)) })).not.toContain('kcu-group-pin');
    expect(page(on({ invites: true, collector: true }), { lobby: lobbyOf(mine(sec.id)) })).not.toContain('kcu-group-pin');
  });
  it('no pin without a group, for a guest, or on a group page', () => {
    expect(page(on({ rhythm: true }), { lobby: lobbyOf(null) })).not.toContain('kcu-group-pin');
    expect(page(on({ rhythm: true }), { lobby: null })).not.toContain('kcu-group-pin');
    expect(page(on({ rhythm: true }), { status: 'guest', lobby: lobbyOf(mine(sec.id)) })).not.toContain('kcu-group-pin');
    expect(page(on({ rhythm: true }), { lobby: lobbyOf(mine(sec.id)) }, sec.id)).not.toContain('kcu-group-pin');
  });
  it('the pin names the group, counts the cards like the section list and links to the group binder', () => {
    const h = page(on({ rhythm: true }), { lobby: lobbyOf(mine(sec.id)) });
    expect(h).toContain('data-testid="kcu-group-pin"');
    expect(h).toContain(`My group: ${sec.name}`);
    expect(h).toMatch(/<b class="num">2<\/b> of <b class="num">\d+<\/b> cards/);
    expect(h).toContain(`<b class="num">${sec.ns.length}</b> cards`);
    expect(h).toContain(`href="/kpopcards/collection/${sec.id}"`);
    expect(h).toContain(`<small>2/${sec.ns.length}</small>`);
    expect(h.indexOf('kcu-group-pin')).toBeLessThan(h.indexOf('id="idx"'));
    expect(h.indexOf('kcu-group-pin')).toBeLessThan(h.indexOf('id="b-body"'));
  });
  it('no pin when the catalog has no section for the group, and no forbidden dash', () => {
    expect(page(on({ rhythm: true }), { lobby: lobbyOf(mine('no-such-group')) })).not.toContain('kcu-group-pin');
    expect(page(on({ rhythm: true }), { lobby: lobbyOf(mine(sec.id)) })).not.toMatch(/[\u2014\u2013\u2026]/);
  });
});
