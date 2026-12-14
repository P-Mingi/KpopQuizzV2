// KpopCards CARDS-UPGRADE-1, hour 0 (docs/design/cards/upgrade-1/CONTRACT.md section 6.3): with the lot's six flags off, today's UI, exactly.
// The server HTML of every screen the lot touches is pinned below as it was at hour 0, written from the hour-0 tree before any lane edited a
// screen (files in components/__cards_upgrade_off__/, outside components/cards because cards-lot3-ui.test.ts reads every entry of that folder).
// A lane that changes one of them with every flag off breaks this test: the fix is in the lane's code, never in the pinned files
// (ratchet law: never run vitest -u on this file; only the orchestrator may re-pin, by an amendment of the contract).
// The clock is fixed and the local times and days are folded (DAY, HH:MM), so the files do not depend on the machine's zone.
// The words about the duplicate bias follow the SQL, not a flag (section 6.4: decision 2 changes them the day 132 is applied): they are folded from the
// live functions of lib/kpopcards/dup-text.ts, so lane A rewrites them there and this test still holds every other word of the screens.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildDetail } from '@/lib/cards/ui-detail';
import { buildFixtureCatalog, fixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim, ownedMap } from '@/lib/cards/ui-model';
import { isApiError } from '@/lib/kpopcards/contract';
import { dupBiasBrief, dupBiasExempt, dupBiasRule } from '@/lib/kpopcards/dup-text';
import { createMockApi, fixtureWorld } from '@/lib/kpopcards/mock-api';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import type { AdsContext } from '@/lib/cards/ads';
import type { OpenedCard } from '@/lib/cards/types';
import type { LobbyState } from '@/lib/kpopcards/contract';

const NOW = Date.parse('2026-12-09T09:00:00Z');
const cat = buildFixtureCatalog();
const slim = buildSlim(cat);
const ctx: Record<string, unknown> = {};
const nav = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() };
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => nav, useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { BinderView } from './binder-view';
import { CardDetail } from './card-detail';
import { FriendsPanel } from './friends-panel';
import { KcShell } from './kc-shell';
import { LobbyView } from './lobby-view';
import { MissionsView } from './missions-view';
import { PackOpeningV7 } from './v7-opening';
import { RankingView } from './ranking-view';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const SQL_WORDS: readonly (readonly [string, string])[] = [[dupBiasRule(), '{dupBiasRule}'], [dupBiasExempt(), '{dupBiasExempt}'], [dupBiasBrief(), '{dupBiasBrief}']];
const html = (el: React.ReactElement): string => {
  let out = renderToStaticMarkup(el);
  for (const [words, token] of SQL_WORDS) out = out.split(esc(words)).join(token);
  return out.replace(/\b\d{1,2}:\d{2}\b/g, 'HH:MM').replace(/\b(?:Today|Yesterday|\d{1,2} [A-Z][a-z]+ \d{4}), HH:MM/g, 'DAY, HH:MM');
};
const pin = (name: string): string => `../__cards_upgrade_off__/${name}.html`;

const base = (): Record<string, unknown> => ({
  status: 'guest', now: null, catalog: slim, owned: new Map(), lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: null, lobby: null,
  state: null, fixture: false, demo: true, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null,
  newSet: new Set(), socialHidden: false, panoByP: new Map(), panoOwned: new Set(), upgrade: UPGRADE_FLAGS_OFF, kcu: null,
});

let ready: Record<string, unknown> = {};
let pack: OpenedCard[] = [];
let ownedNum = '';

beforeAll(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const api = createMockApi({ world: fixtureWorld(fixtureCatalog()), example: true, nickname: 'mingi', now: () => NOW });
  const st = await api.state();
  if (isApiError(st)) throw new Error('state');
  const o = await api.open({ key: 'a1b2c3d4-0000-4000-8000-0000000000aa', source: 'stock' });
  if (isApiError(o)) throw new Error('open');
  const after: LobbyState = o.state;
  pack = o.packs[0]!.cards.map((c) => ({ n: c.n, isNew: c.isNew, completesPair: c.completesPair })) as OpenedCard[];
  ready = { ...base(), status: 'ready', now: NOW, demo: false, kc: api, lobby: after, state: after, owned: ownedMap(after.owned) };
  // The card page of an owned idol card (an owned card has no craft price, which follows the SQL).
  const own = new Set(after.owned.map((o) => o.n));
  ownedNum = slim.cards.find((c) => own.has(c.n) && c.kind === 'idol' && c.rarity === 'R')!.num;
});
afterAll(() => { vi.useRealTimers(); });

describe('every flag off: the screens the lot touches render as at hour 0', () => {
  it('the lobby, signed out', async () => {
    Object.assign(ctx, base());
    await expect(html(createElement(LobbyView, { odds: null, ads: ADS_OFF, dailyGuest: { slug: 'twice', name: 'TWICE' } }))).toMatchFileSnapshot(pin('lobby-guest'));
  });

  it('the lobby, signed in', async () => {
    Object.assign(ctx, ready);
    await expect(html(createElement(LobbyView, { odds: null, ads: ADS_OFF }))).toMatchFileSnapshot(pin('lobby-ready'));
  });

  it('the opening of one pack and of five packs', async () => {
    Object.assign(ctx, ready);
    await expect(html(createElement(PackOpeningV7, { cards: pack, source: 'stock', onClose: vi.fn() }))).toMatchFileSnapshot(pin('opening-one'));
    const five = [...pack, ...pack, ...pack, ...pack, ...pack];
    await expect(html(createElement(PackOpeningV7, { cards: five, source: 'stock', packs: 5, onClose: vi.fn() }))).toMatchFileSnapshot(pin('opening-five'));
  });

  it('the binder', async () => {
    Object.assign(ctx, ready);
    await expect(html(createElement(BinderView, { ads: ADS_OFF }))).toMatchFileSnapshot(pin('binder'));
  });

  it('the page of an owned card', async () => {
    Object.assign(ctx, ready);
    const d = buildDetail(cat, ownedNum, null)!;
    await expect(html(createElement(CardDetail, { ...d.props, credit: null }))).toMatchFileSnapshot(pin('card-owned'));
  });

  it('the ranking, the friends panel, the missions and the top bar', async () => {
    Object.assign(ctx, ready);
    await expect(html(createElement(RankingView))).toMatchFileSnapshot(pin('ranking'));
    await expect(html(createElement(FriendsPanel))).toMatchFileSnapshot(pin('friends'));
    await expect(html(createElement(MissionsView))).toMatchFileSnapshot(pin('missions'));
    await expect(html(createElement(KcShell, { children: createElement('p', null, 'page') }))).toMatchFileSnapshot(pin('shell'));
  });
});
