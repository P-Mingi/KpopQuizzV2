// Bunnyverse Cards, lane B: the ads layer. Hidden with no publisher id; no blanket child or teen tag, a known minor only; consent regions fail closed; the
// grant is called only from adViewed; a dismissed ad grants nothing; no ad available hides the button.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import { adPersonalisation, adsContext, ATTR_AGE_TREATMENT, ATTR_UNDER_AGE, bannerAttributes, bannerState, consentAllows, createRewardController, deviceStorageAllowed, scriptAttributes } from './ads';

import type { RewardBreak, RewardState } from './ads';

const ENV = { NET_CARDS_ADS: '1', NEXT_PUBLIC_NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456', NEXT_PUBLIC_CARDS_BANNER_SLOT: '1234567890' };

describe('context', () => {
  it('no publisher id, or a flag off, or another site: disabled, no script attributes', () => {
    expect(adsContext({ ...ENV, NEXT_PUBLIC_ADSENSE_PUB_ID: undefined }, 'FR', 'hub').enabled).toBe(false);
    expect(adsContext({ ...ENV, NEXT_PUBLIC_ADSENSE_PUB_ID: 'pub-1234567890123456' }, 'FR', 'hub').enabled).toBe(false);
    expect(adsContext({ ...ENV, NET_CARDS_ADS: '0' }, 'FR', 'hub').enabled).toBe(false);
    expect(adsContext({ ...ENV, NEXT_PUBLIC_NET_CARDS_ADS: undefined }, 'FR', 'hub').enabled).toBe(false);
    expect(adsContext(ENV, 'FR', 'kpop').enabled).toBe(false);
    expect(adsContext(ENV, 'FR', 'anime').enabled).toBe(false);
    const off = adsContext({}, 'FR', 'hub');
    expect(scriptAttributes(off)).toBeNull();
    expect(bannerAttributes(off)).toBeNull();
  });
  it('a bad banner slot is dropped, the rewarded button does not need it', () => {
    const c = adsContext({ ...ENV, NEXT_PUBLIC_CARDS_BANNER_SLOT: 'abc' }, 'FR', 'hub');
    expect(c.enabled).toBe(true);
    expect(c.bannerSlot).toBeNull();
  });
  it('owner 2026-11-20: no country is tagged under age or child directed; the tag is for a KNOWN minor only', () => {
    for (const c of ['US', 'us', 'JP', 'FR', null, undefined, '', 'XYZ']) {
      const u = adsContext(ENV, c, 'hub');
      expect(u.knownMinor, String(c)).toBe(false);
      const a = scriptAttributes(u)!;
      expect(ATTR_UNDER_AGE in a, String(c)).toBe(false);
      expect([...Object.keys(a), ...Object.keys(bannerAttributes(u)!)].some((k) => /child|teen|under-age|age-treatment/.test(k)), String(c)).toBe(false);
    }
    const minor = adsContext(ENV, 'JP', 'hub', { knownMinor: true });
    expect(minor.knownMinor).toBe(true);
    // Both age tags on the H5 script tag (Google applies the most conservative one), the current one on the banner unit ("in every tag").
    expect(scriptAttributes(minor)![ATTR_AGE_TREATMENT]).toBe('1');
    expect(scriptAttributes(minor)![ATTR_UNDER_AGE]).toBe('1');
    expect(bannerAttributes(minor)![ATTR_AGE_TREATMENT]).toBe('1');
    expect(scriptAttributes(adsContext(ENV, 'JP', 'hub'))!.src).toBe('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456');
  });
  // Until 2026-12-12 three names were listed for the owner as unconfirmed. They are now read on Google's pages (the addresses are in the header of ads.ts).
  it('the names Google documents, each in one place', async () => {
    const src = (await import('node:fs')).readFileSync('src/lib/cards/ads.ts', 'utf8');
    for (const v of ['data-tag-for-age-treatment', 'data-tag-for-under-age-of-consent', 'data-adbreak-test']) expect(src.split(`'${v}'`).length - 1, v).toBe(1);
    expect(ATTR_AGE_TREATMENT).toBe('data-tag-for-age-treatment');
    expect(scriptAttributes(adsContext({ ...ENV, NEXT_PUBLIC_CARDS_ADS_TEST: '1' }, 'US', 'hub'))!['data-adbreak-test']).toBe('on');
    expect('data-adbreak-test' in scriptAttributes(adsContext(ENV, 'US', 'hub'))!).toBe(false);
    for (const page of ['answer/9955214', 'answer/9009582', 'answer/9042142', 'answer/10762946', 'funding-choices/fc-api-docs']) expect(src, page).toContain(page);
  });
  it('the binder banner: the slot of NEXT_PUBLIC_CARDS_BANNER_SLOT and nothing else is needed, approval of H5 Games Ads included', () => {
    const c = adsContext(ENV, 'US', 'hub');
    expect(c.rewarded).toBe(false);
    expect(bannerAttributes(c)).toEqual({ 'data-ad-client': 'ca-pub-1234567890123456', 'data-ad-slot': '1234567890', 'data-ad-format': 'auto', 'data-full-width-responsive': 'true' });
    expect(bannerAttributes(adsContext({ ...ENV, NEXT_PUBLIC_CARDS_BANNER_SLOT: '' }, 'US', 'hub'))).toBeNull();
    expect(bannerAttributes(adsContext({ ...ENV, NEXT_PUBLIC_CARDS_ADS_TEST: '1' }, 'US', 'hub'))!['data-adtest']).toBe('on');
  });
  it('an empty unit is hidden: unfilled and unfill-optimized are empty, filled shows, no answer waits', () => {
    expect([null, 'filled', 'unfilled', 'unfill-optimized'].map(bannerState)).toEqual(['waiting', 'filled', 'empty', 'empty']);
  });
  it('the rewarded ad needs the owner\'s word that Google approved H5 Games Ads (CARDS_H5_ADS), on top of the ad flags', () => {
    expect(adsContext({ ...ENV, CARDS_H5_ADS: '1' }, 'US', 'hub').rewarded).toBe(true);
    for (const v of [undefined, '', '0', 'no']) expect(adsContext({ ...ENV, CARDS_H5_ADS: v }, 'US', 'hub').rewarded, String(v)).toBe(false);
    expect(adsContext({ CARDS_H5_ADS: '1' }, 'US', 'hub').rewarded).toBe(false);
    expect(adsContext({ ...ENV, CARDS_H5_ADS: '1' }, 'US', 'kpop').rewarded).toBe(false);
  });
  it('consent regions: EEA, UK, Switzerland and an unknown country need the CMP; the US and Japan do not', () => {
    for (const c of ['FR', 'DE', 'NO', 'IS', 'GB', 'CH', null]) expect(adsContext(ENV, c, 'hub').consentRequired, String(c)).toBe(true);
    for (const c of ['US', 'JP', 'KR', 'BR']) expect(adsContext(ENV, c, 'hub').consentRequired, c).toBe(false);
  });
});

describe('consent', () => {
  const fr = adsContext(ENV, 'FR', 'hub');
  const us = adsContext(ENV, 'US', 'hub');
  it('no ad request in a consent region before the CMP answers or without purpose 1', () => {
    expect(consentAllows(fr, null)).toBe(false);
    expect(consentAllows(fr, { eventStatus: 'cmpuishown', purpose: { consents: { '1': true } } })).toBe(false);
    expect(consentAllows(fr, { eventStatus: 'useractioncomplete', purpose: { consents: { '1': false } } })).toBe(false);
    expect(consentAllows(fr, { eventStatus: 'useractioncomplete', purpose: { consents: { '1': true } } })).toBe(true);
    expect(consentAllows(fr, { gdprApplies: false })).toBe(true);
  });
  it('outside the regions no CMP is needed', () => { expect(consentAllows(us, null)).toBe(true); });
  // G4 (owner, 2026-12-14, ads in Europe): with NET_QUIZ_SIDE_AD_CONSENT_REGIONS on, the hub follows the side ad's rule.
  it('flag on: once the CMP answered, a refusal still lets the request go (Google\'s limited ads), never before an answer, never personalised, nothing stored', () => {
    const lim = adsContext({ ...ENV, NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '1' }, 'FR', 'hub');
    const unknown = adsContext({ ...ENV, NET_QUIZ_SIDE_AD_CONSENT_REGIONS: 'true' }, null, 'hub');
    expect(lim.limitedAds).toBe(true);
    expect(unknown).toMatchObject({ consentRequired: true, limitedAds: true });
    const refused = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': false, '3': false, '4': false } } };
    for (const ctx of [lim, unknown]) {
      expect(consentAllows(ctx, null)).toBe(false);
      expect(consentAllows(ctx, { eventStatus: 'cmpuishown', purpose: { consents: { '1': false } } })).toBe(false);
      expect(consentAllows(ctx, refused)).toBe(true);
      expect(consentAllows(ctx, { eventStatus: 'tcloaded', purpose: { consents: {} } })).toBe(true);
      expect(deviceStorageAllowed(ctx, refused)).toBe(false);
      expect(deviceStorageAllowed(ctx, { eventStatus: 'useractioncomplete', purpose: { consents: { '1': true } } })).toBe(true);
    }
    expect(adPersonalisation(refused)).toBe('non_personalised');
    expect(adPersonalisation(refused, { knownMinor: true })).toBe('non_personalised');
  });
  it('flag off (unset, 0, empty or any other value): the context is today\'s key for key, and a refusal requests nothing', () => {
    for (const v of [undefined, '0', '', 'yes', 'on']) expect(adsContext({ ...ENV, NET_QUIZ_SIDE_AD_CONSENT_REGIONS: v }, 'FR', 'hub'), String(v)).toEqual(fr);
    expect(fr).not.toHaveProperty('limitedAds');
    expect(consentAllows(fr, { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': false } } })).toBe(false);
    expect(deviceStorageAllowed(fr, { eventStatus: 'useractioncomplete', purpose: { consents: { '1': true } } })).toBe(true);
  });
});

describe('rewarded flow', () => {
  function setup(opts: { ticket?: string | null } = {}) {
    let brk: RewardBreak | null = null;
    const states: RewardState[] = [];
    const grant = vi.fn(async () => undefined);
    const ticket = vi.fn(async () => (opts.ticket === undefined ? 't1' : opts.ticket));
    const adBreak = vi.fn((o: RewardBreak) => { brk = o; });
    const c = createRewardController({ adBreak, ticket, grant, onState: (s) => states.push(s) });
    return { c, get brk() { return brk!; }, states, grant, ticket, adBreak };
  }
  it('no ad available (adBreakDone without beforeReward): hidden, no ticket, no grant', () => {
    const s = setup();
    s.c.probe();
    s.brk.adBreakDone({ breakStatus: 'noAdPreloaded' });
    expect(s.states).toEqual(['hidden']);
    expect(s.ticket).not.toHaveBeenCalled();
    expect(s.grant).not.toHaveBeenCalled();
  });
  it('H5 Games Ads not approved, or no ad: whatever status Google answers (notReady, noAdPreloaded and the others), the button stays hidden, no ticket, no grant, no loop', () => {
    for (const breakStatus of ['notReady', 'noAdPreloaded', 'timeout', 'error', 'frequencyCapped', 'ignored', 'invalid', 'other', undefined]) {
      const s = setup();
      s.c.probe();
      s.brk.adBreakDone(breakStatus === undefined ? {} : { breakStatus });
      expect(s.states, String(breakStatus)).toEqual(['hidden']);
      expect(s.adBreak, String(breakStatus)).toHaveBeenCalledTimes(1);
      expect(s.ticket).not.toHaveBeenCalled();
      expect(s.grant).not.toHaveBeenCalled();
    }
  });
  it('Google never answers, or the API throws: nothing is ever offered, and a press does nothing', async () => {
    const silent = setup();
    silent.c.probe();
    silent.c.agree();
    await silent.c.click();
    expect(silent.states).toEqual([]);
    expect(silent.ticket).not.toHaveBeenCalled();
    const states: RewardState[] = [];
    const broken = createRewardController({ adBreak: () => { throw new Error('blocked'); }, ticket: async () => 't', grant: async () => undefined, onState: (x) => states.push(x) });
    expect(() => broken.probe()).not.toThrow();
    expect(states).toEqual(['hidden']);
  });
  it('an ad that fails while showing (error, timeout: neither viewed nor dismissed) gives nothing and the button looks for the next one, never stuck', async () => {
    const s = setup();
    s.c.probe();
    s.brk.beforeReward(vi.fn());
    s.c.agree();
    await s.c.click();
    expect(s.states.at(-1)).toBe('busy');
    s.brk.adBreakDone({ breakStatus: 'error' });
    expect(s.grant).not.toHaveBeenCalled();
    expect(s.adBreak).toHaveBeenCalledTimes(2);
    s.brk.adBreakDone({ breakStatus: 'noAdPreloaded' });
    expect(s.states.at(-1)).toBe('hidden');
  });
  it('an ad is offered: ready; click takes a ticket, then shows; adViewed grants once with that ticket', async () => {
    const s = setup();
    s.c.probe();
    const show = vi.fn();
    s.brk.beforeReward(show);
    expect(s.states).toEqual(['ready']);
    s.c.agree();
    await s.c.click();
    expect(s.ticket).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledTimes(1);
    expect(s.grant).not.toHaveBeenCalled();
    s.brk.adViewed();
    expect(s.grant).toHaveBeenCalledWith('t1');
    s.brk.adViewed();
    expect(s.grant).toHaveBeenCalledTimes(1);
  });
  it('a dismissed ad grants nothing', async () => {
    const s = setup();
    s.c.probe();
    s.brk.beforeReward(vi.fn());
    s.c.agree();
    await s.c.click();
    s.brk.adDismissed();
    s.brk.adBreakDone({ breakStatus: 'dismissed' });
    expect(s.grant).not.toHaveBeenCalled();
  });
  it('no ticket (daily limit): hidden, the ad is never shown', async () => {
    const s = setup({ ticket: null });
    s.c.probe();
    const show = vi.fn();
    s.brk.beforeReward(show);
    s.c.agree();
    await s.c.click();
    expect(show).not.toHaveBeenCalled();
    expect(s.states.at(-1)).toBe('hidden');
  });
  it('the grant is reached from adViewed only', () => {
    const src = readFileSync('src/lib/cards/ads.ts', 'utf8');
    expect(src.match(/d\.grant\(/g)?.length).toBe(1);
    expect(src.slice(src.indexOf('adViewed: () => {'), src.indexOf('adDismissed: () => {'))).toContain('d.grant(');
  });
});
