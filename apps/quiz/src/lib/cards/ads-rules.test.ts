// Launch polish, lane ADS: Google's rules for a rewarded ad and the owner's rules for consent and age, ONE TEST EACH, so a change that breaks a rule names it.
//   R1 only the official rewarded formats: no reward for a normal ad or a click       R5 no incentive outside the game
//   R2 the player chooses: the screen before each ad, with the link to the odds      R6 one consent tool only: Google's (TCF)
//   R3 never an automatic start                                                      R7 personalised only with consent
//   R4 packs and cards won by an ad cannot be traded or transferred                  R8 a KNOWN minor is tagged; the site knows no age today
//   R9 the flags off give nothing                                                    R10 the provider is interchangeable behind one interface
//   R11 one ad gives 50 KEPT shards, never a pack, never free shards (ADS-READY-1)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { AdIntro, BinderBanner, RewardedAdButton } from '@/components/cards-bridge/ads-client';
import { AD_GRANT_FN, AD_SHARDS, adRewardMode, adRewardsPerDay } from './ad-reward';
import { craftView, economySentences, walletView } from './economy';
import { SHARD_PACK_COST } from './rules';
import { KC } from '@/lib/kpopcards/contract';

import {
  AD_BOX_LINE, AD_BOX_NONE, AD_COPY, adCopy, AD_BOX_SIGNED_OUT, AD_INTRO_BODY, AD_INTRO_ODDS_PATH, AD_INTRO_TITLE, AD_KEPT_CHIP, AD_KEPT_PACK_LINE, AD_PILL_CHIP, adBackIn, adToastCap, AD_TOAST_GRANTED, AD_TOAST_SOON, adLeftLine, AD_PROVIDER_PATH, ATTR_NPA_UNKNOWN, ATTR_UNDER_AGE, adMinSeconds, adPersonalisation, adProviderOf, adsContext, ATTR_AGE_TREATMENT, createRewardController, isKnownMinor,
  scriptAttributes,
} from './ads';

import type { AdsContext, RewardBreak, RewardState } from './ads';

const SRC = path.resolve(__dirname, '../..');
const REPO = path.resolve(SRC, '../../..');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');
const ENV_ON = { NET_CARDS_ADS: '1', NEXT_PUBLIC_NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456' };
const ON: AdsContext = adsContext(ENV_ON, 'FR', 'hub');

function files(dir: string, keep: (f: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p, keep) : keep(p) ? [p] : [];
  });
}
const isSource = (f: string): boolean => /\.(ts|tsx|css)$/.test(f) && !/\.test\.tsx?$/.test(f);

function setup(opts: { ticket?: string | null } = {}) {
  let brk: RewardBreak | null = null;
  const states: RewardState[] = [];
  const grant = vi.fn(async () => undefined);
  const ticket = vi.fn(async () => (opts.ticket === undefined ? 't1' : opts.ticket));
  const adBreak = vi.fn((o: RewardBreak) => { brk = o; });
  const c = createRewardController({ adBreak, ticket, grant, onState: (s) => states.push(s) });
  return { c, get brk() { return brk!; }, states, grant, ticket, adBreak };
}

