// CARDS-UPGRADE-1 lane D: the collector screens per flag. With NET_CARDS_COLLECTOR on, the binder, the page of a card, the idol page, the wishlist page, the review
// sheet, the toploader picker, the panorama sheet and the backs say what the spec says; with it off none of the new markup is there (upgrade-flags-off.test.ts pins the
// whole HTML; this file checks the words and the classes).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { buildDetail } from '@/lib/cards/ui-detail';
import { buildFixtureCatalog, fixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim, ownedMap } from '@/lib/cards/ui-model';
import { seriesTotals } from '@/lib/cards/ui-model-collector';
import { isApiError } from '@/lib/kpopcards/contract';
import { createMockApi, fixtureWorld } from '@/lib/kpopcards/mock-api';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import type { AdsContext } from '@/lib/cards/ads';
import type { LobbyState } from '@/lib/kpopcards/contract';
import type { UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';

const NOW = Date.parse('2026-12-09T09:00:00Z');
const cat = buildFixtureCatalog();
const slim = buildSlim(cat);
const ctx: Record<string, unknown> = {};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards/collection' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { BinderView } from './binder-view';
import { CardDetail } from './card-detail';
import { CollectorBack } from './collector-back';
import { PanoMissingBody } from './collector-pano';
import { ReviewSheet } from './collector-review-sheet';
import { CollectorSets } from './collector-sets';
import { ToploaderPicker } from './collector-toploaders';
import { CollectorWishlistView } from './collector-wishlist-view';
import { IdolView } from './idol-view';
import { MeCard, RankingView } from './ranking-view';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const ON: UpgradeFlags = { ...UPGRADE_FLAGS_OFF, collector: true };
const BAD = /[\u2014\u2013\u2026]/u;
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);

let ready: Record<string, unknown> = {};
let ownedCard = slim.cards[0]!;
let missingCard = slim.cards[1]!;

beforeAll(async () => {
  const api = createMockApi({ world: fixtureWorld(fixtureCatalog()), example: true, nickname: 'mingi', now: () => NOW });
  const st = await api.state();
  if (isApiError(st)) throw new Error('state');
  const lobby: LobbyState = st;
  const own = ownedMap(lobby.owned);
  ownedCard = slim.cards.find((c) => own.has(c.n) && c.kind === 'idol')!;
  missingCard = slim.cards.find((c) => !own.has(c.n) && c.kind === 'idol' && c.rarity === 'C')!;
  ready = {
    status: 'ready', now: NOW, catalog: slim, owned: own, lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: api, lobby, state: { ...lobby, wishlist: [missingCard.n] },
    fixture: false, demo: false, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null,
    newSet: new Set(), socialHidden: false, panoByP: new Map(slim.panos.map((p) => [p.p, p])), panoOwned: new Set(), upgrade: UPGRADE_FLAGS_OFF, kcu: null,
  };
});
const use = (flags: UpgradeFlags): void => { Object.assign(ctx, ready, { upgrade: flags }); };

describe('the binder', () => {
  it('flag off: none of the collector markup', () => {
    use(UPGRADE_FLAGS_OFF);
    const h = html(createElement(BinderView, { ads: ADS_OFF }));
    expect(h).not.toContain('kcu-col');
    expect(h).not.toContain('c-miss');
    expect(h).toContain('Recycle');
  });
  it('flag on: card numbers with the series total, Missing on the dimmed art, the group position, the review button', () => {
    use(ON);
    const h = html(createElement(BinderView, { ads: ADS_OFF }));
    const total = seriesTotals(slim).get(1)!;
    expect(h).toContain('kcu-col');
    expect(h).toMatch(new RegExp(`S1 \\u00B7 \\d{3}/${total}`));
    expect(h).toContain('kc-missing');
    expect(h).toContain('>Missing<');
    expect(h).toMatch(/Group \d\d of \d+ \u00B7 Page 1/);
    expect(h).toMatch(/Review \d+ duplicates?|No duplicates to review/);
    expect(h).not.toContain('Recycle ');
    expect(h).toContain('id="wishlist-link"');
    expect(BAD.test(h)).toBe(false);
  });
  it('a group page shows the sets of the group', () => {
    use(ON);
    const sec = slim.sections.find((s) => s.ns.length >= 8 && !s.panos)!;
    const h = html(createElement(CollectorSets, { name: sec.name, cards: sec.ns.map((n) => slim.cards.find((c) => c.n === n)!), owned: new Map() }));
    expect(h).toContain(`${sec.name} base set: 0 of`);
    expect(h).toContain(`${sec.name} group set: 0 of ${sec.ns.length}`);
    expect(h).toContain('row: 0 of');
  });
});

