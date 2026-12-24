// ADS-READY-1 part B: every rule of the side ad test that lives in the pure module.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { AD_SCRIPT_BASE, ATTR_AGE_TREATMENT, ATTR_NPA_UNKNOWN, ATTR_UNDER_AGE, CONSENT_COUNTRIES, consentAllows } from '@/lib/cards/ads';
import {
  SIDE_AD, adFormat, advanceVisit, clientMayAsk, columnHalf, formatSize, decideSideEligibility, drawArm, freshVisit, isRobot, isSecondQuizDone, parseEligibility, parseShare, parseVisit, railPlace,
  readVisit, requestAllowed, requestMode, sideAdConfig, sideAdContext, sideAdKnownMinor, sideAdScriptAttrs, sideAdUnitAttrs, sideServerOn, storageAllowed, writeVisit,
} from './quiz-side-ad';

import type { SideAdPublicEnv, Visit } from './quiz-side-ad';

const ID = 'ca-pub-1234567890123456';
const ENV: SideAdPublicEnv = { NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '1234567890', NEXT_PUBLIC_ADSENSE_PUB_ID: ID };
const CFG = sideAdConfig(ENV);
const T0 = 1_800_000_000_000;
const MIN = 60_000;
const FACTS = { site: 'kpop', mode: 'classic', robot: false };

const SRC = path.resolve(__dirname, '../..');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : []; });
}
const OWN = [...files(path.join(SRC, 'lib/ads')), ...files(path.join(SRC, 'components/ads')), path.join(SRC, 'app/api/ads/side-eligibility/route.ts')];

describe('the settings: both flags, a good publisher id and a slot, else nothing', () => {
  it('is active only with the public flag, the id and a 6 to 20 digit slot', () => {
    expect(CFG.active).toBe(true);
    for (const off of [
      { ...ENV, NEXT_PUBLIC_NET_QUIZ_SIDE_AD: undefined }, { ...ENV, NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '0' },
      { ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: undefined }, { ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '12345' }, { ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '1'.repeat(21) }, { ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '12ab56' },
      { ...ENV, NEXT_PUBLIC_ADSENSE_PUB_ID: undefined }, { ...ENV, NEXT_PUBLIC_ADSENSE_PUB_ID: 'pub-1234567890123456' },
    ]) expect(sideAdConfig(off).active, JSON.stringify(off)).toBe(false);
    expect(sideAdConfig({ ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '123456' }).active).toBe(true);
    expect(sideAdConfig({ ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '1'.repeat(20) }).active).toBe(true);
  });
  it('the share is a whole number from 0 to 100, 50 by default', () => {
    expect(parseShare(undefined)).toBe(50);
    expect(parseShare('')).toBe(50);
    expect(parseShare('abc')).toBe(50);
    expect(parseShare('101')).toBe(50);
    expect(parseShare('-5')).toBe(50);
    expect(parseShare('12.5')).toBe(50);
    expect(parseShare('0')).toBe(0);
    expect(parseShare('100')).toBe(100);
    expect(parseShare(' 30 ')).toBe(30);
  });
  it('the test mode adds data-adtest="on" to the unit, and only then', () => {
    expect(sideAdUnitAttrs(CFG)!['data-adtest']).toBeUndefined();
    const t = sideAdConfig({ ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_TEST: '1' });
    expect(sideAdUnitAttrs(t)!['data-adtest']).toBe('on');
  });
});

