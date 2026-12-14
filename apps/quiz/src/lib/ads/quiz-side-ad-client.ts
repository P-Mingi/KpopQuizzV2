// ADS-READY-1 part B: the controller of the side ad test in the browser. It decides, it counts the visit and it reports; the rail (components/ads) only draws.
// Dependencies are injected so the whole flow is unit tested without a browser. Everything fails closed: any throw means no ad and no event.
import { analytics } from '@/lib/analytics';
import { withBasePath } from '@/lib/site/base-path';

import {
  DESKTOP_POINTER_QUERY, SIDE_AD, SIDE_ELIGIBILITY_PATH, advanceVisit, clientMayAsk, isRobot, isSecondQuizDone, parseEligibility, readVisit, sideAdConfig, sideAdPublicEnv,
  writeVisit,
} from './quiz-side-ad';
import { setRail } from './quiz-side-ad-store';

import type { SideAdArm, SideAdRegion, SideAdStep } from '@/lib/analytics';
import type { SideAdConfig, SideEligibility, StorageLike, Visit } from './quiz-side-ad';

export interface ControllerDeps {
  cfg: SideAdConfig;
  site: string;
  now: () => number;
  rand: () => number;
  /** localStorage, or null when the browser has none. */
  storage: () => StorageLike | null;
  width: () => number;
  desktopPointer: () => boolean;
  robot: () => boolean;
  /** The route, answered once per tab. null: any failure. */
  fetchEligibility: () => Promise<SideEligibility | null>;
  report: (step: SideAdStep, arm: SideAdArm, region: SideAdRegion) => void;
}

export interface SideAdController {
  start(a: { quizId: string; mode: string }): Promise<void>;
  complete(a: { quizId: string }): void;
  /** The rail asks once whether it may request the ad; true only the first time, and the visit then says "shown". */
  claimRequest(): boolean;
  /** The rail reports a step of the ad itself (shown, unfilled, blocked). */
  report(step: 'ad_shown' | 'ad_unfilled' | 'ad_blocked'): void;
  /** Google's consent message was answered with yes (phase 2): the visit may now be written in the browser. */
  consentGranted(): void;
}