describe('the page of a card', () => {
  it('flag on: the number tag, the dimmed front of a missing card with Missing', () => {
    use(ON);
    const d = buildDetail(cat, missingCard.num, null)!;
    const h = html(createElement(CardDetail, { ...d.props, credit: null }));
    expect(h).toContain('kcu-col');
    expect(h).toMatch(/BV1-\d{4} \u00B7 Series 1 \u00B7 \d+ of [\d,]+/);
    expect(h).toContain('kc-missing');
    expect(h).toContain('kb-');
    expect(BAD.test(h)).toBe(false);
  });
  it('flag on: an owned card is not dimmed', () => {
    use(ON);
    const d = buildDetail(cat, ownedCard.num, null)!;
    expect(html(createElement(CardDetail, { ...d.props, credit: null }))).not.toContain('kc-missing');
  });
  it('flag off: the back is the one of today', () => {
    use(UPGRADE_FLAGS_OFF);
    const d = buildDetail(cat, ownedCard.num, null)!;
    const h = html(createElement(CardDetail, { ...d.props, credit: null }));
    expect(h).not.toContain('d-back kb');
    expect(h).not.toContain('kcu-col');
  });
});

describe('the backs, one per edition', () => {
  const editions = ['std', 'stage', 'holo', 'era', 'gold', 'full'] as const;
  for (const e of editions) {
    it(`${e}: the name, the number line, the credit and the copy stamp`, () => {
      const c = { ...slim.cards.find((x) => x.kind === 'idol')!, edition: e };
      const h = html(createElement(CollectorBack, { card: c, entityName: 'Test Idol', facts: [['Group', 'G'], ['Edition', 'x'], ['Number', 'BV1-0001']], credit: 'Photo by Someone, CC BY 4.0', numberLine: 'S1 \u00B7 042/1050', stamp: 'Pulled 3 Dec 2026 \u00B7 pack 41', event: { name: 'KCON LA', when: 'August 2019' } }));
      expect(h).toContain(`kb-${e}`);
      expect(h).toContain('S1 \u00B7 042/1050');
      expect(h).toContain('Pulled 3 Dec 2026 \u00B7 pack 41');
      expect(h).toContain('Photo credit');
      expect(h).not.toContain('BV1-0001');
      expect(h.includes('kb-stub')).toBe(e === 'era');
      expect(h.includes('kb-bleed')).toBe(e === 'full' && !!c.img);
    });
  }
  it('no stamp for a card that is not owned', () => {
    const h = html(createElement(CollectorBack, { card: slim.cards[0]!, entityName: 'X', facts: [], credit: null, numberLine: null, stamp: null, event: null }));
    expect(h).not.toContain('kb-stamp');
  });
});

describe('the Era and Full Art faces', () => {
  it('Era prints the line, short and long, and nothing on other editions', async () => {
    const { CardFront } = await import('./card-art');
    const era = slim.cards.find((c) => c.edition === 'era');
    if (era) {
      const h = html(createElement(CardFront, { card: era, era: 'ERA \u00B7 2019 \u00B7 KCON LA' }));
      expect(h).toContain('ERA \u00B7 2019 \u00B7 KCON LA');
      expect(h).toContain('>ERA 2019<');
      expect(html(createElement(CardFront, { card: era }))).not.toContain('c-era');
    }
    const std = slim.cards.find((c) => c.edition === 'std')!;
    expect(html(createElement(CardFront, { card: std, era: true }))).not.toContain('c-era');
  });
});

