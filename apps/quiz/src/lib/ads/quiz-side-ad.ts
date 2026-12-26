// ADS-READY-1 part B: the side ad test of kpopquiz.org, the pure part (no React, no window, no network). One display unit per quiz, shown at the 2nd AND the
// 3rd distinct quiz of a visit, to half of the eligible visits (an A/B test of what an ad does to the players; the control arm never sees one). Never the
// 1st quiz, never from the 4th quiz on, never to a robot, an admin, a Team account or (unless NET_QUIZ_SIDE_AD_CONSENT_REGIONS is on) a visitor of the consent regions.
// ADS-3 (owner, 2026-12-15): every screen size, the format follows the window width (adFormat): 300 x 600 rail from 1440 px, 160 x 600 rail from 1100 px,
// below that a 320 x 100 banner on the end screen only, under "Keep playing".
//
// Built on the exported helpers of lib/cards/ads.ts and lib/site/adsense.ts, which it never changes: the hub's behaviour and tests stay as they are.
// Both flags are build or runtime switches read here:
//   NET_QUIZ_SIDE_AD (server, runtime)             0 or unset: the route answers 404, so nobody new is eligible. Takes effect at the next deployment (a redeploy), not at once;
//                                                a tab already holding a yes keeps it until its visit ends.
//   NEXT_PUBLIC_NET_QUIZ_SIDE_AD (build)           unset: the code of the test is not in the next build.
//   NET_QUIZ_SIDE_AD_CONSENT_REGIONS (server, runtime) off by default (owner decision of 2026-12-14, ads in all countries): 1 or true makes the consent regions
//                                                (EEA, UK, Switzerland, unknown country) eligible, behind Google's consent message (TCF), the hub's path. Once the
//                                                message has answered the request goes out, a refusal included (Google's limited ads, never personalised).
// On kpopquiz.org the ad script pushes ONE thing, the unit of the rail: never the page-level ads call, never any call at page level (a test reads the sources).
import { AD_SCRIPT_BASE, ATTR_AGE_TREATMENT, ATTR_NPA_UNKNOWN, ATTR_UNDER_AGE, SLOT_RE, adPersonalisation, consentAllows, consentRequired, deviceStorageAllowed, normalizeCountry } from '@/lib/cards/ads';
import { parseAdsenseAccount } from '@/lib/site/adsense';

import type { AdPersonalisation, AdsContext, TcData } from '@/lib/cards/ads';
import type { SideAdArm, SideAdFormat, SideAdRegion, SideAdStep } from '@/lib/analytics';

/** Every number of the test, in one place. */
export const SIDE_AD = {
  /** The fixed display unit: 300 x 600 (a "half page" unit). */
  WIDTH: 300,
  HEIGHT: 600,
  /** The least distance between the ad and the nearest answer button (and the quiz column). */
  ANSWER_GAP: 48,
  /** The least margin between the ad and the edge of the window. */
  EDGE_MARGIN: 24,
  /** The right gutter the ad needs beside the column: 300 + 48 + 24. */
  MIN_GUTTER: 300 + 48 + 24,
  /** The window widths of the test; the smallest one whose right gutter beside the real column is MIN_GUTTER is SIDE_AD.TIER. */
  TIERS: [1440, 1536, 1680, 1920] as const,
  /** MEASURED on a served kpop build (headless Chromium, no scrollbar): a quiz in play is a centred 600 px column (answer buttons end 300 px right of the centre), its game bar ends 332 px right of the centre (ux-stage plus its padding), so the right gutter at 1440 is 388 px beside the game bar and 420 beside the answers. At 1280 it is 308 and 340, under the 372 needed. */
  TIER: 1440,
  /** ADS-3: from this width up to TIER the rail is the narrow 160 x 600 unit; below it, the 320 x 100 banner of the end screen. */
  NARROW_TIER: 1100,
  NARROW_WIDTH: 160,
  INLINE_WIDTH: 320,
  INLINE_HEIGHT: 100,
  /** Half the OUTER width of the column the ad stands beside: the playing column (game and result: its game bar) and the text column of the page before Start (ux-col, 392 measured). The ad stands 48 px right of this edge, so 80 px right of the answer buttons. */
  STAGE_HALF: 332,
  TEXT_HALF: 392,
  /** The rail starts this far under the game bar of the quiz. */
  BAR_GAP: 12,
  /** A visit ends after this long with no new quiz started. */
  VISIT_GAP_MS: 30 * 60 * 1000,
  /** A visit remembers at most this many distinct quizzes. */
  MAX_QUIZZES: 10,
  /** The share of the eligible visits that see the ad (percent), when NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE is unset or invalid. */
  SHARE_DEFAULT: 50,
  /** ad_shown: the ad is filled and at least this part of it is on screen for at least this long. */
  VISIBLE_RATIO: 0.5,
  VISIBLE_MS: 1000,
  /** ad_blocked when neither the script nor an answer of the ad network came after this long. */
  BLOCKED_AFTER_MS: 8000,
  STORAGE_KEY: 'kq_visit',
} as const;