describe('R1 only the official rewarded formats: never a reward for a normal ad or a click', () => {
  it('the only ad request the controller makes is type reward', () => {
    const s = setup();
    s.c.probe();
    expect(s.adBreak).toHaveBeenCalledTimes(1);
    expect(s.adBreak.mock.calls[0]![0].type).toBe('reward');
    expect(new Set(read('lib/cards/ads.ts').match(/type: '[a-z]+'/g))).toEqual(new Set(["type: 'reward'"]));
  });
  it('every Google event but adViewed grants nothing: offered, dismissed, done with any status, even a status that says viewed', async () => {
    const s = setup();
    s.c.probe();
    s.brk.beforeReward(vi.fn());
    s.c.agree();
    await s.c.click();
    s.brk.adDismissed();
    for (const breakStatus of ['viewed', 'dismissed', 'noAdPreloaded', 'timeout', 'error', 'frequencyCapped', 'ignored', 'other', 'notReady', 'invalid']) s.brk.adBreakDone({ breakStatus });
    expect(s.grant).not.toHaveBeenCalled();
  });
  it('the display banner and the consent code never reach the ticket or claim routes: no reward for a normal ad or a click', () => {
    const src = read('components/cards-bridge/ads-client.tsx');
    const banner = src.slice(src.indexOf('export function BinderBanner'));
    expect(banner).not.toMatch(/api\/cards\/ad|grant|claim|ticket/);
    expect(src.match(/post\('\/api\/cards\/ad\/[a-z]+'/g)).toEqual(["post('/api/cards/ad/ticket'", "post('/api/cards/ad/claim'"]);
    expect(src).not.toMatch(/adClicked|adClick\b/i);
  });
  it('the claim is reached from adViewed only', () => {
    const src = read('lib/cards/ads.ts');
    expect(src.match(/d\.grant\(/g)).toHaveLength(1);
    expect(src.slice(src.indexOf('adViewed: () => {'), src.indexOf('adDismissed: () => {'))).toContain('d.grant(');
  });
});

describe('R2 the player chooses to watch: a screen before each ad says "Watch an ad, get 50 shards" with a link to the odds', () => {
  it('the screen says it and links to the odds page, which exists', () => {
    expect(AD_INTRO_TITLE).toBe('Watch an ad, get 50 shards');
    expect(AD_INTRO_BODY).toBe("That's one pack. Shards from ads open packs, and the cards in those packs stay with you.");
    expect(AD_INTRO_ODDS_PATH).toBe('/kpopcards/odds');
    expect(existsSync(path.join(SRC, 'app/sites/[site]/(hub)/kpopcards/odds/page.tsx'))).toBe(true);
    const html = renderToStaticMarkup(createElement(AdIntro, { onWatch: () => undefined, onClose: () => undefined, left: 2, cap: 3 }));
    expect(html).toContain('Watch an ad, get 50 shards');
    expect(html).toContain('That&#x27;s one pack. Shards from ads open packs, and the cards in those packs stay with you.');
    expect(html).toContain(AD_KEPT_CHIP);
    expect(html).toContain('2 of 3 ads left today');
    expect(html).toMatch(/href="[^"]*\/kpopcards\/odds"/);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Not now');
  });
  it('the ad button opens that screen; only the screen\'s own Watch button starts an ad, and the answer "Not now" starts none', () => {
    const src = read('components/cards-bridge/ads-client.tsx');
    expect(src).toContain('onClick={open}');
    expect(src).toContain('onClick={onWatch}');
    expect(src).toContain('onClick={onClose}');
    expect(src).toContain('onClose={close}');
    expect(src.match(/\.click\(\)/g)).toHaveLength(1);
    expect(src.slice(src.indexOf('const watch = useCallback'), src.indexOf('if (!ctx.enabled || !shown'))).toContain('ctl.current?.agree(); void ctl.current?.click()');
  });
  it('a click without the player\'s yes does nothing: no ticket, no ad; the yes is good for one ad only', async () => {
    const s = setup();
    s.c.probe();
    const show = vi.fn();
    s.brk.beforeReward(show);
    await s.c.click();
    expect(s.ticket).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
    s.c.agree();
    await s.c.click();
    expect(show).toHaveBeenCalledTimes(1);
    s.brk.adDismissed();
    s.brk.adBreakDone({ breakStatus: 'dismissed' });
    s.brk.beforeReward(show);
    await s.c.click();
    expect(show).toHaveBeenCalledTimes(1);
    expect(s.ticket).toHaveBeenCalledTimes(1);
  });
  it('the lobby says the same words (from the constants of ads.ts) and the tile has no pack in it', () => {
    const lobby = read('components/cards/lobby-view.tsx');
    expect(lobby).toContain('ad.boxLine');
    expect(AD_BOX_LINE).toBe('Watch an ad, get 50 shards. You choose to watch.');
    expect(lobby).not.toMatch(/Two ads open a pack/);
    const live = lobby.split('\n').find((l) => l.includes('<RewardedAdButton'))!;
    expect(live.replace(/reward=\{[^}]*\}/, '')).not.toMatch(/shards/);
  });
});

describe('R3 never an automatic start', () => {
  it('probing and being offered an ad never shows it and never asks for a ticket', () => {
    const s = setup();
    s.c.probe();
    const show = vi.fn();
    s.brk.beforeReward(show);
    s.brk.adBreakDone({});
    expect(show).not.toHaveBeenCalled();
    expect(s.ticket).not.toHaveBeenCalled();
    expect(s.grant).not.toHaveBeenCalled();
    expect(s.states).toEqual(['ready']);
  });
  it('the components call no ad function on their own: the show function runs only inside click(), and the page never clicks the button on load', () => {
    const src = read('lib/cards/ads.ts');
    expect(src.match(/fn\(\)/g)).toHaveLength(1);
    expect(src.slice(src.indexOf('const click = async'))).toContain('fn()');
    const lobby = read('components/cards/lobby-view.tsx');
    // The packs page presses the ad button only from the player's own press of the main button, which opens the screen (R2), never from an effect.
    expect(lobby.match(/adBtn\.current\?\.click\(\)/g)).toHaveLength(1);
    expect(lobby).toMatch(/else if \(main\.kind === 'ad'\) adBtn\.current\?\.click\(\)/);
  });
});

describe('R4 packs and cards won by an ad cannot be traded or transferred: there is no trade, gift or transfer to block', () => {
  const API = path.join(SRC, 'app/api/cards');
  const WORDS = /trade|gift|transfer|swap|send|give|donat|exchange|offer/i;
  it('no route of /api/cards moves anything between players', () => {
    const dirs = files(API, (f) => /route\.ts$/.test(f)).map((f) => path.relative(API, f));
    expect(dirs.length).toBeGreaterThan(20);
    expect(dirs.filter((d) => WORDS.test(d))).toEqual([]);
  });
  it('no cards SQL function takes a second player or is named for a trade, gift or transfer', () => {
    const dir = path.join(REPO, 'docs/pending-migrations/cards');
    const sql = readdirSync(dir).filter((f) => /^\d{3}-.*\.sql$/.test(f) && !f.includes('rollback')).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const names = [...sql.matchAll(/create (?:or replace )?function public\.([a-z_0-9]+)\(([^)]*)\)/gi)].map((m) => ({ name: m[1]!, args: m[2]! }));
    expect(names.length).toBeGreaterThan(40);
    expect(names.filter((f) => WORDS.test(f.name))).toEqual([]);
    // An argument that names a second player (a recipient, a target user, a sender) would be the start of a transfer.
    expect(names.filter((f) => /p_(to|from|target|recipient|receiver|sender|other)_?user|p_(to|from|recipient|receiver|sender)\b/i.test(f.args))).toEqual([]);
  });
  it('the friends feature (codes, wish lists, the ranking) writes no wallet, pack or card of anyone', () => {
    const sql = readFileSync(path.join(REPO, 'docs/pending-migrations/cards/112-social.sql'), 'utf8');
    for (const fn of ['cards_friend_code_new', 'cards_friend_redeem', 'cards_friend_remove', 'cards_friends']) {
      const start = sql.indexOf(`function public.${fn}(`);
      expect(start, fn).toBeGreaterThan(-1);
      const body = sql.slice(start, sql.indexOf('$f$;', sql.indexOf('as $f$', start) + 6));
      expect(body, fn).not.toMatch(/(update|delete from)\s+public\.cards_(wallets|owned|packs|ad_events|ad_tickets|crafts)/i);
      expect(body, fn).not.toMatch(/insert into\s+public\.cards_(owned|packs|ad_events|ad_tickets|crafts)/i);
      // The one write to a wallet is the caller's own empty wallet, created only when missing.
      for (const m of body.matchAll(/insert into public\.cards_wallets[^;]*;/gi)) expect(m[0], fn).toMatch(/values \(p_user,[^;]*on conflict \(user_id\) do nothing/);
    }
  });
  it('a craft and a recycle act on the caller\'s own wallet only (the routes take no user id from the body)', () => {
    for (const r of ['craft', 'recycle', 'open']) expect(read(`app/api/cards/${r}/route.ts`), r).not.toMatch(/body\.(user|userId|to|recipient|target)\b/);
  });
});

describe('R5 no incentive outside the game', () => {
  const SRC_FILES = files(SRC, isSource);
  it('no page, component or copy asks anyone to watch ads or click ads to support the site', () => {
    const hits = SRC_FILES.filter((f) => /(watch|view|click|see|open)\s+(the\s+|our\s+|some\s+)?ads?\b[^.\n]{0,40}\b(support|help)\b|\b(support|help)\s+(us|the site|the team|kpopquiz|bunnyverse)\b[^.\n]{0,40}\bads?\b/i.test(readFileSync(f, 'utf8')));
    expect(hits.map((f) => path.relative(SRC, f))).toEqual([]);
  });
  it('the rewarded ad is offered inside the cards game only: no other page or component reads the ad client or the ad routes', () => {
    const users = SRC_FILES.filter((f) => /components\/cards-bridge\/ads-client|api\/cards\/ad\/(ticket|claim|grant)/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f));
    for (const u of users) expect(u, u).toMatch(/^(components\/cards\/|components\/cards-bridge\/|lib\/cards\/|lib\/kpopcards\/|app\/api\/cards\/)/);
  });
});