describe('the server decision', () => {
  const ON = { NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '1' };
  it('answers only with both flags on, on the kpop site', () => {
    expect(sideServerOn(ON, 'kpop')).toBe(true);
    expect(sideServerOn({ ...ON, NET_QUIZ_SIDE_AD: '0' }, 'kpop')).toBe(false);
    expect(sideServerOn({ ...ON, NET_QUIZ_SIDE_AD: undefined }, 'kpop')).toBe(false);
    expect(sideServerOn({ ...ON, NEXT_PUBLIC_NET_QUIZ_SIDE_AD: undefined }, 'kpop')).toBe(false);
    expect(sideServerOn(ON, 'hub')).toBe(false);
    expect(sideServerOn(ON, 'anime')).toBe(false);
  });
  it('a country outside the consent regions is eligible, region other', () => {
    for (const c of ['US', 'us', 'KR', 'BR', 'JP']) expect(decideSideEligibility(ON, c, { admin: false, team: false })).toEqual({ eligible: true, region: 'other' });
  });
  it('every consent country, an unknown or a malformed country is a consent region and not eligible while NET_QUIZ_SIDE_AD_CONSENT_REGIONS is off', () => {
    for (const c of CONSENT_COUNTRIES) expect(decideSideEligibility(ON, c, { admin: false, team: false })).toEqual({ eligible: false, region: 'consent' });
    for (const c of [null, undefined, '', 'XX1', 'a', '??']) expect(decideSideEligibility(ON, c, { admin: false, team: false })).toEqual({ eligible: false, region: 'consent' });
  });
  it('NET_QUIZ_SIDE_AD_CONSENT_REGIONS (1 or true) makes the consent regions eligible, still region consent', () => {
    const flagOn = { ...ON, NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '1' };
    expect(decideSideEligibility(flagOn, 'FR', { admin: false, team: false })).toEqual({ eligible: true, region: 'consent' });
    expect(decideSideEligibility(flagOn, null, { admin: false, team: false })).toEqual({ eligible: true, region: 'consent' });
    expect(decideSideEligibility({ ...ON, NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '0' }, 'FR', { admin: false, team: false }).eligible).toBe(false);
  });
  it('an admin and a Team account are never eligible, in any region, flag on or off', () => {
    for (const env of [ON, { ...ON, NET_QUIZ_SIDE_AD_CONSENT_REGIONS: '1' }]) for (const c of ['US', 'FR', null]) {
      expect(decideSideEligibility(env, c, { admin: true, team: false }).eligible).toBe(false);
      expect(decideSideEligibility(env, c, { admin: false, team: true }).eligible).toBe(false);
    }
  });
  it('the client trusts only the exact shape', () => {
    expect(parseEligibility({ eligible: true, region: 'other' })).toEqual({ eligible: true, region: 'other' });
    expect(parseEligibility({ eligible: 'yes', region: 'other' })).toBeNull();
    expect(parseEligibility({ eligible: true, region: 'EU' })).toBeNull();
    expect(parseEligibility(null)).toBeNull();
    expect(parseEligibility('x')).toBeNull();
  });
});

