'use client';

// ADS-READY-1 part B: the side rail of kpopquiz.org. One 300 x 600 display unit (ADS-3: 160 x 600 from 1100 to 1439 px) in the right gutter of the quiz,
// with the label "Advertisement" above it. The request itself (requestSideAd) is shared with the 320 x 100 banner of the end screen (quiz-inline-ad.tsx).
//   - Not sticky: it is placed once and scrolls with the page. Out of the flow of the quiz, so the quiz column never moves (the space beside it is the
//     reserve; the unit has its fixed size from the first frame).
//   - It stands 48 px right of the column (lib/ads/quiz-side-ad.ts railPlace). If the window shrinks until it no longer fits, it moves BELOW the quiz, in the
//     flow of the page: it never covers the quiz and is never hidden with display none.
//   - The ad script loads here and nowhere else, after the first question is on screen and the browser is idle, and pushes this one unit.
//   - Non personalised (data-npa-on-unknown-consent and requestNonPersonalizedAds = 1), except with Google's consent message (TCF, carried by the AdSense code,
//     the hub's path: no consent script of ours). In a consent region (only when NET_QUIZ_SIDE_AD_CONSENT_REGIONS is on) the ad requests are PAUSED from before
//     the script until the TCF answer comes; then the request goes out, a refusal included (Google serves limited ads), personalised only with the consent for
//     purposes 1, 3 and 4 and no known minor, and the visit is written in the browser only with the consent for purpose 1. This file and the hub's ads-client
//     are the two places that read the TCF API (gate R6 of lib/cards/ads-rules.test.ts lists both).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { sideAdController } from '@/lib/ads/quiz-side-ad-client';
import { SIDE_AD, formatSize, railPlace, requestAllowed, requestMode, sideAdConfig, sideAdContext, sideAdKnownMinor, sideAdPublicEnv, sideAdScriptAttrs, sideAdUnitAttrs, storageAllowed } from '@/lib/ads/quiz-side-ad';
import { minorStore } from '@/lib/ads/quiz-side-minor';

import type { RailPhase, SideAdConfig } from '@/lib/ads/quiz-side-ad';
import type { SideAdFormat, SideAdRegion } from '@/lib/analytics';
import type { AdsContext, TcData } from '@/lib/cards/ads';

type W = Window & {
  adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number; pauseAdRequests?: number; loaded?: boolean };
  __tcfapi?: (cmd: string, v: number, cb: (d: TcData, ok: boolean) => void) => void;
};

/** The class AdSense fills: named here only (the scope gate keeps the ad script names in this one file). */
export const UNIT_CLASS = 'adsbygoogle';

export type Status = 'pending' | 'filled' | 'unfilled';
interface Placed { mode: 'gutter' | 'flow'; left: number; top: number }

const QUESTION = '.p4-qq';
const RUN = '[data-p4-quiz]';

/** Waits until the first question is on screen (never before), then until the browser is idle. Resolves false when it never comes or the rail is gone. */
export function afterFirstQuestion(stopped: () => boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const poll = (): void => {
      if (stopped()) return resolve(false);
      if (document.querySelector(QUESTION)) {
        const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
        if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(() => resolve(!stopped()), { timeout: 2000 });
        else setTimeout(() => resolve(!stopped()), 200);
        return;
      }
      if (Date.now() - t0 > 8000) return resolve(false);
      // A timer, not requestAnimationFrame: a background tab still ticks (a frame never comes there), so the 8 s cap always ends the wait.
      setTimeout(poll, 100);
    };
    poll();
  });
}

/** Consent region only: waits for Google's consent message (TCF v2) to report an answer that allows the request (any answer, limitedAds). Resolves that answer, or null when the rail is gone first. */
function waitForConsent(ctx: AdsContext, stopped: () => boolean): Promise<TcData | null> {
  return new Promise((resolve) => {
    const w = window as W;
    let attached = false;
    const attach = (): void => {
      if (attached || typeof w.__tcfapi !== 'function') return;
      attached = true;
      w.__tcfapi('addEventListener', 2, (tc, ok) => { if (ok && requestAllowed(ctx, tc)) resolve(tc); });
    };
    const timer = setInterval(() => { if (stopped()) { clearInterval(timer); resolve(null); return; } attach(); }, 500);
    attach();
  });
}

/** The config of one unit: the owner's preview always asks for test ads (data-adtest="on": no revenue). */
export function unitConfig(preview: boolean): SideAdConfig {
  const cfg = sideAdConfig(sideAdPublicEnv());
  return preview ? { ...cfg, test: true } : cfg;
}