describe('R6 one consent tool only: Google\'s (TCF)', () => {
  it('no other consent or cookie vendor is in the code', () => {
    const vendors = /cookiebot|onetrust|usercentrics|didomi|iubenda|quantcast|osano|termly|cookieyes|complianz|trustarc|axeptio|cookie-?script|klaro|tarteaucitron|sourcepoint|consentmanager/i;
    const hits = files(SRC, isSource).filter((f) => vendors.test(readFileSync(f, 'utf8')));
    expect(hits.map((f) => path.relative(SRC, f))).toEqual([]);
  });
  // Owner's note of 2026-12-12: Google's page (developers.google.com/funding-choices/fc-api-docs) says the AdSense code already on the page shows the message
  // published in AdSense. The separate script this layer loaded is gone; the message still is the only consent tool, and an ad still waits for its answer.
  it('no consent script of ours: the AdSense code carries the message, and the TCF API is read in one component', () => {
    expect(files(SRC, isSource).filter((f) => /fundingchoicesmessages/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f))).toEqual([]);
    const users = files(SRC, isSource).filter((f) => /__tcfapi/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f));
    expect(users).toEqual(['components/ads/quiz-side-rail.tsx', 'components/cards-bridge/ads-client.tsx']);
  });
  it('the AdSense code loads in every country (Google decides who sees a message), and in the consent regions every ad request is paused before the script and until the answer', () => {
    for (const c of ['FR', 'JP', null]) expect(scriptAttributes(adsContext(ENV_ON, c, 'hub')), String(c)).not.toBeNull();
    expect(adsContext(ENV_ON, 'FR', 'hub').consentRequired).toBe(true);
    expect(adsContext(ENV_ON, null, 'hub').consentRequired).toBe(true);
    const src = read('components/cards-bridge/ads-client.tsx');
    const consent = src.slice(src.indexOf('export function useAdConsent'), src.indexOf('function useAdScript'));
    expect(consent).not.toMatch(/if \(!ctx\.consentRequired\) \{ setOk\(true\); return; \}/);
    const pause = consent.indexOf('if (ctx.consentRequired) q.pauseAdRequests = 1;');
    expect(pause).toBeGreaterThan(0);
    expect(consent.indexOf('q.requestNonPersonalizedAds = 1;')).toBeGreaterThan(0);
    expect(consent.indexOf('addScript(attrs)')).toBeGreaterThan(pause);
    expect(consent).not.toContain('pauseAdRequests = 0');
    // The requests resume in one place, after the test of the answer; the H5 preload and the unit come after it too.
    const run = src.slice(src.indexOf('function useAdScript'), src.indexOf('async function post('));
    const gate = run.indexOf('if (!allowed) { if (ctx.consentRequired) q.pauseAdRequests = 1; return; }');
    expect(gate).toBeGreaterThan(0);
    for (const later of ['q.pauseAdRequests = 0;', 'w.adConfig({', 'setLoaded(true)']) expect(run.indexOf(later), later).toBeGreaterThan(gate);
    expect(src.match(/pauseAdRequests = 0/g)).toHaveLength(1);
    expect(run).toContain('return loaded && allowed;');
  });
});

