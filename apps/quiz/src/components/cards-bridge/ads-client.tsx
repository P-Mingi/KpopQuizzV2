'use client';

// Bunnyverse Cards, lane B: the ads layer in the browser (hub only; lane U places the components on /cards and /cards/binder). Everything starts from a
// server-made AdsContext (lib/cards/ads-server.ts): a disabled context renders nothing and loads nothing. In the EEA, the UK and Switzerland (and
// when the country is unknown) no ad request goes out before Google's consent message reports an answer (TCF v2).
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { withBasePath } from '@/lib/site/base-path';
import { AD_INTRO_ODDS_LABEL, AD_INTRO_ODDS_PATH, adCopy, adLeftLine, adPersonalisation, BANNER_WAIT_MS, bannerAttributes, bannerState, consentAllows, createRewardController, scriptAttributes } from '@/lib/cards/ads';

import type { AdPersonalisation, AdsContext, BannerState, RewardState, TcData } from '@/lib/cards/ads';
import type { AdReward } from '@/lib/cards/ad-reward';
import type { AdClaimResult } from '@/lib/cards/types';

type W = Window & {
  adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number; pauseAdRequests?: number };
  adBreak?: (o: unknown) => void;
  adConfig?: (o: unknown) => void;
  __tcfapi?: (cmd: string, v: number, cb: (d: TcData, ok: boolean) => void) => void;
};

function addScript(attrs: Record<string, string>): void {
  if (document.querySelector(`script[src="${attrs.src}"]`)) return;
  const s = document.createElement('script');
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.head.appendChild(s);
}

/** The AdSense code is the one script of this layer, and it carries Google's certified consent message (TCF v2) by itself, once the owner published the
 *  message in the AdSense console. It loads on every visit of an ad-enabled page, in every country (Google decides who sees a message), with every ad request
 *  PAUSED in the consent regions until the visitor answered. `ok`: an ad request may go out. `mode`: personalised only with the consent for purposes 1, 3
 *  and 4 and no known minor, else non personalised. No message published, or the script blocked: no answer ever comes and no ad is requested there. */
export function useAdConsent(ctx: AdsContext): { ok: boolean; mode: AdPersonalisation } {
  const [ok, setOk] = useState(() => ctx.enabled && !ctx.consentRequired);
  const [mode, setMode] = useState<AdPersonalisation>('non_personalised');
  useEffect(() => {
    const attrs = scriptAttributes(ctx);
    if (!attrs) return;
    if (!ctx.consentRequired) setOk(true);
    const w = window as W;
    // Before the script: non personalised, and paused where a consent is needed. useAdScript lifts both when the answer allows it.
    const q = (w.adsbygoogle = w.adsbygoogle || []);
    q.requestNonPersonalizedAds = 1;
    if (ctx.consentRequired) q.pauseAdRequests = 1;
    addScript(attrs);
    let stop = false;
    const attach = (): boolean => {
      if (typeof w.__tcfapi !== 'function') return false;
      w.__tcfapi('addEventListener', 2, (tc, success) => {
        if (stop || !success) return;
        setOk(consentAllows(ctx, tc));
        setMode(adPersonalisation(tc, { knownMinor: ctx.knownMinor }));
      });
      return true;
    };
    let timer: ReturnType<typeof setInterval> | null = null;
    if (!attach()) timer = setInterval(() => { if (attach() && timer) clearInterval(timer); }, 500);
    return () => { stop = true; if (timer) clearInterval(timer); };
  }, [ctx]);
  return { ok, mode };
}

/** True once an ad may be asked for: the requests are resumed, and the H5 bootstrap is there (adBreak and adConfig push to adsbygoogle) when the owner has the
 *  rewarded ads. A consent taken back pauses the requests again. */
