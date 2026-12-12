// CARDS-UPGRADE-1 lane C: the rhythm screens per flag. Server HTML of the lobby, the shell, the friends dialog and the landing with each flag off and on (the flags-off pins
// are upgrade-flags-off.test.ts; this file proves what turns on with each flag and what does not).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim, ownedMap } from '@/lib/cards/ui-model';
import { isApiError } from '@/lib/kpopcards/contract';
import { createMockApi, fixtureWorld } from '@/lib/kpopcards/mock-api';
import { fixtureCatalog } from '@/lib/cards/ui-fixture';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import type { AdsContext } from '@/lib/cards/ads';
import type { LobbyState } from '@/lib/kpopcards/contract';
import type { InvitePeek, KpopCardsUpgradeApi, LobbyUpgrade, UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';

const NOW = Date.parse('2026-12-09T09:00:00Z');
const slim = buildSlim(buildFixtureCatalog());
const ctx: Record<string, unknown> = {};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { FriendsPanel } from './friends-panel';
import { KcShell } from './kc-shell';
import { LobbyView } from './lobby-view';
import { RhythmInviteLanding } from './rhythm-invite-landing';
import { RhythmNext } from './rhythm-today';
import { RhythmWait } from './rhythm-wait';
import { RhythmWelcome } from './rhythm-welcome';
import { RhythmMyGroup } from './rhythm-group';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const on = (o: Partial<UpgradeFlags>): UpgradeFlags => ({ ...UPGRADE_FLAGS_OFF, ...o });
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);
const OPEN = ['\u2014', '\u2013', '\u2026'];

const up = (o: Partial<LobbyUpgrade> = {}): LobbyUpgrade => ({
  fullArt: { since: 40, left: 60, every: 100, pick: 'missing' }, zone: 'Europe/Paris',
  myGroup: { group: { id: 'group:Q1', slug: 'zeta', name: 'ZETA', kind: 'group' }, packReady: true, nextAt: '2026-12-09T23:00:00Z', changeFrom: '2026-12-14T23:00:00Z', starter: { owned: 3, total: 6, done: false, claimed: false, rewardPacks: 2, missing: [] } },
  welcome: { claimed: 2, readyNow: true, next: { day: 3, packs: 0, shards: 50 }, done: false },
  next: [{ kind: 'daily', at: null, packs: 1 }, { kind: 'group', at: '2026-12-09T23:00:00Z', packs: 1 }, { kind: 'timer', at: '2026-12-09T09:10:00Z', packs: 1 }],
  wait: { left: 3, perDay: 3, reward: 5, canPlay: true }, convert: null, invite: null, ...o,
});
const kcu = {} as KpopCardsUpgradeApi;

let lobby: LobbyState;
let readyCtx: Record<string, unknown>;
beforeAll(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const api = createMockApi({ world: fixtureWorld(fixtureCatalog()), example: true, nickname: 'mingi', now: () => NOW });
  const st = await api.state();
  if (isApiError(st)) throw new Error('state');
  lobby = st;
  readyCtx = {
    status: 'ready', now: NOW, catalog: slim, owned: ownedMap(st.owned), lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: api, lobby: st, state: st, fixture: false, demo: false,
    protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null, newSet: new Set(), socialHidden: false, panoByP: new Map(), panoOwned: new Set(), upgrade: UPGRADE_FLAGS_OFF, kcu: null,
  };
});
afterAll(() => { vi.useRealTimers(); });
const lobbyWith = (flags: UpgradeFlags, over: Partial<LobbyState> & { up?: LobbyUpgrade } = {}, extra: Record<string, unknown> = {}): string => {
  Object.assign(ctx, readyCtx, { upgrade: flags, kcu, lobby: { ...lobby, ...over }, ...extra });
  return html(createElement(LobbyView, { odds: null, ads: ADS_OFF }));
};