/** The route the client asks once per tab. */
export const SIDE_ELIGIBILITY_PATH = '/api/ads/side-eligibility';
/** The modes of /q/[slug] the test applies to (lib/analytics.ts quizRunMode): never daily, challenge, embed, resume. */
export const SIDE_AD_MODES: readonly string[] = ['classic', 'relaxed'];

const on = (v: string | undefined): boolean => v === '1' || v === 'true';

// ---- the flags and the settings ---------------------------------------------------------------

export interface SideAdPublicEnv {
  NEXT_PUBLIC_NET_QUIZ_SIDE_AD?: string | undefined;
  NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT?: string | undefined;
  NEXT_PUBLIC_QUIZ_RAIL160_SLOT?: string | undefined;
  NEXT_PUBLIC_QUIZ_INLINE_SLOT?: string | undefined;
  NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE?: string | undefined;
  NEXT_PUBLIC_QUIZ_SIDE_AD_TEST?: string | undefined;
  NEXT_PUBLIC_ADSENSE_PUB_ID?: string | undefined;
}

/** The public variables, each read as a literal so the build can inline it (the browser sees them too). */
export function sideAdPublicEnv(): SideAdPublicEnv {
  return {
    NEXT_PUBLIC_NET_QUIZ_SIDE_AD: process.env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD,
    NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: process.env.NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT,
    NEXT_PUBLIC_QUIZ_RAIL160_SLOT: process.env.NEXT_PUBLIC_QUIZ_RAIL160_SLOT,
    NEXT_PUBLIC_QUIZ_INLINE_SLOT: process.env.NEXT_PUBLIC_QUIZ_INLINE_SLOT,
    NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE: process.env.NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE,
    NEXT_PUBLIC_QUIZ_SIDE_AD_TEST: process.env.NEXT_PUBLIC_QUIZ_SIDE_AD_TEST,
    NEXT_PUBLIC_ADSENSE_PUB_ID: process.env.NEXT_PUBLIC_ADSENSE_PUB_ID,
  };
}

export interface SideAdConfig {
  /** The public flag is on, the publisher id is good and the slot is set: otherwise the test does nothing at all (no visit, no event, no ad). */
  active: boolean;
  client: string | null;
  slot: string | null;
  /** ADS-3: the units of the 160 x 600 rail and of the 320 x 100 banner; each falls back to `slot` when its variable is empty or invalid. */
  slot160: string | null;
  slotInline: string | null;
  /** 0 to 100: the share of eligible visits that get the ad. */
  share: number;
  test: boolean;
}

/** NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE: a whole number from 0 to 100, else 50. */
export function parseShare(raw: string | undefined): number {
  if (raw === undefined || !/^\s*\d{1,3}\s*$/.test(raw)) return SIDE_AD.SHARE_DEFAULT;
  const n = Number(raw);
  return n >= 0 && n <= 100 ? n : SIDE_AD.SHARE_DEFAULT;
}

export function sideAdConfig(env: SideAdPublicEnv): SideAdConfig {
  const client = parseAdsenseAccount(env.NEXT_PUBLIC_ADSENSE_PUB_ID)?.client ?? null;
  const slotRaw = (env.NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT ?? '').trim();
  const slot = SLOT_RE.test(slotRaw) ? slotRaw : null;
  const orSlot = (raw: string | undefined): string | null => { const t = (raw ?? '').trim(); return SLOT_RE.test(t) ? t : slot; };
  return { active: on(env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD) && client !== null && slot !== null, client, slot, slot160: orSlot(env.NEXT_PUBLIC_QUIZ_RAIL160_SLOT), slotInline: orSlot(env.NEXT_PUBLIC_QUIZ_INLINE_SLOT), share: parseShare(env.NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE), test: on(env.NEXT_PUBLIC_QUIZ_SIDE_AD_TEST) };
}

// ---- the server: who may be asked (GET /api/ads/side-eligibility) ----------------------------

export interface SideAdServerEnv {
  NET_QUIZ_SIDE_AD?: string | undefined;
  NEXT_PUBLIC_NET_QUIZ_SIDE_AD?: string | undefined;
  NET_QUIZ_SIDE_AD_CONSENT_REGIONS?: string | undefined;
}