/**
 * The request of one unit, once per quiz: waits for `ready` (the rail: the first question and an idle moment; the banner: the end screen near the screen),
 * claims it from the controller, loads the ad script (a consent region: paused until Google's answer), draws the unit, then pushes it. Returns the cleanup.
 */
export function requestSideAd(o: {
  cfg: SideAdConfig;
  region: SideAdRegion;
  ready: (stopped: () => boolean) => Promise<boolean>;
  ins: () => HTMLModElement | null;
  draw: () => void;
  setStatus: (s: Status) => void;
}): () => void {
  let stop = false;
  const stopped = (): boolean => stop;
  const ctl = sideAdController();
  const cleanups: Array<() => void> = [];
  const { cfg, region } = o;
  // LOT-F F1: what the browser knows of the visitor's age (the route is asked once per session, only with a session; a guest or the community off: nothing).
  const minor = minorStore();
  void minor.resolve();
  void (async () => {
    if (!(await o.ready(stopped))) return;
    // A minor, or an answer that has not come yet, is requested as a minor (non personalised, age tagged); every later read of the context uses this one value.
    const ctx = sideAdContext(cfg, region, sideAdKnownMinor(await minor.settled()));
    if (stop) return;
    const attrs = sideAdScriptAttrs(cfg, ctx.knownMinor);
    if (!attrs || !ctl.claimRequest()) return;
    const w = window as W;
    let settled = false;
    const settle = (st: 'ad_unfilled' | 'ad_blocked'): void => { if (settled) return; settled = true; ctl.report(st); };
    const addScript = (): void => {
      // One script per page: the 3rd quiz of a client navigation finds the one of the 2nd.
      if (document.querySelector(`script[src="${attrs.src}"]`)) return;
      const s = document.createElement('script');
      s.async = true;
      for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
      s.onerror = () => { settle('ad_blocked'); };
      document.head.appendChild(s);
    };
    let personalised = false;
    if (region === 'consent') {
      // The AdSense code carries Google's message. Every request is non personalised and PAUSED before the script, until the answer. Nothing is drawn meanwhile.
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.requestNonPersonalizedAds = 1;
      w.adsbygoogle.pauseAdRequests = 1;
      addScript();
      const tc = await waitForConsent(ctx, stopped);
      if (!tc || stop) return;
      // A refusal still gets its (limited, non personalised) ad, but the visit stays in this tab's memory: nothing is written in the browser.
      if (storageAllowed(ctx, tc)) ctl.consentGranted();
      personalised = requestMode(ctx, tc) === 'personalised';
    }
    // Draw the unit, then let React commit it before the ad script is asked to fill it.
    o.draw();
    await new Promise<void>((r) => setTimeout(r, 50));
    const ins = o.ins();
    if (stop || !ins) return;
    w.adsbygoogle = w.adsbygoogle || [];
    w.adsbygoogle.requestNonPersonalizedAds = personalised ? 0 : 1;
    // filled or unfilled, written by the ad script on the unit
    const mo = new MutationObserver(() => {
      const st = ins.getAttribute('data-ad-status');
      if (st === 'unfilled') { o.setStatus('unfilled'); settle('ad_unfilled'); mo.disconnect(); }
      if (st === 'filled') { settled = true; o.setStatus('filled'); mo.disconnect(); watchVisible(ins, ctl.report.bind(ctl), cleanups, stopped); }
    });
    mo.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
    cleanups.push(() => mo.disconnect());
    if (region === 'consent') w.adsbygoogle.pauseAdRequests = 0;
    else addScript();
    // this unit, and nothing else
    try { w.adsbygoogle.push({}); } catch { settle('ad_blocked'); }
    const t = setTimeout(() => { if (!settled && ins.getAttribute('data-ad-status') === null && !w.adsbygoogle?.loaded) settle('ad_blocked'); }, SIDE_AD.BLOCKED_AFTER_MS);
    cleanups.push(() => clearTimeout(t));
  })();
  return () => { stop = true; for (const c of cleanups) c(); };
}