describe('NET_CARDS_RHYTHM off: no rhythm markup even when the server sent the data', () => {
  it('the lobby has no kcu block, no Full Art chip and keeps Open all at five', () => {
    const h = lobbyWith(UPGRADE_FLAGS_OFF, { up: up(), stock: 3 });
    expect(h).not.toContain('kcu-');
    expect(h).not.toContain('Full Art guaranteed');
    expect(h).not.toContain('open5-btn');
  });
  it('the other flags alone do not turn the rhythm on', () => {
    const h = lobbyWith(on({ invites: true, collector: true, v7Opening: true, autoShards: true }), { up: up(), stock: 3 });
    expect(h).not.toContain('kcu-rhythm');
    expect(h).not.toContain('kcu-today');
  });
});

describe('NET_CARDS_RHYTHM on', () => {
  it('the lobby gets the class, the timer line, the pack of the day and the group pack, My group, the welcome week and the Full Art chip', () => {
    const h = lobbyWith(on({ rhythm: true }), { up: up(), stock: 3 });
    expect(h).toContain('lobby kcu-rhythm');
    expect(h).toContain('data-testid="kcu-today"');
    expect(h).toContain('data-testid="kcu-timer-line"');
    expect(h).toContain('ZETA pack');
    expect(h).toContain('data-testid="kcu-group"');
    expect(h).toContain('Starter set: 3 of 6. Finish it for 2 packs.');
    expect(h).toContain('data-testid="kcu-welcome"');
    expect(h).toContain('Gift 3 of 7 is ready: 50 shards.');
    expect(h).toContain('data-testid="kcu-fa-chip"');
    expect(h).toContain('Full Art guaranteed in 60 packs');
    for (const c of OPEN) expect(h).not.toContain(c);
  });
  it('Open all shows from 2 packs, with the count', () => {
    expect(lobbyWith(on({ rhythm: true }), { up: up(), stock: 2 })).toContain('Open all (2)');
    expect(lobbyWith(on({ rhythm: true }), { up: up(), stock: 4 })).toContain('Open all (4)');
    expect(lobbyWith(on({ rhythm: true }), { up: up(), stock: 5 })).toContain('Open all (5)');
    expect(lobbyWith(on({ rhythm: true }), { up: up(), stock: 1 })).not.toContain('open5-btn');
  });
  it('the end of the stack shows "Your next packs" and "Play while you wait"; a full hand does not show the next packs', () => {
    const empty = lobbyWith(on({ rhythm: true }), { up: up(), stock: 0 });
    expect(empty).toContain('data-testid="kcu-next"');
    expect(empty).toContain('Your next packs');
    expect(empty).toContain('Play while you wait');
    expect(empty).toContain('Ready now');
    expect(lobbyWith(on({ rhythm: true }), { up: up(), stock: 3 })).not.toContain('data-testid="kcu-next"');
  });
  it('no group yet: "Who\'s your group?"; no rounds left: the button is off; welcome done: no card', () => {
    const h = lobbyWith(on({ rhythm: true }), { up: up({ myGroup: null, wait: { left: 0, perDay: 3, reward: 5, canPlay: true }, welcome: { claimed: 7, readyNow: false, next: null, done: true } }), stock: 0 });
    expect(h).toContain('Who&#x27;s your group?');
    expect(h).toContain('Choose your group');
    expect(h).toContain('Back tomorrow');
    expect(h).not.toContain('data-testid="kcu-welcome"');
  });
  it('a wait game needs a photo card: canPlay false hides it', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ rhythm: true }), kcu });
    expect(html(createElement(RhythmWait, { up: up({ wait: { left: 3, perDay: 3, reward: 5, canPlay: false } }) }))).toBe('');
  });
  it('the components render nothing without the client of the new routes (kcu null): never a button that cannot work', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ rhythm: true }), kcu: null });
    expect(html(createElement(RhythmWelcome, { up: up() }))).toBe('');
    expect(html(createElement(RhythmMyGroup, { up: up() }))).toBe('');
    expect(html(createElement(RhythmWait, { up: up() }))).toBe('');
  });
  it('a signed-out visitor sees none of it', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ rhythm: true }), kcu, status: 'guest', lobby: null, state: null });
    expect(html(createElement(LobbyView, { odds: null, ads: ADS_OFF }))).not.toContain('data-testid="kcu-');
  });
  it('Your next packs on its own', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ rhythm: true }), kcu });
    const h = html(createElement(RhythmNext, { up: up() }));
    expect(h).toContain('Pack of the day');
    expect(h).toContain('ZETA pack');
    expect(h).toContain('Next free pack');
    expect(h).toContain('Tomorrow 00:00');
  });
});

