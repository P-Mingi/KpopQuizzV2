// G4 (owner, 2026-12-14, ads in Europe): with NET_QUIZ_SIDE_AD_CONSENT_REGIONS on, a refusal of Google's consent message still gets a limited ad, never
// personalised (lib/cards/ads.ts consentAllows and adPersonalisation). Both privacy pages that promised "If you refuse, no ad is requested" say so with the
// flag on, in the same words; with the flag off each page is today's, byte for byte.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/copy/hub/h1';
import { adPersonalisation, adsContext, consentAllows, deviceStorageAllowed, limitedAdsOn } from '@/lib/cards/ads';
import { KPOP_ADS_PRIVACY, P3_REFUSAL_LIMITED, P3_REFUSAL_OFF, kpopAdsPrivacy } from '@/lib/privacy/kpop-ads-privacy';
import { PRIVACY_SECTIONS, privacyAdsFor } from '@/lib/site/hub/network-page';

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => ({}), createServiceRoleClient: () => ({}) }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const HUB_REFUSAL_OFF = ' If you refuse, no ad is requested and the button to watch an ad stays hidden.';
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

async function render(site: 'kpop' | 'hub', env: Record<string, string>): Promise<string> {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
  vi.stubEnv('SITE_ID', '');
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const mod = site === 'kpop' ? await import('@/app/(site)/privacy/page') : await import('@/app/sites/[site]/privacy/page');
  return renderToStaticMarkup(createElement(mod.default));
}

describe('the flag, read one way', () => {
  it('on for 1 or true only, as every flag of the ads', () => {
    for (const v of ['1', 'true']) expect(limitedAdsOn(v), v).toBe(true);
    for (const v of [undefined, '', '0', 'false', 'yes', 'on', 'TRUE']) expect(limitedAdsOn(v), String(v)).toBe(false);
  });
});

describe('kpopquiz.org /privacy, Advertising', () => {
  it('flag off: today\'s section, the very same object', () => {
    expect(kpopAdsPrivacy(false)).toBe(KPOP_ADS_PRIVACY);
    expect(KPOP_ADS_PRIVACY.p3.endsWith(P3_REFUSAL_OFF)).toBe(true);
  });
  it('flag on: only the last sentence of p3 changes, to the limited ad', () => {
    const on = kpopAdsPrivacy(true);
    expect(Object.keys(on)).toEqual(Object.keys(KPOP_ADS_PRIVACY));
    for (const k of Object.keys(KPOP_ADS_PRIVACY) as (keyof typeof KPOP_ADS_PRIVACY)[]) if (k !== 'p3') expect(on[k], k).toBe(KPOP_ADS_PRIVACY[k]);
    expect(on.p3).toBe(KPOP_ADS_PRIVACY.p3.slice(0, -P3_REFUSAL_OFF.length) + P3_REFUSAL_LIMITED);
    expect(on.p3).not.toContain('If you refuse, no ad is requested');
  });
  it('the served page follows the flag; off it renders the same markup as unset', async () => {
    const unset = await render('kpop', {});
    expect(await render('kpop', { NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '0' })).toBe(unset);
    expect(text(unset)).toContain(P3_REFUSAL_OFF.trim());
    const on = text(await render('kpop', { NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '1' }));
    expect(on).toContain(P3_REFUSAL_LIMITED.trim());
    expect(on).not.toContain(P3_REFUSAL_OFF.trim());
  });
});

describe('bunnyverse.org /privacy, Advertising', () => {
  it('flag off: the very same sections object', () => {
    expect(privacyAdsFor(PRIVACY_SECTIONS, false)).toBe(PRIVACY_SECTIONS);
    expect(COPY['privacy.ads.p3'].endsWith(HUB_REFUSAL_OFF)).toBe(true);
  });
  it('flag on: the ads section reads privacyUp.ads.p3 in place of privacy.ads.p3, every other section is the same object', () => {
    const on = privacyAdsFor(PRIVACY_SECTIONS, true);
    expect(on).toHaveLength(PRIVACY_SECTIONS.length);
    on.forEach((s, i) => { if (s.title !== 'privacy.ads.title') expect(s, s.title).toBe(PRIVACY_SECTIONS[i]); });
    const keys = (secs: typeof PRIVACY_SECTIONS): string[] => secs.find((s) => s.title === 'privacy.ads.title')!.blocks.map((b) => (b.kind === 'p' ? b.key : b.kind));
    expect(keys(on)).toEqual(keys(PRIVACY_SECTIONS).map((k) => (k === 'privacy.ads.p3' ? 'privacyUp.ads.p3' : k)));
  });
  it('the new line is the hub\'s p3 with the kpopquiz.org sentence on a refusal, in the plain voice', () => {
    expect(COPY['privacyUp.ads.p3']).toBe(COPY['privacy.ads.p3'].slice(0, -HUB_REFUSAL_OFF.length) + P3_REFUSAL_LIMITED);
    // The forbidden characters (long and middle dash, ellipsis, curly quotes), built from their code points so that this file holds none of them.
    const forbidden = new RegExp(`[${[0x2014, 0x2013, 0x2026, 0x2018, 0x2019, 0x201c, 0x201d].map((c) => String.fromCharCode(c)).join('')}]`);
    expect(COPY['privacyUp.ads.p3']).not.toMatch(forbidden);
  });
  it('the served page follows the flag; off it renders the same markup as unset', async () => {
    const unset = await render('hub', {});
    expect(await render('hub', { NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '0' })).toBe(unset);
    expect(text(unset)).toContain(HUB_REFUSAL_OFF.trim());
    const on = text(await render('hub', { NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '1' }));
    expect(on).toContain(P3_REFUSAL_LIMITED.trim());
    expect(on).not.toContain('If you refuse, no ad is requested');
  });
});

describe('each word of the new sentence is true of the code', () => {
  const ENV = { NET_CARDS_ADS: '1', NEXT_PUBLIC_NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456', NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '1' };
  const refused = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': false, '3': false, '4': false } } };
  it('"an ad can still be requested": a refusal lets the request go once answered; "never personalised": the mode stays non personalised', () => {
    const ctx = adsContext(ENV, 'DE', 'hub');
    expect(consentAllows(ctx, refused)).toBe(true);
    expect(adPersonalisation(refused, { knownMinor: ctx.knownMinor })).toBe('non_personalised');
  });
  it('"no ad is requested before you answer" stays true with the flag on, and nothing is stored on a refusal', () => {
    const ctx = adsContext(ENV, 'DE', 'hub');
    expect(consentAllows(ctx, null)).toBe(false);
    expect(consentAllows(ctx, { gdprApplies: true, eventStatus: 'cmpuishown', purpose: { consents: {} } })).toBe(false);
    expect(deviceStorageAllowed(ctx, refused)).toBe(false);
  });
});