describe('what the browser checks before it asks', () => {
  it('passes with everything right', () => expect(clientMayAsk(CFG, FACTS)).toBe(true));
  it('each condition alone refuses', () => {
    expect(clientMayAsk(sideAdConfig({ ...ENV, NEXT_PUBLIC_NET_QUIZ_SIDE_AD: undefined }), FACTS)).toBe(false);
    for (const mode of ['daily', 'challenge', 'embed', 'resume', 'ranked', 'duel', 'solo', 'unlimited']) expect(clientMayAsk(CFG, { ...FACTS, mode }), mode).toBe(false);
    expect(clientMayAsk(CFG, { ...FACTS, mode: 'relaxed' })).toBe(true);
    expect(clientMayAsk(CFG, { ...FACTS, site: 'hub' })).toBe(false);
    expect(clientMayAsk(CFG, { ...FACTS, site: 'anime' })).toBe(false);
    expect(clientMayAsk(CFG, { ...FACTS, robot: true })).toBe(false);
  });
  it('robots: webdriver, a robot user agent, or no navigator', () => {
    expect(isRobot({ webdriver: true, userAgent: 'Mozilla/5.0 Chrome/120' })).toBe(true);
    for (const ua of ['Googlebot/2.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'Mozilla/5.0 HeadlessChrome/120', 'Mozilla/5.0 Chrome-Lighthouse', 'Mediapartners-Google', 'Slurp', 'facebookexternalhit/1.1', 'curl/8']) expect(isRobot({ webdriver: false, userAgent: ua }), ua).toBe(true);
    expect(isRobot({ webdriver: false, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' })).toBe(false);
    expect(isRobot(null)).toBe(true);
  });
  it('the tier is one of the four and leaves a right gutter of at least 300 + 48 + 24 beside the playing column', () => {
    expect(SIDE_AD.TIERS).toContain(SIDE_AD.TIER);
    expect(SIDE_AD.MIN_GUTTER).toBe(372);
    expect((SIDE_AD.TIER - 2 * SIDE_AD.STAGE_HALF) / 2).toBeGreaterThanOrEqual(SIDE_AD.MIN_GUTTER);
    const smaller = SIDE_AD.TIERS.filter((t) => t < SIDE_AD.TIER);
    for (const t of smaller) expect((t - 2 * SIDE_AD.STAGE_HALF) / 2, `tier ${t}`).toBeLessThan(SIDE_AD.MIN_GUTTER);
  });
});

describe('the visit', () => {
  const rnd = (x: number) => () => x;
  it('a new visit holds the first quiz and draws nothing', () => {
    const a = advanceVisit(null, 'q1', T0, rnd(0), 50);
    expect(a.visit).toEqual({ v: 1, quizzes: ['q1'], arm: null, shown: false, last: T0 });
    expect(a.isNew).toBe(true);
    expect(a.index).toBe(1);
    expect(a.steps).toEqual([]);
    expect(a.wantsAd).toBe(false);
  });
  it('the arm is drawn at the 2nd distinct quiz, once, and reported as assigned', () => {
    const v1 = advanceVisit(null, 'q1', T0, rnd(0), 50).visit;
    const a = advanceVisit(v1, 'q2', T0 + MIN, rnd(0.49), 50);
    expect(a.visit.arm).toBe('ad');
    expect(a.steps).toEqual(['assigned']);
    expect(a.index).toBe(2);
    expect(a.wantsAd).toBe(true);
    const c = advanceVisit(v1, 'q2', T0 + MIN, rnd(0.5), 50);
    expect(c.visit.arm).toBe('control');
    expect(c.wantsAd).toBe(false);
  });
  it('replaying a quiz does not count: not new, no draw, no step, the clock is not renewed', () => {
    const v1 = advanceVisit(null, 'q1', T0, rnd(0), 50).visit;
    const again = advanceVisit(v1, 'q1', T0 + 5 * MIN, rnd(0), 50);
    expect(again.isNew).toBe(false);
    expect(again.visit).toEqual(v1);
    expect(again.steps).toEqual([]);
    const v2 = advanceVisit(v1, 'q2', T0 + MIN, rnd(0), 50).visit;
    const replay = advanceVisit(v2, 'q2', T0 + 2 * MIN, rnd(0.99), 50);
    expect(replay.visit.arm).toBe('ad');
    expect(replay.steps).toEqual([]);
    expect(replay.isNew).toBe(false);
  });
  it('the share decides the draw: 0 never, 100 always, 50 half', () => {
    expect(drawArm(rnd(0), 0)).toBe('control');
    expect(drawArm(rnd(0.9999), 100)).toBe('ad');
    expect(drawArm(rnd(0), 100)).toBe('ad');
    let ad = 0;
    for (let i = 0; i < 1000; i++) if (drawArm(() => (i + 0.5) / 1000, 50) === 'ad') ad++;
    expect(ad).toBe(500);
  });
  it('ADS-3: one ad at the 2nd and one at the 3rd quiz of a visit, each asked once; nothing from the 4th quiz on, and never in the control arm', () => {
    let v = advanceVisit(null, 'q1', T0, rnd(0), 100).visit;
    v = advanceVisit(v, 'q2', T0 + MIN, rnd(0), 100).visit;
    expect(advanceVisit(v, 'q2', T0 + MIN, rnd(0), 100).wantsAd).toBe(true);
    v = { ...v, shown: true };
    expect(advanceVisit(v, 'q2', T0 + 2 * MIN, rnd(0), 100).wantsAd).toBe(false);
    const third = advanceVisit(v, 'q3', T0 + 3 * MIN, rnd(0), 100);
    expect(third.wantsAd).toBe(true);
    expect(advanceVisit({ ...third.visit, shown3: true }, 'q3', T0 + 4 * MIN, rnd(0), 100).wantsAd).toBe(false);
    for (const arm of ['ad', 'control'] as const) {
      let w: Visit = { ...third.visit, arm, shown: false };
      for (let i = 4; i <= 10; i++) { const a = advanceVisit(w, `q${i}`, T0 + i * MIN, rnd(0), 100); w = a.visit; expect(a.wantsAd, `${arm} q${i}`).toBe(false); }
    }
    let c = advanceVisit(null, 'q1', T0, rnd(0.99), 50).visit;
    for (let i = 2; i <= 4; i++) { const a = advanceVisit(c, `q${i}`, T0 + i * MIN, rnd(0.99), 50); c = a.visit; expect(a.wantsAd, `control q${i}`).toBe(false); }
  });
  it('ADS-3: the format of a window width, its size, and its slot (each new slot falls back to the rail slot)', () => {
    expect([1920, 1440, 1439, 1280, 1100, 1099, 820, 390].map(adFormat)).toEqual(['300x600', '300x600', '160x600', '160x600', '160x600', '320x100', '320x100', '320x100']);
    expect(formatSize('160x600')).toEqual({ width: 160, height: 600 });
    expect(formatSize('320x100')).toEqual({ width: 320, height: 100 });
    const both = sideAdConfig({ ...ENV, NEXT_PUBLIC_QUIZ_RAIL160_SLOT: '2222222222', NEXT_PUBLIC_QUIZ_INLINE_SLOT: '3333333333' });
    expect(sideAdUnitAttrs(both, false, '300x600')?.['data-ad-slot']).toBe(CFG.slot);
    expect(sideAdUnitAttrs(both, false, '160x600')?.['data-ad-slot']).toBe('2222222222');
    expect(sideAdUnitAttrs(both, false, '320x100')?.['data-ad-slot']).toBe('3333333333');
    for (const bad of [undefined, '', '  ', 'abc']) {
      const c = sideAdConfig({ ...ENV, NEXT_PUBLIC_QUIZ_RAIL160_SLOT: bad, NEXT_PUBLIC_QUIZ_INLINE_SLOT: bad });
      expect(sideAdUnitAttrs(c, false, '160x600')?.['data-ad-slot'], String(bad)).toBe(CFG.slot);
      expect(sideAdUnitAttrs(c, false, '320x100')?.['data-ad-slot'], String(bad)).toBe(CFG.slot);
    }
  });
  it('q3_start and q5_start are reported once, at the 3rd and 5th distinct quiz, in both arms', () => {
    for (const r of [0, 0.99]) {
      let v = freshVisit(T0);
      const steps: string[][] = [];
      for (let i = 1; i <= 6; i++) { const a = advanceVisit(v, `q${i}`, T0 + i * MIN, rnd(r), 50); v = a.visit; steps.push(a.steps); }
      expect(steps).toEqual([[], ['assigned'], ['q3_start'], [], ['q5_start'], []]);
    }
  });
  it('holds at most 10 distinct quizzes', () => {
    let v = freshVisit(T0);
    for (let i = 1; i <= 14; i++) v = advanceVisit(v, `q${i}`, T0 + i * MIN, rnd(0), 50).visit;
    expect(v.quizzes).toHaveLength(10);
    expect(new Set(v.quizzes).size).toBe(10);
    const over = advanceVisit(v, 'q99', T0 + 20 * MIN, rnd(0), 50);
    expect(over.isNew).toBe(false);
    expect(over.index).toBe(0);
  });
  it('30 minutes without a new quiz end the visit: the next quiz is the 1st of a new visit', () => {
    let v = advanceVisit(null, 'q1', T0, rnd(0), 50).visit;
    v = advanceVisit(v, 'q2', T0 + MIN, rnd(0), 50).visit;
    const edge = advanceVisit(v, 'q3', T0 + MIN + SIDE_AD.VISIT_GAP_MS, rnd(0), 50);
    expect(edge.index).toBe(3);
    const late = advanceVisit(v, 'q3', T0 + MIN + SIDE_AD.VISIT_GAP_MS + 1, rnd(0), 50);
    expect(late.visit.quizzes).toEqual(['q3']);
    expect(late.visit.arm).toBeNull();
    expect(late.index).toBe(1);
    expect(late.steps).toEqual([]);
  });
  it('a new quiz renews the clock, so a long visit of short gaps goes on', () => {
    let v = freshVisit(T0);
    for (let i = 1; i <= 6; i++) v = advanceVisit(v, `q${i}`, T0 + i * 25 * MIN, rnd(0), 50).visit;
    expect(v.quizzes).toHaveLength(6);
  });
  it('q2_done is for the 2nd quiz of a visit that has an arm', () => {
    let v = advanceVisit(null, 'q1', T0, rnd(0), 50).visit;
    expect(isSecondQuizDone(v, 'q1')).toBe(false);
    v = advanceVisit(v, 'q2', T0 + MIN, rnd(0), 50).visit;
    expect(isSecondQuizDone(v, 'q2')).toBe(true);
    expect(isSecondQuizDone(v, 'q1')).toBe(false);
    expect(isSecondQuizDone(null, 'q2')).toBe(false);
    expect(isSecondQuizDone({ ...v, arm: null }, 'q2')).toBe(false);
  });
});

describe('storage: every read and write is guarded', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
  it('round trips under the key kq_visit with the four fields and v 1', () => {
    const s = mem();
    const v = advanceVisit(null, 'q1', T0, () => 0, 50).visit;
    expect(writeVisit(s, v)).toBe(true);
    expect([...s.m.keys()]).toEqual(['kq_visit']);
    expect(Object.keys(JSON.parse(s.m.get('kq_visit')!)).sort()).toEqual(['arm', 'last', 'quizzes', 'shown', 'v']);
    expect(readVisit(s, T0 + MIN)).toEqual({ ok: true, visit: v });
  });
  it('a storage that throws, or none: not ok (no ad, no event)', () => {
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readVisit(bad, T0).ok).toBe(false);
    expect(writeVisit(bad, freshVisit(T0))).toBe(false);
    expect(readVisit(null, T0).ok).toBe(false);
    expect(writeVisit(null, freshVisit(T0))).toBe(false);
  });
  it('a damaged or foreign value is a new visit, never an error', () => {
    for (const raw of ['', '{', 'null', '[]', '{"v":2}', '{"v":1,"quizzes":"a","arm":null,"shown":false,"last":1}', JSON.stringify({ v: 1, quizzes: ['a', 'a'], arm: null, shown: false, last: T0 }),
      JSON.stringify({ v: 1, quizzes: Array.from({ length: 11 }, (_, i) => `q${i}`), arm: null, shown: false, last: T0 }), JSON.stringify({ v: 1, quizzes: [], arm: 'both', shown: false, last: T0 }),
      JSON.stringify({ v: 1, quizzes: [], arm: null, shown: 'no', last: T0 }), JSON.stringify({ v: 1, quizzes: [1], arm: null, shown: false, last: T0 })]) {
      expect(parseVisit(raw, T0), raw).toBeNull();
    }
    expect(parseVisit(null, T0)).toBeNull();
  });
  it('an expired visit reads as none', () => {
    const raw = JSON.stringify(freshVisit(T0));
    expect(parseVisit(raw, T0 + SIDE_AD.VISIT_GAP_MS)).not.toBeNull();
    expect(parseVisit(raw, T0 + SIDE_AD.VISIT_GAP_MS + 1)).toBeNull();
  });
});

describe('the ad request', () => {
  it('the script is Google\'s, with the client in the address, non personalised, and no page-level attribute', () => {
    const a = sideAdScriptAttrs(CFG)!;
    expect(a.src).toBe(`${AD_SCRIPT_BASE}?client=${ID}`);
    expect(a[ATTR_NPA_UNKNOWN]).toBe('true');
    expect(a.crossorigin).toBe('anonymous');
    expect(Object.keys(a)).not.toContain('data-ad-client');
    expect(sideAdScriptAttrs(sideAdConfig({ ...ENV, NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: undefined }))).toBeNull();
  });
  it('the unit carries the client, the slot and the non personalised flag', () => {
    const a = sideAdUnitAttrs(CFG)!;
    expect(a).toEqual({ 'data-ad-client': ID, 'data-ad-slot': '1234567890', [ATTR_NPA_UNKNOWN]: 'true' });
  });
  // G4 (owner, 2026-12-14, ads in Europe): once Google's message has answered, the request goes out, a refusal included (Google serves limited ads), never
  // personalised for it, and nothing is written in the browser without the consent for purpose 1.
  it('no consent script of ours: the request waits for Google\'s message in a consent region only, then goes out on any answer, stored only with purpose 1', () => {
    const other = sideAdContext(CFG, 'other');
    const consent = sideAdContext(CFG, 'consent');
    expect(other.consentRequired).toBe(false);
    expect(consent.consentRequired).toBe(true);
    expect(other).not.toHaveProperty('limitedAds');
    expect(consent.limitedAds).toBe(true);
    expect(requestAllowed(other, null)).toBe(true);
    expect(storageAllowed(other, null)).toBe(true);
    expect(requestAllowed(consent, null)).toBe(false);
    expect(storageAllowed(consent, null)).toBe(false);
    expect(requestAllowed(consent, { gdprApplies: true, eventStatus: 'cmpuishown', purpose: { consents: { '1': true } } })).toBe(false);
    const refused = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': false, '3': false, '4': false } } };
    expect(requestAllowed(consent, refused)).toBe(true);
    expect(requestMode(consent, refused)).toBe('non_personalised');
    expect(storageAllowed(consent, refused)).toBe(false);
    expect(requestAllowed(consent, { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true } } })).toBe(true);
    expect(storageAllowed(consent, { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true } } })).toBe(true);
    expect(requestAllowed(consent, { gdprApplies: true, eventStatus: 'tcloaded', purpose: { consents: { '1': true } } })).toBe(consentAllows(consent, { gdprApplies: true, eventStatus: 'tcloaded', purpose: { consents: { '1': true } } }));
  });
  it('personalised only with the consent for purposes 1, 3 and 4 and no known minor; otherwise non personalised', () => {
    const consent = sideAdContext(CFG, 'consent');
    const all = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true, '3': true, '4': true } } };
    const partial = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true, '3': false, '4': true } } };
    expect(requestMode(consent, all)).toBe('personalised');
    expect(requestMode(consent, partial)).toBe('non_personalised');
    expect(requestMode(consent, null)).toBe('non_personalised');
    expect(requestMode(sideAdContext(CFG, 'consent', true), all)).toBe('non_personalised');
    expect(requestMode(sideAdContext(CFG, 'other', true), all)).toBe('non_personalised');
  });
  it('a minor and a state still loading are known minors, a guest and an adult are not (LOT-F F1); the age tags appear only for a known minor, as on the hub', () => {
    expect([sideAdKnownMinor('guest'), sideAdKnownMinor('other'), sideAdKnownMinor()]).toEqual([false, false, false]);
    expect([sideAdKnownMinor('minor'), sideAdKnownMinor('loading')]).toEqual([true, true]);
    expect(sideAdScriptAttrs(CFG)).not.toHaveProperty(ATTR_AGE_TREATMENT);
    expect(sideAdUnitAttrs(CFG)).not.toHaveProperty(ATTR_AGE_TREATMENT);
    expect(sideAdScriptAttrs(CFG, true)).toMatchObject({ [ATTR_AGE_TREATMENT]: '1', [ATTR_UNDER_AGE]: '1', [ATTR_NPA_UNKNOWN]: 'true' });
    expect(sideAdUnitAttrs(CFG, true)).toMatchObject({ [ATTR_AGE_TREATMENT]: '1', [ATTR_NPA_UNKNOWN]: 'true' });
  });
  it('no birth date or age is read or stored by the side ad code', () => {
    for (const f of ['./quiz-side-ad.ts', './quiz-side-ad-client.ts', '../../components/ads/quiz-side-rail.tsx']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/birth|birthday|date_of_birth|dob\b/i);
    }
  });
});