// ADSENSE-2 (owner, 2026-12-25): the anime site loads no ad script and no AdSense tag today (a test renders its pages). Rule for the day
// ads come to it: never on a quiz that is pending release, never on the hub of a cut series, never on a page served with noindex.
/** The route answers only when both flags are on and this is the kpopquiz.org build: otherwise a 404, and nobody is eligible. */
export function sideServerOn(env: SideAdServerEnv, site: string): boolean {
  return site === 'kpop' && on(env.NET_QUIZ_SIDE_AD) && on(env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD);
}

export interface SideEligibility {
  eligible: boolean;
  region: SideAdRegion;
}

/** An unknown country counts as a consent region (consentRequired). Eligible: never an admin or a Team account; a consent region (and an unknown country) only when NET_QUIZ_SIDE_AD_CONSENT_REGIONS is on. */
export function decideSideEligibility(env: SideAdServerEnv, countryHeader: string | null | undefined, who: { admin: boolean; team: boolean }): SideEligibility {
  const region: SideAdRegion = consentRequired(normalizeCountry(countryHeader)) ? 'consent' : 'other';
  if (who.admin || who.team) return { eligible: false, region };
  return { eligible: region === 'other' || on(env.NET_QUIZ_SIDE_AD_CONSENT_REGIONS), region };
}

/** The shape of the answer, checked by the client before it trusts it. */
export function parseEligibility(v: unknown): SideEligibility | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.eligible !== 'boolean' || (o.region !== 'other' && o.region !== 'consent')) return null;
  return { eligible: o.eligible, region: o.region };
}

// ---- the browser: who is asked --------------------------------------------------------------

const ROBOT_UA = /bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|mediapartners|facebookexternalhit|preview|pingdom|wget|curl|python-requests|phantomjs/i;

/** A robot: the browser says it is automated (navigator.webdriver) or its user agent is a known robot. */
export function isRobot(nav: { webdriver?: boolean; userAgent?: string } | null | undefined): boolean {
  if (!nav) return true;
  if (nav.webdriver === true) return true;
  return ROBOT_UA.test(nav.userAgent ?? '');
}

export const DESKTOP_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

export interface ClientFacts {
  site: string;
  mode: string;
  robot: boolean;
}

/** Everything the browser can tell before the route is asked. ADS-3: every window width and every pointer (the format follows the width, adFormat). */
export function clientMayAsk(cfg: SideAdConfig, f: ClientFacts): boolean {
  return cfg.active && f.site === 'kpop' && SIDE_AD_MODES.includes(f.mode) && !f.robot;
}

/** ADS-3: the unit of a window width (window.innerWidth). 1440 and up: the 300 x 600 rail; 1100 to 1439: the 160 x 600 rail; below: the 320 x 100 banner of the end screen. */
export function adFormat(width: number): SideAdFormat {
  if (width >= SIDE_AD.TIER) return '300x600';
  if (width >= SIDE_AD.NARROW_TIER) return '160x600';
  return '320x100';
}

/** The size of a unit. */
export function formatSize(f: SideAdFormat): { width: number; height: number } {
  if (f === '300x600') return { width: SIDE_AD.WIDTH, height: SIDE_AD.HEIGHT };
  if (f === '160x600') return { width: SIDE_AD.NARROW_WIDTH, height: SIDE_AD.HEIGHT };
  return { width: SIDE_AD.INLINE_WIDTH, height: SIDE_AD.INLINE_HEIGHT };
}

// ---- the visit (localStorage "kq_visit") -----------------------------------------------------

export interface Visit {
  v: 1;
  /** Up to MAX_QUIZZES distinct quiz ids, in the order they were started. Stored in the browser only, never sent anywhere. */
  quizzes: string[];
  arm: SideAdArm | null;
  /** The ad of the 2nd quiz was requested: that quiz asks no more, whatever the answer. */
  shown: boolean;
  /** ADS-3: the ad of the 3rd quiz was requested (stored only when true). */
  shown3?: boolean;
  /** When the last NEW quiz was started (ms). */
  last: number;
  /** q2_done was sent for this visit (kept on the record, so two tabs never send it twice). */
  done?: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const freshVisit = (now: number): Visit => ({ v: 1, quizzes: [], arm: null, shown: false, last: now });

/** A stored visit, or null when it is absent, damaged or older than the 30 minutes gap. */
export function parseVisit(raw: string | null, now: number): Visit | null {
  if (raw === null) return null;
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return null; }
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  const q = r.quizzes;
  if (r.v !== 1 || !Array.isArray(q) || q.length > SIDE_AD.MAX_QUIZZES) return null;
  if (!q.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 64) || new Set(q).size !== q.length) return null;
  if (r.arm !== null && r.arm !== 'ad' && r.arm !== 'control') return null;
  if (typeof r.shown !== 'boolean' || typeof r.last !== 'number' || !Number.isFinite(r.last)) return null;
  if (now - r.last > SIDE_AD.VISIT_GAP_MS || r.last > now + SIDE_AD.VISIT_GAP_MS) return null;
  return { v: 1, quizzes: q as string[], arm: r.arm, shown: r.shown, last: r.last, ...(r.shown3 === true ? { shown3: true } : {}), ...(r.done === true ? { done: true } : {}) };
}