describe('the idol page', () => {
  it('flag on: a missing edition shows its dimmed art with Missing, as a link', () => {
    use(ON);
    const g = missingCard.name;
    const h = html(createElement(IdolView, { slug: g.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));
    if (h.includes('Idol not found')) return;
    expect(h).toContain('kcu-col');
    expect(h).toContain('kc-missing');
  });
});

describe('the wishlist page', () => {
  it('"Looking for: N cards · N shards to craft them", the cap and the rows', () => {
    use(ON);
    const h = html(createElement(CollectorWishlistView));
    expect(h).toMatch(/Looking for: 1 cards? \u00B7 [\d,]+ shards to craft them/);
    expect(h).toContain('of 100</span> cards on your list');
    expect(h).toContain('kc-missing');
    expect(h).toContain('Remove ');
    expect(h.match(/<h1/g)?.length).toBe(1);
    expect(BAD.test(h)).toBe(false);
  });
  it('an empty list points to the collection', () => {
    use(ON);
    Object.assign(ctx, { state: { ...(ready.state as object), wishlist: [] } });
    expect(html(createElement(CollectorWishlistView))).toContain('Nothing here yet');
  });
});

describe('the review sheet', () => {
  const lines = [{ n: 1, name: 'A', group: 'G', rarity: 'C' as const, extras: 3, shards: 3 }, { n: 2, name: 'B', group: 'G', rarity: 'R' as const, extras: 2, shards: 10 }];
  it('recycle mode: the title, the toggles, the confirm with the exact count', () => {
    use(ON);
    const h = html(createElement(ReviewSheet, { mode: 'recycle', lines, onClose: vi.fn(), onDone: vi.fn() }));
    expect(h).toContain('Review 5 duplicates');
    expect(h).toContain('aria-label="Review your duplicates"');
    expect(h).toContain('One copy of each card always stays. Locked, Gold and Full Art cards are never recycled here.');
    expect(h).toContain('Keep 1 duplicate of Holo and up');
    expect(h).toContain('Keep duplicates of my wishlist groups');
    expect(h).toContain('Recycle 4 cards for 8 shards');
    expect(h).toContain('role="dialog"');
  });
  it('convert mode says it is one time and never half a line', () => {
    use(ON);
    const h = html(createElement(ReviewSheet, { mode: 'convert', lines, onClose: vi.fn(), onDone: vi.fn() }));
    expect(h).toContain('One time only');
    expect(h).toContain('Convert 3 cards for 3 shards');
    expect(BAD.test(h)).toBe(false);
  });
});

describe('toploaders and the player card', () => {
  const me = { nickname: 'mingi', level: 3, title: 'Fan', pct: 12, badges: [] as string[], showcase: [] as never[] };
  it('flag off: the showcase text of today and no picker', () => {
    use(UPGRADE_FLAGS_OFF);
    const h = html(createElement(MeCard, { me, own: true }));
    expect(h).toContain('Star any card in your collection to show it here.');
    expect(h).not.toContain('toploaders');
  });
  it('flag on: the picker button needs the client of the new routes', () => {
    use(ON);
    expect(html(createElement(MeCard, { me, own: true }))).toContain('Your showcase is picked from your starred cards');
    expect(html(createElement(ToploaderPicker, { current: [], onSaved: vi.fn() }))).toBe('');
    Object.assign(ctx, { kcu: {} });
    expect(html(createElement(ToploaderPicker, { current: [], onSaved: vi.fn() }))).toContain('Choose your 3 toploaders');
    Object.assign(ctx, { kcu: null });
  });
});

describe('the sheet of a panorama the player lacks', () => {
  it('lists its parts and says what is missing', () => {
    use(ON);
    const pano = slim.panos[0];
    if (!pano) return;
    const h = html(createElement(PanoMissingBody, { pano }));
    expect(h).toMatch(/\d of \d parts\. Missing: part \d\/\d, \w+/);
    expect(h).toContain('kc-missing');
  });
});

describe('the friends panel rule (CONTRACT section 10)', () => {
  it('social-hidden on: the panel needs invites; the Everyone ranking stays hidden either way', () => {
    use(UPGRADE_FLAGS_OFF);
    Object.assign(ctx, { socialHidden: true });
    expect(html(createElement(RankingView))).not.toContain('id="rk-tab"');
    const off = html(createElement(RankingView));
    use({ ...UPGRADE_FLAGS_OFF, invites: true });
    Object.assign(ctx, { socialHidden: true });
    const on = html(createElement(RankingView));
    expect(on).not.toContain('id="rk-tab"');
    expect(on.length).toBeGreaterThan(off.length);
    Object.assign(ctx, { socialHidden: false });
  });
});