describe('where the rail stands', () => {
  it('48 px right of the column of the phase, inside the window with a 24 px margin', () => {
    const p = railPlace(720, 1440, 'play');
    expect(p).toEqual({ mode: 'gutter', left: 720 + SIDE_AD.STAGE_HALF + 48 });
    expect(p.left + SIDE_AD.WIDTH + SIDE_AD.EDGE_MARGIN).toBeLessThanOrEqual(1440);
    expect(columnHalf('intro')).toBe(SIDE_AD.TEXT_HALF);
    expect(columnHalf('result')).toBe(SIDE_AD.STAGE_HALF);
  });
  it('a window that shrinks after display sends the rail below the quiz (flow), never over it', () => {
    expect(railPlace(640, 1280, 'play').mode).toBe('flow');
    expect(railPlace(195, 390, 'play').mode).toBe('flow');
    expect(railPlace(720, 1920, 'intro').mode).toBe('gutter');
  });
});

describe('the sources: no page-level ads, one pushed unit, no hidden ad, no forbidden words', () => {
  const read = (f: string): string => readFileSync(f, 'utf8');
  it('nothing of the test enables page-level ads or calls the ad script at page level', () => {
    for (const f of OWN) {
      const s = read(f);
      expect(s, f).not.toMatch(/enable_page_level_ads|page_level|google_ad_client|google_ad_slot|overlays/i);
    }
  });
  it('the only push to the ad script is one empty object, for the unit of the rail', () => {
    const pushes = OWN.flatMap((f) => (read(f).match(/\.push\(/g) ?? []).map(() => f)).filter((f) => !/quiz-side-ad(?:-client)?\.ts$/.test(f) || /rail/.test(f));
    const inRail = (read(path.join(SRC, 'components/ads/quiz-side-rail.tsx')).match(/adsbygoogle\.push\(\{\}\)/g) ?? []).length;
    expect(inRail).toBe(1);
    const all = OWN.map((f) => (read(f).match(/adsbygoogle[\w.?]*\.push\(/g) ?? []).length).reduce((a, b) => a + b, 0);
    expect(all).toBe(1);
    expect(pushes.length).toBeGreaterThanOrEqual(1);
  });
  it('the ad is never hidden with display none, and the addresses stay in lib/cards/ads.ts', () => {
    for (const f of OWN) {
      const s = read(f);
      expect(s, f).not.toMatch(/display\s*:\s*['"]?none/);
      expect(s, f).not.toMatch(/googlesyndication|fundingchoices|adsbygoogle\.js/);
    }
  });
  it('no em dash, en dash or ellipsis character, and no text that asks anyone to look at or click an ad', () => {
    const bad = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]`);
    for (const f of OWN) {
      expect(read(f), f).not.toMatch(bad);
      expect(read(f), f).not.toMatch(/(watch|view|click|see|open)\s+(the\s+|our\s+|some\s+)?ads?\b[^.\n]{0,40}\b(support|help)\b/i);
    }
  });
  it('the rail keeps the label "Advertisement" above the unit and never sticks', () => {
    const s = read(path.join(SRC, 'components/ads/quiz-side-rail.tsx'));
    expect(s.indexOf('>Advertisement</p>')).toBeGreaterThan(0);
    expect(s.indexOf('>Advertisement</p>')).toBeLessThan(s.indexOf('<ins'));
    expect(s).not.toMatch(/position['"]?\s*:\s*['"]?(sticky|fixed)/);
  });
});

describe('review fixes: the store and the sources', () => {
  it('clearRail clears the rail only for its owner', async () => {
    const { clearRail, getRail, setRail } = await import('./quiz-side-ad-store');
    setRail({ quizId: 'b', arm: 'ad', region: 'other' });
    clearRail('a');
    expect(getRail()).not.toBeNull();
    clearRail('b');
    expect(getRail()).toBeNull();
  });
  it('the mount clears its rail when its page unmounts and draws nothing on the intro page', () => {
    const src = readFileSync(new URL('../../components/ads/quiz-side-ad-mount.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/useEffect\(\(\) => \(\) => \{ clearRail\(quizId\); \}, \[quizId\]\)/);
    expect(src).toMatch(/phase === 'intro'\) return null/);
  });
  it('the rail draws nothing before the request is claimed, labels itself by its visible label, and rechecks visibility when the timer fires', () => {
    const src = readFileSync(new URL('../../components/ads/quiz-side-rail.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/if \(!claimed\) return/);
    expect(src).toContain('aria-labelledby="quiz-side-ad-label"');
    expect(src).not.toContain('aria-label="Advertisement"');
    expect(src).toMatch(/setTimeout\(\(\) => \{ if \(!done && !stopped\(\) && document\.visibilityState === 'visible'\)/);
    expect(src).not.toMatch(/requestAnimationFrame\(poll\)/);
  });
  it('the done flag of a visit survives parsing, a bad one is dropped', () => {
    const base = { v: 1, quizzes: ['a', 'b'], arm: 'ad', shown: true, last: 1000 };
    expect(parseVisit(JSON.stringify({ ...base, done: true }), 2000)?.done).toBe(true);
    expect(parseVisit(JSON.stringify({ ...base, done: 'yes' }), 2000)?.done).toBeUndefined();
  });
});