/** Reads the visit. `ok: false` when the storage is unavailable (any throw): then no ad and no event. */
export function readVisit(storage: StorageLike | null, now: number): { ok: boolean; visit: Visit | null } {
  if (!storage) return { ok: false, visit: null };
  try {
    return { ok: true, visit: parseVisit(storage.getItem(SIDE_AD.STORAGE_KEY), now) };
  } catch {
    return { ok: false, visit: null };
  }
}

/** Writes the visit. False when the storage refuses. */
export function writeVisit(storage: StorageLike | null, visit: Visit): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SIDE_AD.STORAGE_KEY, JSON.stringify(visit));
    return true;
  } catch {
    return false;
  }
}

/** The arm of a visit: "ad" with the probability share/100 (0 never, 100 always). `rand` is Math.random: [0, 1). */
export function drawArm(rand: () => number, share: number): SideAdArm {
  return rand() * 100 < share ? 'ad' : 'control';
}

export interface Advance {
  visit: Visit;
  /** This quiz was not in the visit before: it counts. A replay of the same quiz does not. */
  isNew: boolean;
  /** The place of this quiz in the visit, from 1 (0 when the visit is full and this quiz is not in it). */
  index: number;
  /** The steps to report for the arm of this visit, in order. */
  steps: SideAdStep[];
  /** The ad goes with THIS quiz: the 2nd or the 3rd quiz, the ad arm, no ad yet for this quiz in this visit. */
  wantsAd: boolean;
}

/**
 * A quiz starts (classic or relaxed run). Pure: the visit before, the quiz id, the clock and the dice in; the visit after and what follows out.
 * The arm is drawn once per visit, at the 2nd distinct quiz. The ad arm gets an ad at the 2nd and the 3rd quiz, nothing from the 4th on; the control arm never.
 * The 3rd and the 5th start are reported.
 */
export function advanceVisit(before: Visit | null, quizId: string, now: number, rand: () => number, share: number): Advance {
  const expired = before !== null && now - before.last > SIDE_AD.VISIT_GAP_MS;
  const v: Visit = before && !expired ? { ...before, quizzes: [...before.quizzes] } : freshVisit(now);
  let isNew = false;
  const steps: SideAdStep[] = [];
  if (!v.quizzes.includes(quizId) && v.quizzes.length < SIDE_AD.MAX_QUIZZES) {
    v.quizzes.push(quizId);
    v.last = now;
    isNew = true;
    if (v.quizzes.length === 2 && v.arm === null) {
      v.arm = drawArm(rand, share);
      steps.push('assigned');
    }
    if (v.quizzes.length === 3) steps.push('q3_start');
    if (v.quizzes.length === 5) steps.push('q5_start');
  }
  const index = v.quizzes.indexOf(quizId) + 1;
  return { visit: v, isNew, index, steps, wantsAd: v.arm === 'ad' && ((index === 2 && !v.shown) || (index === 3 && v.shown3 !== true)) };
}

/** The 2nd quiz of the visit is the one that just finished: q2_done (the arm is known by then). */
export function isSecondQuizDone(visit: Visit | null, quizId: string): boolean {
  return visit !== null && visit.arm !== null && visit.quizzes[1] === quizId;
}

// ---- the ad request -----------------------------------------------------------------------

/** What the browser knows about the visitor's age for the ad request (lib/ads/quiz-side-minor.ts): `guest` no session (or the community off), `loading` a
 *  session whose answer has not come yet, `minor` the site knows the account is under 18 (or could not tell), `other` an adult or no community profile. */
export type SideAdMinorState = 'guest' | 'loading' | 'minor' | 'other';

/**
 * Does the site KNOW this visitor is under 18? LOT-F F1: a function of the state above. `minor` AND `loading` give true: the request is never made as an
 * adult's while the answer is unknown. The hub reads the same fact on the server (lib/community/server/ads-minor.ts); here pages are cached, so the browser asks
 * once per session. No state given: `guest`, false (the community off, a guest: today's request).
 */