export function createSideAdController(d: ControllerDeps): SideAdController {
  let eligibility: Promise<SideEligibility | null> | null = null;
  let region: SideAdRegion = 'other';
  let arm: SideAdArm | null = null;
  let dead = false;
  /** The visit of this tab, kept in memory: the only copy before the consent of a consent region, a mirror otherwise. */
  let mem: Visit | null = null;
  /** The browser storage may be used (not before the consent of a consent region). */
  let persist = true;
  let queue: Promise<void> = Promise.resolve();
  /** This page already asked for its ad: it belongs to ONE visit, so a new visit (30 minutes gap) resets it. (q2_done is kept on the visit record.) */
  let requested = false;
  /** This page was given the rail (2nd quiz, ad arm, no ad yet in the visit): the only case where a request may go out. */
  let granted = false;

  const emit = (step: SideAdStep): void => {
    if (arm === null) return;
    try { d.report(step, arm, region); } catch { /* an event never breaks the quiz */ }
  };

  const load = (now: number): Visit | null | 'dead' => {
    if (!persist) return mem;
    const r = readVisit(d.storage(), now);
    if (!r.ok) return 'dead';
    return r.visit ?? (mem && now - mem.last <= SIDE_AD.VISIT_GAP_MS ? mem : null);
  };
  const save = (v: Visit): boolean => {
    mem = v;
    return persist ? writeVisit(d.storage(), v) : true;
  };

  const run = async (a: { quizId: string; mode: string }): Promise<void> => {
    // A run starts: nothing of a former run may stay on screen or be claimed (Back, resume, daily and challenge starts take this early exit with no rail).
    granted = false;
    setRail(null);
    if (dead) return;
    let facts: boolean;
    try {
      facts = clientMayAsk(d.cfg, { site: d.site, mode: a.mode, width: d.width(), desktopPointer: d.desktopPointer(), robot: d.robot() });
    } catch { dead = true; return; }
    if (!facts) return;
    eligibility ??= d.fetchEligibility().catch(() => null);
    const el = await eligibility;
    if (!el || !el.eligible) return;
    region = el.region;
    // A consent region: nothing is written in the browser before Google's message says yes (purpose 1). The visit lives in this tab's memory.
    if (region === 'consent' && mem === null) persist = false;
    const now = d.now();
    let before = load(now);
    if (before === 'dead') { dead = true; return; }
    let adv = advanceVisit(before, a.quizId, now, d.rand, d.cfg.share);
    if (adv.isNew && persist) {
      // Another tab may have written the record since we read it: read again just before saving and keep what is stored (its arm above all).
      const again = load(d.now());
      if (again === 'dead') { dead = true; return; }
      if (again !== null && JSON.stringify(again) !== JSON.stringify(before)) {
        before = again;
        adv = advanceVisit(before, a.quizId, d.now(), d.rand, d.cfg.share);
      }
    }
    // A new visit (none before, or the last one older than the gap): the ad of the former one is over.
    if (before === null || now - before.last > SIDE_AD.VISIT_GAP_MS) { requested = false; }
    if (adv.isNew && !save(adv.visit)) { dead = true; setRail(null); return; }
    mem = adv.visit;
    arm = adv.visit.arm;
    granted = adv.wantsAd && adv.visit.arm === 'ad';
    for (const s of adv.steps) emit(s);
    if (granted) setRail({ quizId: a.quizId, arm: 'ad', region });
  };

  return {
    start(a) {
      queue = queue.then(() => run(a)).catch(() => { dead = true; });
      return queue;
    },
    complete(a) {
      try {
        if (dead || arm === null) return;
        // Read the record again (another tab may have sent it) and mark it done BEFORE sending: once per visit, across tabs.
        const stored = persist ? load(d.now()) : mem;
        if (stored === 'dead') { dead = true; return; }
        const v = stored ?? mem;
        if (!isSecondQuizDone(v, a.quizId) || v === null || v.done === true) return;
        if (!save({ ...v, done: true })) { dead = true; return; }
        emit('q2_done');
      } catch { /* nothing */ }
    },
    claimRequest() {
      if (requested || dead || !granted || mem === null) return false;
      requested = true;
      const v: Visit = { ...mem, shown: true };
      if (!save(v)) { dead = true; requested = false; return false; }
      return true;
    },
    report(step) {
      emit(step);
    },
    consentGranted() {
      if (persist || dead) return;
      persist = true;
      if (mem && !writeVisit(d.storage(), mem)) dead = true;
    },
  };
}

// ---- the browser binding ------------------------------------------------------------------

function browserDeps(): ControllerDeps {
  const cfg = sideAdConfig(sideAdPublicEnv());
  return {
    cfg,
    site: process.env.NEXT_PUBLIC_SITE_ID === 'anime' || process.env.NEXT_PUBLIC_SITE_ID === 'hub' ? process.env.NEXT_PUBLIC_SITE_ID : 'kpop',
    now: () => Date.now(),
    rand: () => Math.random(),
    storage: () => { try { return window.localStorage; } catch { return null; } },
    width: () => window.innerWidth,
    desktopPointer: () => window.matchMedia(DESKTOP_POINTER_QUERY).matches,
    robot: () => isRobot(navigator),
    fetchEligibility: async () => {
      try {
        const r = await fetch(withBasePath(SIDE_ELIGIBILITY_PATH), { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) return null;
        return parseEligibility(await r.json());
      } catch {
        return null;
      }
    },
    report: (step, a, r) => { analytics.sideAdTest(step, a, r); },
  };
}

let instance: SideAdController | null = null;
/** The one controller of this tab (its eligibility answer and its visit live as long as the page). */
export function sideAdController(): SideAdController {
  instance ??= createSideAdController(browserDeps());
  return instance;
}
