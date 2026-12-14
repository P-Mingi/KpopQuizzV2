// ADS-CARDS-1: the OFF state. Owner rule: NET_CARDS_ADS and NEXT_PUBLIC_NET_CARDS_ADS stay unset until bunnyverse.org is ready, so no ad shows on KpopCards and the
// binder banner slot stays empty. This proves it end to end on the server render: the env gives a disabled context (even with a publisher id and a slot id set),
// the ad components draw nothing, no ad script or ad unit is made, and the binder and lobby carry no ad markup.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ uid: null as string | null }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-vercel-ip-country': 'FR' }) }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'hub' }));
vi.mock('@/lib/cards/api', () => ({ sessionUserId: async () => h.uid }));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: async () => false }));
vi.mock('@/components/cards/cards-font', () => ({ cardsFace: { variable: 'bvc-card-var' }, cardsMono: { variable: 'bvc-mono-var' }, cardsUi: { variable: 'bvc-ui-var' } }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/kpopcards', useRouter: () => ({ replace: () => undefined, push: () => undefined }), useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error('NEXT_HTTP_ERROR_FALLBACK;404'); },
}));

import { BinderBanner, RewardedAdButton } from '@/components/cards-bridge/ads-client';
import { adsContext, bannerAttributes, scriptAttributes } from '@/lib/cards/ads';
import { readAdsContext } from '@/lib/cards/ads-server';
import { cardsAdsOn, cardsAdsPublicOn } from '@/lib/cards/flags';
import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';
import { BinderView } from './binder-view';
import { CardsProvider } from './cards-provider';
import { LobbyView } from './lobby-view';

const KEYS = ['NET_CARDS', 'NET_CARDS_ADS', 'NEXT_PUBLIC_NET_CARDS_ADS', 'NEXT_PUBLIC_ADSENSE_PUB_ID', 'NEXT_PUBLIC_CARDS_BANNER_SLOT', 'CARDS_UI_FIXTURE', 'ADMIN_USER_IDS', 'CARDS_H5_ADS'] as const;
const saved: Record<string, string | undefined> = {};
// Everything else is configured as in production (publisher id and slot id present): only the two ad flags are unset.
beforeEach(() => {
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  process.env.NET_CARDS = '1';
  process.env.NEXT_PUBLIC_ADSENSE_PUB_ID = 'ca-pub-1234567890123456';
  process.env.NEXT_PUBLIC_CARDS_BANNER_SLOT = '1234567890';
  h.uid = null;
});
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

const slim = buildSlim(buildFixtureCatalog());
const wrap = (el: React.ReactElement): string => renderToStaticMarkup(createElement(CardsProvider, { catalog: slim, fixture: false, children: el }));
const AD_MARKUP = /adsbygoogle|cards-banner|cards-ad-button|cards-ad-intro|ad-banner|class="adslot"|googlesyndication|fundingchoices|tile ad|Watch an ad/;

describe('both ad flags unset (the shipped state)', () => {
  it('the server and public switches are off', () => {
    expect(cardsAdsOn()).toBe(false);
    expect(cardsAdsPublicOn()).toBe(false);
  });
  it('the server makes a disabled context, whoever asks, and no ad script or ad unit exists', async () => {
    for (const uid of [null, 'player-9']) {
      h.uid = uid;
      const ctx = await readAdsContext();
      expect(ctx.enabled).toBe(false);
      expect(scriptAttributes(ctx)).toBeNull();
      expect(bannerAttributes(ctx)).toBeNull();
    }
  });
  it('one flag alone is not enough, on either side', () => {
    const base = { NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456', NEXT_PUBLIC_CARDS_BANNER_SLOT: '1234567890' };
    expect(adsContext({ ...base, NET_CARDS_ADS: '1' }, 'FR', 'hub').enabled).toBe(false);
    expect(adsContext({ ...base, NEXT_PUBLIC_NET_CARDS_ADS: '1' }, 'FR', 'hub').enabled).toBe(false);
    expect(adsContext(base, 'FR', 'hub').enabled).toBe(false);
  });
  it('the binder banner and the rewarded button draw nothing for the disabled context, even with a slot id', async () => {
    const ctx = await readAdsContext();
    expect(ctx.bannerSlot).toBe('1234567890');
    expect(renderToStaticMarkup(createElement(BinderBanner, { ctx }))).toBe('');
    expect(renderToStaticMarkup(createElement(RewardedAdButton, { ctx, onGranted: () => undefined }))).toBe('');
  });
  it('the binder page and the lobby carry no ad markup (not a banner, not a placeholder, not an ad tile)', async () => {
    const ctx = await readAdsContext();
    expect(wrap(createElement(BinderView, { ads: ctx }))).not.toMatch(AD_MARKUP);
    expect(wrap(createElement(LobbyView, { odds: null, ads: ctx }))).not.toMatch(AD_MARKUP);
  });
});

// Owner, 2026-12-12: the banner can go live before Google approves H5 Games Ads (the rewarded ad). Until CARDS_H5_ADS=1 nothing offers a rewarded ad.
describe('the ad flags on, H5 Games Ads not approved yet (CARDS_H5_ADS unset)', () => {
  const REWARD_MARKUP = /cards-ad-button|cards-ad-intro|tile ad|Watch an ad|Sign in to watch/;
  it('the context is enabled and not rewarded; the banner has its unit, with no H5 name on it', async () => {
    process.env.NET_CARDS_ADS = '1';
    process.env.NEXT_PUBLIC_NET_CARDS_ADS = '1';
    const ctx = await readAdsContext();
    expect(ctx.enabled).toBe(true);
    expect(ctx.rewarded).toBe(false);
    expect(bannerAttributes(ctx)).toEqual({ 'data-ad-client': 'ca-pub-1234567890123456', 'data-ad-slot': '1234567890', 'data-ad-format': 'auto', 'data-full-width-responsive': 'true' });
    expect(wrap(createElement(LobbyView, { odds: null, ads: ctx }))).not.toMatch(REWARD_MARKUP);
    expect(renderToStaticMarkup(createElement(RewardedAdButton, { ctx, onGranted: () => undefined }))).toBe('');
    process.env.CARDS_H5_ADS = '1';
    expect((await readAdsContext()).rewarded).toBe(true);
  });
  it('CARDS_H5_ADS alone turns nothing on', async () => {
    process.env.CARDS_H5_ADS = '1';
    const ctx = await readAdsContext();
    expect(ctx.enabled).toBe(false);
    expect(ctx.rewarded).toBe(false);
  });
});