export function sideAdKnownMinor(state: SideAdMinorState = 'guest'): boolean {
  return state === 'minor' || state === 'loading';
}

/** The Google context of the rail: a consent region waits for Google's consent message (TCF, carried by the AdSense code), the others never do. A consent
 *  region reaches the rail only when NET_QUIZ_SIDE_AD_CONSENT_REGIONS is on (decideSideEligibility), so its context has limitedAds, the flag's rule. */
export function sideAdContext(cfg: SideAdConfig, region: SideAdRegion, knownMinor: boolean = sideAdKnownMinor('guest')): AdsContext {
  const consent = region === 'consent';
  return { enabled: cfg.active, client: cfg.client, bannerSlot: cfg.slot, country: null, knownMinor, consentRequired: consent, test: cfg.test, ...(consent ? { limitedAds: true } : {}) };
}

/** The attributes of the ad script tag: the client in the address and the non personalised flag (the age tags for a known minor, as on the hub). Never data-ad-client on the script (that is the page-level snippet). */
export function sideAdScriptAttrs(cfg: SideAdConfig, knownMinor: boolean = false): Record<string, string> | null {
  if (!cfg.active || !cfg.client) return null;
  const a: Record<string, string> = { src: `${AD_SCRIPT_BASE}?client=${cfg.client}`, crossorigin: 'anonymous', [ATTR_NPA_UNKNOWN]: 'true' };
  if (knownMinor) { a[ATTR_AGE_TREATMENT] = '1'; a[ATTR_UNDER_AGE] = '1'; }
  return a;
}

/** The attributes of the one ad unit: fixed size (set by the style), the slot of its format, non personalised, and the test mode when asked. */
export function sideAdUnitAttrs(cfg: SideAdConfig, knownMinor: boolean = false, format: SideAdFormat = '300x600'): Record<string, string> | null {
  if (!cfg.active || !cfg.client || !cfg.slot) return null;
  const slot = format === '160x600' ? cfg.slot160 ?? cfg.slot : format === '320x100' ? cfg.slotInline ?? cfg.slot : cfg.slot;
  const a: Record<string, string> = { 'data-ad-client': cfg.client, 'data-ad-slot': slot, [ATTR_NPA_UNKNOWN]: 'true' };
  if (knownMinor) a[ATTR_AGE_TREATMENT] = '1';
  if (cfg.test) a['data-adtest'] = 'on';
  return a;
}

/** May the request go out? Outside the consent regions always; inside, once Google's message has answered, a refusal included (limitedAds), the hub's rule. */
export function requestAllowed(ctx: AdsContext, tc: TcData | null): boolean {
  return consentAllows(ctx, tc);
}

/** May the visit be written in the browser? Outside the consent regions always; inside, only with the consent for purpose 1. A refusal keeps it in the tab. */
export function storageAllowed(ctx: AdsContext, tc: TcData | null): boolean {
  return deviceStorageAllowed(ctx, tc);
}

/** Personalised only with Google's consent for purposes 1, 3 and 4 and no known minor; everything else is non personalised (the hub's rule). */
export function requestMode(ctx: AdsContext, tc: TcData | null): AdPersonalisation {
  return adPersonalisation(tc, { knownMinor: ctx.knownMinor });
}

// ---- where the rail stands -----------------------------------------------------------------

export type RailPhase = 'intro' | 'play' | 'result';

/** Half the width of the column of this phase of the run (the page before Start is the wider text column). */
export const columnHalf = (phase: RailPhase): number => (phase === 'intro' ? SIDE_AD.TEXT_HALF : SIDE_AD.STAGE_HALF);

export interface RailPlace {
  /** `gutter`: beside the column, in the right gutter. `flow`: the window is too narrow now, so the ad sits below the quiz, in the flow of the page. */
  mode: 'gutter' | 'flow';
  /** Viewport x of the left edge of the ad in `gutter` mode. */
  left: number;
}

/** The ad stands ANSWER_GAP right of the column and keeps EDGE_MARGIN to the window edge; if it cannot, it goes below the quiz. It never covers the quiz. */
export function railPlace(centerX: number, viewportWidth: number, phase: RailPhase, width: number = SIDE_AD.WIDTH): RailPlace {
  const left = centerX + columnHalf(phase) + SIDE_AD.ANSWER_GAP;
  return left + width + SIDE_AD.EDGE_MARGIN <= viewportWidth ? { mode: 'gutter', left } : { mode: 'flow', left };
}