describe('R7 personalised ads only with consent, otherwise non personalised', () => {
  const full = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true, '3': true, '4': true } } };
  it('only the consent for purposes 1, 3 and 4 personalises; everything else does not, in any country', () => {
    expect(adPersonalisation(full)).toBe('personalised');
    for (const tc of [null, {}, { gdprApplies: false }, { ...full, eventStatus: 'cmpuishown' }, { ...full, purpose: { consents: { '1': true, '3': true } } }, { ...full, purpose: { consents: { '1': true, '3': false, '4': true } } }]) {
      expect(adPersonalisation(tc), JSON.stringify(tc)).toBe('non_personalised');
    }
  });
  it('the browser asks for non personalised ads unless that mode says personalised, and the tag says so when there is no signal at all', () => {
    const src = read('components/cards-bridge/ads-client.tsx');
    expect(src).toContain("requestNonPersonalizedAds = mode === 'personalised' ? 0 : 1");
    expect(scriptAttributes(ON)![ATTR_NPA_UNKNOWN]).toBe('true');
    expect(src).toContain('adPersonalisation(tc, { knownMinor: ctx.knownMinor })');
  });
});

describe('R8 a player the site KNOWS to be under 18 is tagged (no personalised ads); no blanket tagging', () => {
  it('a known minor is tagged under age on the tag and never personalised, even with every consent', () => {
    const minor = adsContext(ENV_ON, 'FR', 'hub', { knownMinor: true });
    expect(scriptAttributes(minor)![ATTR_UNDER_AGE]).toBe('1');
    expect(scriptAttributes(minor)![ATTR_AGE_TREATMENT]).toBe('1');
    expect(adPersonalisation({ gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true, '3': true, '4': true } } }, { knownMinor: minor.knownMinor })).toBe('non_personalised');
  });
  it('an adult, an unknown age and every country carry no under age tag', () => {
    for (const c of ['FR', 'US', 'JP', null]) for (const t of [ATTR_UNDER_AGE, ATTR_AGE_TREATMENT]) expect(t in scriptAttributes(adsContext(ENV_ON, c, 'hub'))!, String(c)).toBe(false);
  });
  it('isKnownMinor: under 18 in whole years only; an age the site does not hold is not a minor', () => {
    expect(isKnownMinor(17)).toBe(true);
    expect(isKnownMinor(0)).toBe(true);
    for (const a of [18, 19, 40, null, undefined, Number.NaN, -1, Infinity]) expect(isKnownMinor(a), String(a)).toBe(false);
  });
  it('the site holds no age of any player today: the profile has no birth, age or minor column and the ads context says no minor', async () => {
    const dir = path.join(REPO, 'supabase/migrations');
    const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const blocks = [...sql.matchAll(/(?:create table (?:if not exists )?(?:public\.)?profiles\s*\(|alter table (?:if exists )?(?:public\.)?profiles\b)[^;]*;/gi)].map((m) => m[0]);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.filter((b) => /\b(birth|birthdate|birth_date|date_of_birth|dob|age|age_range|age_band|is_minor|minor|over_?18|under_?18)\b/i.test(b))).toEqual([]);
    vi.resetModules();
    vi.doMock('next/headers', () => ({ headers: async () => new Headers({ 'x-vercel-ip-country': 'FR' }) }));
    vi.stubEnv('NET_CARDS_ADS', '1');
    vi.stubEnv('NEXT_PUBLIC_NET_CARDS_ADS', '1');
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    vi.stubEnv('SITE_ID', '');
    vi.stubEnv('NEXT_PUBLIC_ADSENSE_PUB_ID', 'ca-pub-1234567890123456');
    const { readAdsContext } = await import('./ads-server');
    const c = await readAdsContext();
    expect(c.enabled).toBe(true);
    expect(c.knownMinor).toBe(false);
    vi.unstubAllEnvs();
    vi.doUnmock('next/headers');
  });
});