function useAdScript(ctx: AdsContext): boolean {
  const { ok: allowed, mode } = useAdConsent(ctx);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const w = window as W;
    const q = w.adsbygoogle;
    if (!ctx.enabled || !q) return;
    if (!allowed) { if (ctx.consentRequired) q.pauseAdRequests = 1; return; }
    // Non personalised unless Google's consent message said yes (and never for a known minor): updated when the answer changes.
    q.requestNonPersonalizedAds = mode === 'personalised' ? 0 : 1;
    if (ctx.rewarded && !w.adBreak) {
      w.adBreak = w.adConfig = (o: unknown) => { (w.adsbygoogle as unknown[]).push(o); };
      w.adConfig({ preloadAdBreaks: 'on' });
    }
    q.pauseAdRequests = 0;
    setLoaded(true);
  }, [allowed, mode, ctx]);
  return loaded && allowed;
}

async function post(path: string, body?: unknown): Promise<Response> {
  return fetch(withBasePath(path), {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
}

/** "Watch an ad, get 50 shards". Hidden with no publisher id, no H5 Games Ads approval (ctx.rewarded), no consent, no ad available, or no ad left today. A press on the button never starts an ad: it opens
 *  the screen that says "Watch an ad, get 50 shards" (with the link to the odds), and only its own Watch button starts one (Google's rewarded rule: the player
 *  chooses). `onGranted` gets the answer of the claim. `onAvailable` says whether the button can play an ad now (the main button of the packs page reads it);
 *  `buttonRef` lets that main button press this one (which opens the same screen). */
export function RewardedAdButton({ ctx, onGranted, className, label, onAvailable, buttonRef, left, cap, reward }: {
  ctx: AdsContext; onGranted: (r: AdClaimResult) => void; className?: string; label?: React.ReactNode; onAvailable?: (ok: boolean) => void; buttonRef?: React.Ref<HTMLButtonElement>;
  /** Ads left today and the daily cap, for the line of the sheet ("2 of 3 ads left today"). Both or none. */
  left?: number; cap?: number;
  /** What the server gives for an ad (LobbyState.adReward): the sheet says the same. Default 'shards'. */
  reward?: AdReward;
}): React.ReactElement | null {
  const loaded = useAdScript(ctx);
  const [state, setState] = useState<RewardState>('hidden');
  const [intro, setIntro] = useState(false);
  const ctl = useRef<ReturnType<typeof createRewardController> | null>(null);
  const cb = useRef(onGranted);
  cb.current = onGranted;
  const avail = useRef(onAvailable);
  avail.current = onAvailable;
  const shown = loaded && ctx.rewarded === true && state !== 'hidden';
  useEffect(() => { avail.current?.(shown); }, [shown]);
  useEffect(() => {
    if (!loaded || !ctx.rewarded) return;
    const w = window as W;
    ctl.current = createRewardController({
      adBreak: (o) => { (w.adBreak as (x: unknown) => void)(o); },
      ticket: async () => {
        const r = await post('/api/cards/ad/ticket');
        if (!r.ok) return null;
        const j = (await r.json()) as { ticket?: string };
        return typeof j.ticket === 'string' ? j.ticket : null;
      },
      grant: async (ticket) => {
        const r = await post('/api/cards/ad/claim', { ticket });
        if (r.ok) cb.current((await r.json()) as AdClaimResult);
        // Under 15 seconds, or no adViewed long enough: nothing was given. The page says so (A02, "Claim too soon").
        else if (r.status === 409 && ((await r.json().catch(() => null)) as { error?: string } | null)?.error === 'too_soon') cb.current({ granted: false, replayed: false, reason: 'too_soon' });
      },
      onState: setState,
    });
    ctl.current.probe();
  }, [loaded, ctx.rewarded]);
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback(() => { opener.current = document.activeElement as HTMLElement | null; setIntro(true); }, []);
  // Esc, the scrim, "Not now" and the close button all land here: focus goes back to what opened the sheet.
  const close = useCallback(() => { setIntro(false); const o = opener.current; if (o) window.setTimeout(() => o.focus(), 0); }, []);
  const watch = useCallback(() => { setIntro(false); ctl.current?.agree(); void ctl.current?.click(); }, []);
  if (!ctx.enabled || !shown) return null;
  return (
    <>
      <button type="button" ref={buttonRef} className={className ?? 'ux-btn ux-btn-ghost'} disabled={state === 'busy'} onClick={open} data-testid="cards-ad-button">
        {label ?? adCopy(reward).title}
      </button>
      {/* In a portal: the tile that holds the button has its own stacking context, which would put the screen under its neighbours. */}
      {intro ? createPortal(<AdIntro onWatch={watch} onClose={close} {...(reward ? { reward } : {})} {...(left !== undefined && cap !== undefined ? { left, cap } : {})} />, document.querySelector('.bvc') ?? document.body) : null}
    </>
  );
}

/** The screen before each ad (A01). It says what the ad gives, that those shards open packs and the cards stay with the player, links to the pack's odds, and
 *  starts nothing by itself. A dialog: the focus starts on the title and stays inside, Esc, the scrim, the close button and "Not now" close it. */
export function AdIntro({ onWatch, onClose, left, cap, reward }: { onWatch: () => void; onClose: () => void; left?: number; cap?: number; reward?: AdReward }): React.ReactElement {
  const copy = adCopy(reward);
  const box = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const items = Array.from(box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === title.current)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [onClose]);
  return (
    <>
      <div className="ad-scrim" aria-hidden="true" onClick={onClose} data-testid="cards-ad-scrim" />
      <div role="dialog" aria-modal="true" aria-labelledby="ad-intro-t" data-testid="cards-ad-intro" className="ad-intro" ref={box}>
        <button type="button" className="ad-x" aria-label="Close" onClick={onClose} data-testid="cards-ad-intro-x"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        <h2 id="ad-intro-t" tabIndex={-1} ref={title}>{copy.title}</h2>
        {copy.body ? <p>{copy.body}</p> : null}
        <p className="ad-meta">
          {copy.chip ? <span className="ad-lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3" /></svg>{copy.chip}</span> : null}
          {left !== undefined && cap !== undefined ? <span data-testid="cards-ad-intro-left">{adLeftLine(left, cap)}</span> : null}
        </p>
        <p><a href={withBasePath(AD_INTRO_ODDS_PATH)} data-testid="cards-ad-intro-odds">{AD_INTRO_ODDS_LABEL}</a></p>
        <div className="ad-acts">
          <button type="button" className="ad-go" onClick={onWatch} data-testid="cards-ad-intro-watch">Watch the ad</button>
          <button type="button" className="ad-no" onClick={onClose} data-testid="cards-ad-intro-close">Not now</button>
        </div>
      </div>
    </>
  );
}

/** The one display banner of the binder pages. Never place it next to an Open button. Needs consent, a publisher id and a slot id (NEXT_PUBLIC_CARDS_BANNER_SLOT),
 *  and not H5 Games Ads. An empty unit takes no space and shows no label. */
export function BinderBanner({ ctx }: { ctx: AdsContext }): React.ReactElement | null {
  const loaded = useAdScript(ctx);
  const pushed = useRef(false);
  const unit = useRef<HTMLModElement>(null);
  const [state, setState] = useState<BannerState>('waiting');
  useEffect(() => {
    const ins = unit.current;
    if (!loaded || !ins) return;
    const read = (): void => setState(bannerState(ins.getAttribute('data-ad-status')));
    const mo = new MutationObserver(read);
    mo.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
    read();
    if (!pushed.current) {
      pushed.current = true;
      try { ((window as W).adsbygoogle as unknown[]).push({}); } catch { /* no banner */ }
    }
    const late = setTimeout(() => setState((s) => (s === 'waiting' ? 'empty' : s)), BANNER_WAIT_MS);
    return () => { mo.disconnect(); clearTimeout(late); };
  }, [loaded]);
  const attrs = bannerAttributes(ctx);
  if (!loaded || !attrs) return null;
  return (
    <aside className="ad-banner" aria-label="Advertisement" data-testid="cards-banner" data-ad-state={state} hidden={state === 'empty'}>
      <span className="ad-banner-lbl" data-testid="cards-banner-label">Advertisement</span>
      <ins ref={unit} className="adsbygoogle" style={{ display: 'block' }} {...attrs} />
    </aside>
  );
}
