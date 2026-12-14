// KpopCards: the signed-out lobby, with the empty state of every personal block: no last pull, no history, no player in the ranking. UX-1 Q4
// (prototype B): the banner, the stage, the stack row and the open row are one guest card with one button (guest-card.test.ts has its states). The pack
// of the day is server data (the same for everyone) and its button leads to the sign-in. Never an invented player, pull or number.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';

import type { AdsContext } from '@/lib/cards/ads';

const slim = buildSlim(buildFixtureCatalog());
const ctx = {
  status: 'guest', now: null, catalog: slim, owned: new Map(), lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: null, lobby: null,
  state: null, fixture: false, demo: true, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null, newSet: new Set(),
};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { LobbyView } from './lobby-view';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const html = renderToStaticMarkup(createElement(LobbyView, { odds: null, ads: ADS_OFF, dailyGuest: { slug: 'twice', name: 'TWICE' } }));

describe('the guest lobby', () => {
  it('has the guest card with one button, the free pack, and the sign-in', () => {
    expect(html).toContain('id="guest"');
    expect(html).toContain('Open my free pack</button>');
    expect(html).not.toContain('Open a demo pack');
    expect(html).toContain('id="guest-in"');
    expect(html).toContain('With an account: 1 new pack every 10 min, up to 5 waiting.');
  });
  it('UX-1 Q4: no stack, no "- of 5 packs ready", no "Open all" and no stage for a visitor', () => {
    expect(html).not.toContain('id="stack"');
    expect(html).not.toContain('<b class="num">-</b> of 5 packs ready');
    expect(html).not.toContain('id="open5-btn"');
    expect(html).not.toContain('id="open5-why"');
    expect(html).not.toContain('id="stage"');
    expect(html).not.toContain('id="open-btn"');
  });
  it('keeps every other block of the lobby in place, the personal ones empty', () => {
    expect(html).toContain('id="tile-sh"');
    // the week: the goals are rules, the progress is zero
    expect(html).toContain('Open 20 packs');
    expect(html).toContain('Win 3 Kpopdle games');
    expect(html).toContain('Add 10 new cards to your binder');
    expect(html).toContain('<small>0 of 20</small>');
    // friends: four empty rows, no player
    expect(html.match(/<span class="pos">-<\/span>/g)).toHaveLength(4);
    expect(html).toContain('id="last-empty"');
    expect(html).not.toContain('id="hist-wrap"');
        expect(html).not.toContain('id="ring-fg"');
  });
  it('shows today\'s pack of the day (server data) with a button to the sign-in, no time left', () => {
    expect(html).toContain('Pack of the day');
    expect(html).toContain('TWICE only');
    expect(html).toContain('id="daily-btn"');
    expect(html).toContain('Sign in to open</button>');
    expect(html).not.toMatch(/\d+ h \d\d left/);
  });
});
