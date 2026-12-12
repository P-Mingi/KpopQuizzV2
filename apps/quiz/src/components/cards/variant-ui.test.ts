// CARDS-UPGRADE-1 lane I: the screens read variantView(card) (binder pocket label, a missing variant card hidden, the detail line, no photo credit) and the quiz shelf
// is mounted on the collection page only with NET_CARDS_NEW_TYPES. A card with no variant renders exactly as today (the pins of upgrade-flags-off.test.ts hold the rest).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildDetail } from '@/lib/cards/ui-detail';
import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';
import { hiddenInBinder, variantView } from '@/lib/cards/ui-model-ext';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';
import { VARIANT_LABEL } from '@/lib/kpopcards/new-types-data';

import type { AdsContext } from '@/lib/cards/ads';
import type { SlimCard } from '@/lib/cards/ui-types';
import type { CardVariant } from '@/lib/kpopcards/upgrade-contract';

const cat = buildFixtureCatalog();
const slim = buildSlim(cat);
const ctx: Record<string, unknown> = {};
const nav = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() };
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => nav, useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards/collection' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));
vi.mock('./types-quiz-shelf', () => ({ TypesQuizShelf: () => createElement('div', { 'data-shelf': 'quiz' }, 'SHELF') }));

import { BinderView } from './binder-view';
import { CardDetail } from './card-detail';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const idols = slim.cards.filter((c) => c.kind === 'idol');
const [A, B, C] = [idols[0]!, idols[1]!, idols[2]!];

/** The catalog where card `a` carries `va` and card `b` carries `vb` (the rest has no variant). */
const withVariants = (map: ReadonlyMap<number, CardVariant>): typeof slim => {
  const tag = (c: SlimCard): SlimCard => (map.has(c.n) ? { ...c, variant: map.get(c.n)! } : c);
  return { ...slim, cards: slim.cards.map(tag), items: slim.items.map((i) => (i.locked ? i : { ...i, card: tag(i.card) })) };
};
const setCtx = (catalog: typeof slim, ownedNs: number[], upgrade = UPGRADE_FLAGS_OFF): void => {
  Object.assign(ctx, {
    status: 'ready', now: 0, catalog, owned: new Map(ownedNs.map((n) => [n, { copies: 1, fav: false }])), lastPack: null, byN: new Map(catalog.cards.map((c) => [c.n, c])),
    toast: vi.fn(), kc: null, lobby: null, state: null, fixture: false, demo: false, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(),
    toggleFav: vi.fn(), recycle: vi.fn(), api: null, newSet: new Set(), socialHidden: false, panoByP: new Map(), panoOwned: new Set(), upgrade, kcu: null,
  });
};
const binder = (): string => renderToStaticMarkup(createElement(BinderView, { ads: ADS_OFF, only: null }));
const pockets = (html: string): number => (html.match(/class="pocket"/g) ?? []).length;

describe('variantView and hiddenInBinder', () => {
  it('a card with no variant has no view and is never hidden', () => {
    expect(variantView(A)).toBeNull();
    expect(hiddenInBinder(A, false)).toBe(false);
    expect(hiddenInBinder(A, true)).toBe(false);
  });
  it('a variant card is hidden only while the player does not own it', () => {
    for (const v of ['birthday', 'debut', 'fact', 'quiz'] as const) {
      expect(hiddenInBinder({ variant: v }, false)).toBe(true);
      expect(hiddenInBinder({ variant: v }, true)).toBe(false);
    }
  });
});