export default function QuizSideRail({ region, phase, format = '300x600', preview = false }: { region: SideAdRegion; phase: RailPhase; format?: SideAdFormat; preview?: boolean }): React.ReactElement {
  const cfg = useMemo(() => unitConfig(preview), [preview]);
  const size = formatSize(format);
  const store = useMemo(() => minorStore(), []);
  const minor = useSyncExternalStore(store.subscribe, store.get, () => 'guest' as const);
  const unit = useMemo(() => sideAdUnitAttrs(cfg, sideAdContext(cfg, region, sideAdKnownMinor(minor)).knownMinor, format), [cfg, region, format, minor]);
  const asideRef = useRef<HTMLElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [status, setStatus] = useState<Status>('pending');
  // Nothing is drawn (no label, no box) until the controller has let this page ask for its ad; a consent message that never answers leaves it undrawn.
  const [claimed, setClaimed] = useState(false);

  // Place the rail beside the quiz column, and again when the window or the column changes. Nothing here moves the column.
  useLayoutEffect(() => {
    const place = (): void => {
      const el = asideRef.current;
      const run = document.querySelector(RUN);
      if (!el || !run) return;
      const r = run.getBoundingClientRect();
      // Under the game bar (its translucent band would blur the label), a little below it.
      const bar = run.querySelector('.p4-gbar');
      const below = bar instanceof HTMLElement ? bar.offsetHeight + SIDE_AD.BAR_GAP : 0;
      const p = railPlace(r.left + r.width / 2, document.documentElement.clientWidth, phase, size.width);
      const bodyStatic = getComputedStyle(document.body).position === 'static';
      const op = el.offsetParent;
      const base = op && !(bodyStatic && op === document.body) && op !== document.documentElement ? op.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
      setPlaced((prev) => {
        const next: Placed = { mode: p.mode, left: Math.round(p.left - base.left), top: Math.round(r.top - base.top + below) };
        return prev && prev.mode === next.mode && prev.left === next.left && prev.top === next.top ? prev : next;
      });
    };
    place();
    window.addEventListener('resize', place);
    const run = document.querySelector(RUN);
    const ro = typeof ResizeObserver === 'function' && run ? new ResizeObserver(place) : null;
    if (ro && run) ro.observe(run);
    return () => { window.removeEventListener('resize', place); ro?.disconnect(); };
  }, [phase, claimed, size.width]);

  // The request: after the first question and an idle moment, once per quiz, one unit.
  useEffect(() => requestSideAd({ cfg, region, ready: afterFirstQuestion, ins: () => insRef.current, draw: () => setClaimed(true), setStatus }), [cfg, region]);

  if (!claimed) return <></>;
  const flow = placed?.mode === 'flow';
  const style: React.CSSProperties = {
    width: size.width,
    boxSizing: 'content-box',
    // Unfilled: nothing to show, the space stays (visibility keeps it). Not placed yet: invisible for the one frame before the measure.
    visibility: placed && status !== 'unfilled' ? 'visible' : 'hidden',
    ...(flow || !placed
      ? { position: 'static', margin: `${SIDE_AD.ANSWER_GAP}px auto 0` }
      : { position: 'absolute', left: placed.left, top: placed.top, margin: 0 }),
  };
  return (
    <aside ref={asideRef} aria-labelledby="quiz-side-ad-label" data-testid="quiz-side-ad" data-format={format} data-place={placed?.mode ?? 'pending'} data-status={status} style={style}>
      <p id="quiz-side-ad-label" style={{ margin: '0 0 6px', fontSize: 11, lineHeight: '14px', letterSpacing: '.04em', color: 'var(--ux-muted)' }}>Advertisement</p>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'inline-block', width: size.width, height: size.height }}
        {...(unit ?? {})}
      />
    </aside>
  );
}

/** ad_shown: the unit is at least half on screen for a full second, the tab visible. Reported once. */
function watchVisible(el: Element, report: (s: 'ad_shown') => void, cleanups: Array<() => void>, stopped: () => boolean): void {
  if (typeof IntersectionObserver !== 'function') return;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let done = false;
  const clear = (): void => { if (timer) { clearTimeout(timer); timer = null; } };
  const io = new IntersectionObserver((entries) => {
    const e = entries[entries.length - 1];
    if (!e || done) return;
    if (e.intersectionRatio >= SIDE_AD.VISIBLE_RATIO && document.visibilityState === 'visible') {
      if (!timer) timer = setTimeout(() => { if (!done && !stopped() && document.visibilityState === 'visible') { done = true; report('ad_shown'); io.disconnect(); } }, SIDE_AD.VISIBLE_MS);
    } else clear();
  }, { threshold: [0, SIDE_AD.VISIBLE_RATIO, 1] });
  io.observe(el);
  cleanups.push(() => { clear(); io.disconnect(); });
}