describe('NET_CARDS_INVITES: the friends panel rule and the invite card', () => {
  it('SOCIAL_HIDDEN hides the friends box; INVITES brings it back with the invite card', () => {
    expect(lobbyWith(UPGRADE_FLAGS_OFF, {}, { socialHidden: true })).not.toContain('m-rank');
    const h = lobbyWith(on({ invites: true }), {}, { socialHidden: true });
    expect(h).toContain('m-rank');
    expect(h).toContain('data-testid="kcu-invite"');
    expect(h).toContain('Invite your friends: send this link to your group chat.');
  });
  it('the friends box without SOCIAL_HIDDEN is as before while INVITES is off', () => {
    const h = lobbyWith(UPGRADE_FLAGS_OFF, {});
    expect(h).toContain('m-rank');
    expect(h).not.toContain('kcu-invite');
  });
  it('the friends dialog keeps the code form while INVITES is off (the closed dialog draws no code)', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ invites: true }), kcu });
    expect(html(createElement(FriendsPanel))).toContain('id="friends-open"');
  });
});

describe('the invite landing page', () => {
  const peek: InvitePeek = { code: '7K2M9QXA', valid: true, nickname: 'mingi', cards: [{ n: slim.cards[0]!.n, num: slim.cards[0]!.num, name: slim.cards[0]!.name, edition: slim.cards[0]!.edition, kind: slim.cards[0]!.kind, group: slim.cards[0]!.group }] };
  it('signed in: the inviter, a card and the one button', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ invites: true }), kcu });
    const h = html(createElement(RhythmInviteLanding, { peek }));
    expect(h).toContain('mingi invited you to KpopCards');
    expect(h).toContain('Add mingi as a friend');
    expect(h).toContain('Cards of mingi');
    expect(h).not.toContain('Sign in to add');
  });
  it('a visitor: the free pack when the site offers it, and the sign-in button', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ invites: true }), kcu, status: 'guest', lobby: null, state: null, demo: true });
    const h = html(createElement(RhythmInviteLanding, { peek }));
    expect(h).toContain('Open a free pack');
    expect(h).toContain('Sign in to add mingi');
    Object.assign(ctx, { demo: false });
    expect(html(createElement(RhythmInviteLanding, { peek }))).not.toContain('Open a free pack');
  });
  it('a code that does not work says so, with no nickname and no button to add', () => {
    Object.assign(ctx, readyCtx, { upgrade: on({ invites: true }), kcu });
    const h = html(createElement(RhythmInviteLanding, { peek: { code: '7K2M9QXA', valid: false, nickname: null, cards: [] } }));
    expect(h).toContain('This invite link does not work');
    expect(h).not.toContain('as a friend');
  });
});

describe('the shell', () => {
  it('draws the same bar with every flag, and posts the zone only from an effect (nothing in the server HTML)', () => {
    Object.assign(ctx, readyCtx, { upgrade: UPGRADE_FLAGS_OFF, kcu: null });
    const off = html(createElement(KcShell, { children: createElement('p', null, 'page') }));
    Object.assign(ctx, readyCtx, { upgrade: on({ rhythm: true, invites: true }), kcu });
    expect(html(createElement(KcShell, { children: createElement('p', null, 'page') }))).toBe(off);
  });
});