describe('the binder reads variantView', () => {
  beforeEach(() => { Object.keys(ctx).forEach((k) => delete ctx[k]); });
  it('an owned variant card shows its label in the pocket foot and in its aria-label', () => {
    setCtx(withVariants(new Map([[A.n, 'birthday']])), [A.n]);
    const html = binder();
    expect(html).toContain(`<span class="chip-var">${VARIANT_LABEL.birthday}</span>`);
    expect(html).toContain(`, ${VARIANT_LABEL.birthday}, 1 copy`);
  });
  it('a missing variant card has no pocket (hideWhenMissing), the other cards stay', () => {
    setCtx(slim, []);
    const plain = binder();
    expect(plain).toContain(`/c/${B.num}`);
    setCtx(withVariants(new Map([[B.n, 'fact']])), []);
    const html = binder();
    expect(html).not.toContain(`/c/${B.num}`);
    expect(html).toContain(`/c/${A.num}`);
    expect(html).not.toContain('chip-var');
    expect(pockets(html)).toBeGreaterThan(0);
  });
  it('the same card, once owned, is back', () => {
    setCtx(withVariants(new Map([[B.n, 'fact']])), [B.n]);
    const html = binder();
    expect(html).toContain(`/c/${B.num}`);
    expect(html).toContain(`<span class="chip-var">${VARIANT_LABEL.fact}</span>`);
  });
  it('a card with no variant renders exactly as with the seam unused', () => {
    setCtx(slim, [A.n, C.n]);
    const html = binder();
    expect(html).not.toContain('chip-var');
    expect(html).not.toContain('kcu-types-ui');
    expect(html).not.toContain('data-shelf');
  });
});

describe('the quiz shelf is mounted by the collection page only with NET_CARDS_NEW_TYPES', () => {
  beforeEach(() => { Object.keys(ctx).forEach((k) => delete ctx[k]); });
  it('flag off: no shelf', () => {
    setCtx(slim, [A.n]);
    expect(binder()).not.toContain('data-shelf');
  });
  it('flag on: the shelf is below the binder, before the footer', () => {
    setCtx(slim, [A.n], { ...UPGRADE_FLAGS_OFF, newTypes: true });
    const html = binder();
    expect(html).toContain('data-shelf="quiz"');
    expect(html.indexOf('data-shelf')).toBeLessThan(html.indexOf('class="foot"'));
  });
  it('flag on, one group page: no shelf (it lives on the whole collection)', () => {
    setCtx(slim, [A.n], { ...UPGRADE_FLAGS_OFF, newTypes: true });
    const sec = slim.sections[0]!.id;
    expect(renderToStaticMarkup(createElement(BinderView, { ads: ADS_OFF, only: sec }))).not.toContain('data-shelf');
  });
});

describe('the card page reads variantView', () => {
  const detail = (variant: CardVariant | null) => {
    setCtx(slim, [A.n]);
    const d = buildDetail(cat, A.num, null)!;
    const card = variant ? { ...d.props.card!, variant } : d.props.card!;
    return renderToStaticMarkup(createElement(CardDetail, { ...d.props, card, backCredit: 'Photo by Test Person, CC BY 4.0', credit: createElement('p', { className: 'credit-probe' }, 'CREDIT-PROBE') }));
  };
  beforeEach(() => { Object.keys(ctx).forEach((k) => delete ctx[k]); });
  it('a birthday card shows its tag and its detail line, and keeps its credit', () => {
    const html = detail('birthday');
    expect(html).toContain(`<span class="tag tag-var">${VARIANT_LABEL.birthday}</span>`);
    expect(html).toContain('<p class="d-variant">Birthday edition.');
    expect(html).toContain('CREDIT-PROBE');
    expect(html).toContain('Photo credit');
  });
  it('a fact card drops the photo credit on the page and on the back (noCredit)', () => {
    const html = detail('fact');
    expect(html).not.toContain('CREDIT-PROBE');
    expect(html).not.toContain('Photo credit');
    expect(html).not.toContain('Test Person');
    expect(html).toContain(`<span class="tag tag-var">${VARIANT_LABEL.fact}</span>`);
  });
  it('a quiz card also has no credit', () => {
    expect(detail('quiz')).not.toContain('CREDIT-PROBE');
  });
  it('a detail line that is null prints no paragraph', () => {
    // A fact card of a fixture idol has no sourced fact: its line is null, so no empty paragraph.
    const html = detail('fact');
    expect(html).not.toContain('<p class="d-variant"></p>');
  });
  it('no variant: no tag, no line, the credit is there as today', () => {
    const html = detail(null);
    expect(html).not.toContain('tag-var');
    expect(html).not.toContain('d-variant');
    expect(html).toContain('CREDIT-PROBE');
    expect(html).toContain('Photo credit');
  });
});
