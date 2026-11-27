// A3-03 (SEO-2): the indexable KpopCards lobby never links a kpopquiz.org address that does not exist. Kpopdle lives on bunnyverse.org/kpopdle,
// so its row is a same-site link in the "On Bunnyverse" box; the two kpopquiz.org rows (/daily and the home) stay in "On kpopquiz.org".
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

describe('the KpopCards lobby links (A3-03)', () => {
  it('has no link to kpopquiz.org/kpopdle, a page that does not exist', () => {
    expect(html).not.toContain('kpopquiz.org/kpopdle');
  });
  it('links Kpopdle on the same site, in a box headed "On Bunnyverse"', () => {
    expect(html).toContain('<h2 class="h2">On Bunnyverse</h2>');
    expect(html).toMatch(/<a class="qrow" href="\/kpopdle"><b>Kpopdle<\/b><span>Guess today(&#x27;|')s idol\./);
  });
  it('keeps the two kpopquiz.org rows in the box "On kpopquiz.org"', () => {
    const box = html.slice(html.indexOf('On kpopquiz.org'), html.indexOf('On Bunnyverse'));
    expect(box).toContain('href="https://kpopquiz.org/daily"');
    expect(box).toContain('href="https://kpopquiz.org"');
    expect(box).not.toContain('Kpopdle');
  });
});
