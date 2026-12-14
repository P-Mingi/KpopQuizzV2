// KpopCards CARDS-WEEK1: the UI and route proofs. Bonus pack (cause: no path from the lobby to a bonus opening), guest button, local time, texts removed,
// age note, odds caption, social flag, idol quiz links, quiet hours by zone.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { meetIdol } from '@/lib/cards/kc-idol';
import { specOf } from '@/lib/cards/kc-open';
import { kcPath } from '@/lib/cards/kc-paths';
import { clockIn, weekdayIn } from '@/lib/cards/local-time';
import { pushQuiet, mayPush } from '@/lib/cards/push-quiet';
import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';
import { restingLine } from '@/lib/cards/economy';
import { fixtureCatalog } from '@/lib/cards/ui-fixture';
import { createMockApi, fixtureWorld } from '@/lib/kpopcards/mock-api';
import { isApiError } from '@/lib/kpopcards/contract';

import type { AdsContext } from '@/lib/cards/ads';

const slim = buildSlim(buildFixtureCatalog());
const ctx: Record<string, unknown> = {
  status: 'guest', now: null, catalog: slim, owned: new Map(), lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: null, lobby: null,
  state: null, fixture: false, demo: true, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null, newSet: new Set(),
  socialHidden: false,
};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { CardsFaq } from './cards-faq';
import { LobbyView } from './lobby-view';
import { OddsBox } from './odds-box';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const lobbyHtml = (): string => renderToStaticMarkup(createElement(LobbyView, { odds: null, ads: ADS_OFF, dailyGuest: { slug: 'twice', name: 'TWICE' } }));
const text = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'");
const FAN = new RegExp(`${'Paris time'}|passport|Something shines|timer packs today`, 'i');

describe('point 2: the bonus pack', () => {
  it('cause: the opening address knew no bonus source (specOf answered null), the server and the mock did', async () => {
    expect(specOf({ segments: ['bonus'] })).toEqual({ kind: 'bonus' });
    expect(kcPath.open('bonus')).toBe('/kpopcards/open/bonus');
    const api = createMockApi({ world: fixtureWorld(fixtureCatalog()), example: true, nickname: 'mingi' });
    expect(api.finishQuizOfDay()).toBe(true);
    const st = await api.state();
    expect(isApiError(st) ? 0 : st.bonusLeft).toBe(1);
    const r = await api.open({ key: 'a1b2c3d4-0000-4000-8000-000000000001', source: 'bonus' });
    expect(isApiError(r)).toBe(false);
    const again = await api.open({ key: 'a1b2c3d4-0000-4000-8000-000000000002', source: 'bonus' });
    expect(isApiError(again) ? again.error : 'ok').toBe('bonus');
  });
  it('the lobby shows "Bonus pack ready" with an Open button only when a bonus pack waits', async () => {
    const api = createMockApi({ world: fixtureWorld(fixtureCatalog()), example: true, nickname: 'mingi' });
    api.finishQuizOfDay();
    const st = await api.state();
    if (isApiError(st)) throw new Error('state');
    Object.assign(ctx, { status: 'ready', lobby: st, state: st, now: Date.now(), demo: false });
    const html = lobbyHtml();
    expect(html).toContain('id="bonus-line"');
    expect(text(html)).toContain('Bonus pack ready');
    expect(html).toMatch(/id="bonus-btn"[^>]*>Open<\/button>/);
    Object.assign(ctx, { lobby: { ...st, bonusLeft: 0 } });
    expect(lobbyHtml()).not.toContain('bonus-line');
    Object.assign(ctx, { status: 'guest', lobby: null, state: null, now: null, demo: true });
  });
});

describe('points 1, 5, 6, 9: lobby texts', () => {
  it('the guest main button offers a free pack when the demo is on, and no banned text remains', () => {
    const html = lobbyHtml();
    // UX-1 Q4: the one button of the guest card says "Open my free pack" (it said "Open a free pack, no account needed").
    expect(text(html)).toContain('Open my free pack');
    expect(text(html)).toContain('No account needed.');
    expect(text(html)).toContain('KpopCards is for players aged 15 and up.');
    expect(text(html)).not.toMatch(FAN);
  });
  it('the FAQ states the age line and never says Paris time or passport', () => {
    const faq = text(renderToStaticMarkup(createElement(CardsFaq)));
    expect(faq).toContain('KpopCards is for players aged 15 and up.');
    expect(faq).not.toMatch(FAN);
  });
  it('the drop table has a caption and column scopes', () => {
    const html = renderToStaticMarkup(createElement(OddsBox, { odds: null }));
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
  });
});

describe('point 3: local time', () => {
  const t = Date.parse('2026-12-10T00:05:00Z');
  it('the same instant reads in each zone', () => {
    expect(clockIn(t, 'Europe/Paris')).toBe('01:05');
    expect(clockIn(t, 'America/Los_Angeles')).toBe('16:05');
    expect(weekdayIn(t, 'America/Los_Angeles')).toBe('Wednesday');
  });
  it('the resting line carries the local time and never "Paris"', () => {
    const line = restingLine({ timerLeft: 0, stock: 0, cap: 5 }, '16:05') ?? '';
    expect(line).toContain('Your stack fills up again at 16:05, your time.');
    expect(line).not.toMatch(/Paris/);
  });
});

describe('point 4: quiet hours in the player zone', () => {
  const at = Date.parse('2026-12-10T09:00:00Z'); // Paris 10:00, Los Angeles 01:00, Tokyo 18:00
  it('quiet in the night of the player, open in the day, Paris when the zone is unknown', () => {
    expect(pushQuiet(at, 'America/Los_Angeles')).toBe(true);
    expect(pushQuiet(at, 'Asia/Tokyo')).toBe(false);
    expect(pushQuiet(at)).toBe(false);
    expect(pushQuiet(at, 'Not/AZone')).toBe(false);
    expect(mayPush(at, null, '2026-12-10', 'America/Los_Angeles')).toBe(false);
  });
});

describe('point 7: "New to you: meet {name}"', () => {
  const cards = [{ n: 1, entity: 'idol:a' }, { n: 2, entity: 'idol:a' }, { n: 3, entity: 'idol:b' }];
  const row = (n: number, entity: string, isNew: boolean, name: string) => ({ isNew, card: { n, kind: 'idol' as const, entity, name } });
  it('a new idol gets the link to its page, whether or not owned already holds the new card', () => {
    const rows = [row(1, 'idol:a', true, 'Jisoo Kim')];
    expect(meetIdol(rows, cards, { has: () => false }, false)).toEqual({ name: 'Jisoo Kim', href: '/kpopcards/idol/jisoo-kim' });
    expect(meetIdol(rows, cards, { has: (n: number) => n === 1 }, false)).toEqual({ name: 'Jisoo Kim', href: '/kpopcards/idol/jisoo-kim' });
  });
  it('no link for a card that is not new, an idol already owned through another card, or a demo pack', () => {
    expect(meetIdol([row(1, 'idol:a', false, 'Jisoo Kim')], cards, { has: () => true }, false)).toBeNull();
    expect(meetIdol([row(2, 'idol:a', true, 'Jisoo Kim')], cards, { has: (n: number) => n === 1 || n === 2 }, false)).toBeNull();
    expect(meetIdol([row(1, 'idol:a', true, 'Jisoo Kim')], cards, { has: () => false }, true)).toBeNull();
  });
});