describe('R9 the flags off give nothing: no script, no CMP, no tag, no button, no banner', () => {
  const offs: Array<[string, Parameters<typeof adsContext>[0]]> = [
    ['no flags', {}],
    ['NET_CARDS_ADS only', { NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456' }],
    ['NEXT_PUBLIC_NET_CARDS_ADS only', { NEXT_PUBLIC_NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456' }],
    ['both flags, no publisher id', { NET_CARDS_ADS: '1', NEXT_PUBLIC_NET_CARDS_ADS: '1' }],
    ['both flags, a malformed publisher id', { NET_CARDS_ADS: '1', NEXT_PUBLIC_NET_CARDS_ADS: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'pub-1234567890123456' }],
    ['the publisher id alone (the verification variable never turns ads on)', { NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456' }],
  ];
  it.each(offs)('%s: disabled, no script attributes, nothing rendered', (_n, env) => {
    const c = adsContext(env, 'FR', 'hub');
    expect(c.enabled).toBe(false);
    expect(scriptAttributes(c)).toBeNull();
    expect(renderToStaticMarkup(createElement(RewardedAdButton, { ctx: c, onGranted: () => undefined }))).toBe('');
    expect(renderToStaticMarkup(createElement(BinderBanner, { ctx: c }))).toBe('');
  });
  it('kpopquiz.org and the anime build never get an ad, flags on or not', () => {
    expect(adsContext(ENV_ON, 'FR', 'kpop').enabled).toBe(false);
    expect(adsContext(ENV_ON, 'FR', 'anime').enabled).toBe(false);
  });
  it('no layout, page or head loads the ad script by itself: only lib/cards/ads.ts holds their addresses (ads-client.tsx writes the tag from them)', () => {
    const hits = files(SRC, (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f)).filter((f) => /googlesyndication|fundingchoices|adsbygoogle\.js/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f));
    expect(hits).toEqual(['lib/cards/ads.ts']);
  });
});

describe('R10 the provider is interchangeable behind one interface', () => {
  it('AdSense uses the web claim; AppLixir, later, uses the signed callback (SSV route, off); anything else is AdSense', () => {
    expect(AD_PROVIDER_PATH).toEqual({ adsense: 'claim', applixir: 'ssv' });
    expect(adProviderOf(undefined)).toBe('adsense');
    expect(adProviderOf('adsense')).toBe('adsense');
    expect(adProviderOf('applixir')).toBe('applixir');
    expect(adProviderOf('whatever')).toBe('adsense');
  });
  it('the minimum seconds before a claim: default 15, from 5 to 120, a bad value is the default', () => {
    expect(adMinSeconds(undefined)).toBe(15);
    expect(adMinSeconds('30')).toBe(30);
    expect(adMinSeconds('1')).toBe(5);
    expect(adMinSeconds('500')).toBe(120);
    for (const bad of ['', 'x', '-5', '1.5', '1000']) expect(adMinSeconds(bad), bad).toBe(15);
  });
  it('the signed callback path of LAUNCH-PREP is still there and stays off by its own flag', () => {
    expect(statSync(path.join(SRC, 'app/api/cards/ad/ssv/route.ts')).isFile()).toBe(true);
    expect(read('app/api/cards/ad/ssv/route.ts')).toContain('adPacksOn(env())');
  });
});

describe('R11 one ad gives 50 KEPT shards: never a pack, never free shards, up to CARDS_AD_REWARDS_PER_DAY a day, only if the player chooses', () => {
  const SRC_FILES = files(SRC, isSource);
  it('the amount is one constant: KC.AD_SHARDS, AD_SHARDS and the price of a shard pack are 50, and every line of ads.ts is built from it', () => {
    expect([KC.AD_SHARDS, AD_SHARDS, SHARD_PACK_COST, KC.SHARD_PACK]).toEqual([50, 50, 50, 50]);
    expect(AD_INTRO_TITLE).toBe(`Watch an ad, get ${AD_SHARDS} shards`);
    expect(AD_TOAST_GRANTED).toBe('+50 shards from the ad.');
    expect(AD_PILL_CHIP).toBe('50 from ads');
    expect(AD_BOX_SIGNED_OUT).toBe('Watch an ad, get 50 shards. Sign in to watch.');
    expect(AD_BOX_NONE).toBe('No ads left today. More after midnight.');
    // UX-1 Q19 (prototype B, W7): a countdown to the reset instead of "Back after midnight, Paris time."
    expect(adToastCap((5 * 60 + 12) * 60000)).toBe('No more ads today. New ads in 5 h 12 min.');
    expect([adBackIn(12 * 60000), adBackIn(3 * 3600000), adBackIn(1), adBackIn(0), adBackIn((60 + 0.5) * 60000)]).toEqual(['New ads in 12 min', 'New ads in 3 h', 'New ads in 1 min', 'New ads in 1 min', 'New ads in 1 h 1 min']);
    expect(adToastCap(3600000)).not.toMatch(/Paris|midnight/);
    expect(AD_TOAST_SOON).toBe("That ad ended too soon to count. Nothing was given.");
    expect(AD_KEPT_PACK_LINE).toBe('From shards that stay with you: these cards stay with you too.');
    expect([adLeftLine(2, 3), adLeftLine(1, 3), adLeftLine(0, 3)]).toEqual(['2 of 3 ads left today', 'Your last ad today', 'Your last ad today']);
    const ads = read('lib/cards/ads.ts');
    const code = ads.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/\b(?:5|50)\b[^\n]*shards?|shards?[^\n]*\b50\b/);
  });
  it('no player-facing line says an ad gives a pack, and the retired shard settings are gone', () => {
    const bad = /(ads?|advert\w*)[^.\n`'"]{0,30}\b(gives?|for|earns?)\b[^.\n`'"]{0,20}\b(1|one|a) packs?\b/i;
    const retired = /\bCARDS_AD_SHARDS\b|\bCARDS_ADS_PER_DAY\b|\badShards\b/;
    // The two places that may say "gives 1 pack" are the lever's own sentences (CARDS_AD_REWARD=pack), each inside a branch on the mode (checked by R12).
    const LEVER = ['components/cards/cards-faq.tsx', 'lib/cards/economy.ts'];
    for (const f of LEVER) expect(read(f), f).toMatch(/(?:adRewardMode\([^)]*\) === 'pack'|adReward === 'pack')/);
    const hits = SRC_FILES.filter((f) => !LEVER.includes(path.relative(SRC, f))).filter((f) => [bad, retired].some((re) => re.test(readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')))).map((f) => path.relative(SRC, f));
    expect(hits).toEqual([]);
  });
  it('the ad grant gives shards, not packs: both routes call cards_ad_shards_grant by default; the pack of 121 is the lever, CARDS_AD_REWARD=pack, and nothing else names it', () => {
    expect(AD_GRANT_FN).toEqual({ shards: 'cards_ad_shards_grant', pack: 'cards_ad_pack_grant' });
    expect([adRewardMode({}), adRewardMode({ CARDS_AD_REWARD: 'shards' }), adRewardMode({ CARDS_AD_REWARD: 'pack' }), adRewardMode({ CARDS_AD_REWARD: ' PACK ' }), adRewardMode({ CARDS_AD_REWARD: 'packs' })]).toEqual(['shards', 'shards', 'pack', 'pack', 'shards']);
    for (const r of ['app/api/cards/ad/claim/route.ts', 'app/api/cards/ad/ssv/route.ts']) {
      const src = read(r);
      expect(src, r).toContain('AD_GRANT_FN[');
      expect(src, r).not.toMatch(/rpc\('cards_ad_pack_grant'/);
    }
    const users = SRC_FILES.filter((f) => /cards_ad_pack_grant/.test(readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''))).map((f) => path.relative(SRC, f));
    expect(users).toEqual(['lib/cards/ad-reward.ts']);
  });
  it('an ad never gives free shards: kept shards open packs only, so a craft is refused from the free ones alone (answer key free_shards in the SQL; the page says so)', () => {
    // 50 shards, all kept: nothing is free, so the whole cost is still to find in free shards; 150 shards with 50 kept leave exactly 100 free.
    expect(craftView('C', 50, false, 50).reason).toBe('You need 100 more free shards (100 in all). Kept shards only open packs.');
    expect(craftView('C', 150, false, 50).reason).toBeNull();
    expect(craftView('C', 149, false, 50).reason).toBe('You need 1 more free shards (100 in all). Kept shards only open packs.');
    expect(craftView('C', 40, false, 0).reason).toBe('You need 60 more shards (100 in all).');
    const w = walletView({ shards: 50, shardsKept: 50, adsEnabled: true, adsCap: 3 });
    expect([w.free, w.kept, w.rows.map((r) => r.kind)]).toEqual([0, 50, ['kept']]);
    expect(w.message).toBe('Your kept shards open packs. Recycle duplicates or finish missions to get free shards.');
    expect(w.goes.map((x) => x.a)).toEqual(['Open a pack', 'Craft a missing card']);
    expect(w.goes[1]!.b).toContain('free shards only');
  });
  it('the cap is one helper: CARDS_AD_REWARDS_PER_DAY, else CARDS_AD_PACKS_PER_DAY, else 3, at most 20; the ticket, the lobby count, the claim and the odds sentences all read it', () => {
    expect([adRewardsPerDay({}), adRewardsPerDay({ CARDS_AD_PACKS_PER_DAY: '5' }), adRewardsPerDay({ CARDS_AD_REWARDS_PER_DAY: '4', CARDS_AD_PACKS_PER_DAY: '5' }), adRewardsPerDay({ CARDS_AD_REWARDS_PER_DAY: '0', CARDS_AD_PACKS_PER_DAY: '5' }),
      adRewardsPerDay({ CARDS_AD_REWARDS_PER_DAY: '99' }), adRewardsPerDay({ CARDS_AD_REWARDS_PER_DAY: 'x', CARDS_AD_PACKS_PER_DAY: '6' }), adRewardsPerDay({ CARDS_AD_REWARDS_PER_DAY: 'x' })]).toEqual([3, 5, 4, 0, 20, 6, 3]);
    expect(read('lib/cards/flags.ts')).toContain('CARDS_AD_REWARDS_PER_DAY: process.env.CARDS_AD_REWARDS_PER_DAY');
    expect(read('lib/cards/flags.ts')).toContain('CARDS_AD_PACKS_PER_DAY: process.env.CARDS_AD_PACKS_PER_DAY');
    expect(read('lib/cards/api.ts')).toContain('ads: adsPerDay()');
    expect(read('app/api/cards/ad/ticket/route.ts')).toContain('adRewardsPerDay(');
    expect(read('app/api/cards/ad/claim/route.ts')).toContain('adRewardsPerDay(env)');
    expect(read('lib/cards/ad-claim.ts')).toContain('adRewardsPerDay(env) > 0');
  });
  it('the help data, the odds sentences and the FAQ state the amount and the cap from their helpers', async () => {
    const { helpData } = await import('@/lib/kpopcards/help-data');
    const h = helpData();
    expect(JSON.stringify(h)).toContain('a rewarded ad gives 50 shards, up to 3 a day');
    expect(JSON.stringify(h)).toContain('Shards from ads open packs only');
    expect(h.rules.adsPerDay).toBe(3);
    expect(economySentences(40).ad).toContain('gives 50 shards, up to 3 a day');
    expect(economySentences(40).ad).toContain("Shards from ads open packs only, and the cards in those packs can't be traded or sold.");
    const faq = readFileSync(path.join(SRC, 'components/cards/cards-faq.tsx'), 'utf8');
    expect(faq).toContain('a rewarded ad gives {AD_SHARDS} shards, up to {adsPerDay()} a day');
    vi.stubEnv('CARDS_AD_REWARDS_PER_DAY', '5');
    expect(JSON.stringify(helpData())).toContain('up to 5 a day');
    vi.unstubAllEnvs();
  });
  it('the terms bullet names the shards, not a pack, and says the cards of those packs stay', () => {
    const terms = read('components/hub/legal/hub-legal-pages.tsx');
    expect(terms).toContain('rewarded ad for {AD_SHARDS} shards');
    expect(terms).not.toContain('rewarded ad for a pack');
  });
});

describe('R12 a rewarded ad delivers the reward its screens state: the texts follow the reward the SERVER gives (LobbyState.adReward, CARDS_AD_REWARD)', () => {
  it('shards mode is the default and says 50 shards everywhere the player sees an ad offer', () => {
    for (const m of [undefined, 'shards'] as const) {
      const c = adCopy(m);
      expect(c.title).toBe('Watch an ad, get 50 shards');
      expect(c.toastGranted).toBe('+50 shards from the ad.');
      expect(c.toastCap(5 * 3600000)).toBe('No more ads today. New ads in 5 h.');
      expect(c.tile).toEqual({ n: '+50', unit: 'shards' });
      expect([c.flyTo, c.flyAmount]).toEqual(['pill-shards', 50]);
      expect(c.chip).toBe(AD_KEPT_CHIP);
      expect(c.body).not.toBeNull();
    }
  });
  it('pack mode (the lever) uses the "Today" column of PLAN-auction 1.4: one pack, no shards word, the pack pill', () => {
    const c = adCopy('pack');
    // UX-1 Q19: the cap toast is a countdown (a function of the time left to the reset), the same in both modes
    expect(c.toastCap((5 * 60 + 12) * 60000)).toBe('No more ad packs today. New ads in 5 h 12 min.');
    expect(c.toastCap(60000)).not.toMatch(/shard/i);
    expect({ ...c, toastCap: null }).toEqual({
      title: 'Watch an ad, get 1 pack', body: null, chip: null,
      boxLine: 'Watch an ad, get 1 pack. You choose to watch.', boxSignedOut: 'Watch an ad, get 1 pack. Sign in to watch.', boxNone: 'No ads left today. More after midnight.',
      toastGranted: '+1 pack from the ad.', toastCap: null, tile: { n: '+1', unit: 'pack' }, flyTo: 'pill-packs', flyAmount: 1,
    });
    expect(Object.values({ ...c, tile: '', flyTo: '' }).filter((v) => typeof v === 'string').join(' ')).not.toMatch(/shard/i);
    expect(AD_COPY.pack.boxNone).toBe(AD_COPY.shards.boxNone);
  });
  it('the sheet draws the texts of the mode: shards with the kept chip and body, pack with neither', () => {
    const sh = renderToStaticMarkup(createElement(AdIntro, { onWatch: () => undefined, onClose: () => undefined, left: 2, cap: 3, reward: 'shards' }));
    expect(sh).toContain('Watch an ad, get 50 shards');
    expect(sh).toContain(AD_KEPT_CHIP);
    const pk = renderToStaticMarkup(createElement(AdIntro, { onWatch: () => undefined, onClose: () => undefined, left: 2, cap: 3, reward: 'pack' }));
    expect(pk).toContain('Watch an ad, get 1 pack');
    expect(pk).not.toMatch(/shard|Stays with you|one pack\. /i);
    expect(pk).toContain('2 of 3 ads left today');
  });
  it('the lobby reads the mode from the server state, not from a constant: toast, cap toast, fly target, tile, box lines and the main button', () => {
    const lobby = read('components/cards/lobby-view.tsx');
    expect(lobby).toContain('adCopy(w?.adReward)');
    for (const k of ['ad.toastGranted', 'ad.toastCap', 'ad.flyTo', 'ad.flyAmount', 'ad.tile.n', 'ad.boxSignedOut', 'ad.boxLine', 'ad.boxNone', 'adReward: w?.adReward', "reward={w?.adReward ?? 'shards'}"]) expect(lobby, k).toContain(k);
    expect(lobby).not.toMatch(/AD_TOAST_GRANTED|AD_BOX_LINE|AD_SHARDS/);
    expect(lobby).toContain("if (w?.adReward !== 'pack') window.dispatchEvent(new Event(AD_GRANTED_EVENT))");
    expect(read('lib/kpopcards/server.ts').match(/adReward: adRewardNow\(\)/g)).toHaveLength(3);
    expect(read('lib/kpopcards/contract.ts')).toContain("adReward: 'shards' | 'pack'");
  });
  it('the wallet lists no ad as a source of shards in pack mode', () => {
    expect(read('components/cards/kc-shell.tsx')).toContain("adsEnabled={w.adsEnabled && w.adReward !== 'pack'}");
  });
  it('the server state carries the mode: lobbyState says shards by default and pack only when told', () => {
    expect(read('lib/kpopcards/model.ts')).toContain("adReward: i.adReward === 'pack' ? 'pack' : 'shards'");
    expect(read('lib/kpopcards/server.ts')).toContain("adRewardMode({ CARDS_AD_REWARD: process.env.CARDS_AD_REWARD })");
  });
});

describe('ADS-READY-1 review fixes: KC.AD_SHARDS is AD_SHARDS (one 50), and the too-soon line does not blame the player', () => {
  it('contract.ts takes the amount from rules.ts, it does not write it twice', () => {
    expect(read('lib/kpopcards/contract.ts')).toMatch(/import \{ AD_SHARDS \} from '\.\.\/cards\/rules'/);
    expect(read('lib/kpopcards/contract.ts')).not.toMatch(/AD_SHARDS:\s*50/);
    expect(KC.AD_SHARDS).toBe(AD_SHARDS);
  });
  it('the too-soon toast says the ad was too short, not that the player left it', () => {
    expect(AD_TOAST_SOON).toBe('That ad ended too soon to count. Nothing was given.');
  });
});
