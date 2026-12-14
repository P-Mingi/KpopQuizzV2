'use client';

// KpopCards: the lobby (v6 prototype, #lobby): the pack on its stage with the stack, the Open buttons and three chips (next pack, midnight top-up, Gold
// guarantee); Choose your pack; Can't wait?; Almost there; the last pull; the six colour boxes; the pull history. Nothing is decided here: the wallet and the
// cards come from /api/cards. The opening itself is /kpopcards/open/<theme> (agent C's PackOpening, mounted by OpeningMount).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { RewardedAdButton } from '@/components/cards-bridge/ads-client';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { AD_TOAST_SOON, adCopy } from '@/lib/cards/ads';
import { mainButton, pityProgress, restingLine } from '@/lib/cards/economy';
import { ECON_ERRORS, craftCard, isEconError, wishCard } from '@/lib/cards/economy-api';
import { KC, isApiError } from '@/lib/kpopcards/contract';
import { formatCount } from '@/lib/format';
import { WEEK_GOALS } from '@/lib/cards/goals';
import { newKey } from '@/lib/kpopcards/registry';
import { paletteFor } from '@/lib/cards/ui-palette';
import { EDITION_RARITY } from '@/lib/cards/kc-editions';
import { kcPath } from '@/lib/cards/kc-paths';
import { THEMES, THEME_KEY, isThemeId, themeBy } from '@/lib/cards/kc-themes';
import { whenLabel } from '@/lib/cards/kc-time';
import { weekOf } from '@/lib/cards/kc-views';
import { PERIOD_MS, RARITIES, RARITY_LABEL, SHARD_PACK_COST, nextParisMidnight } from '@/lib/cards/rules';
import { countedCards, fmtClock, fmtHours, ownedCount } from '@/lib/cards/ui-model';
import { pushState, turnOff, turnOn } from '@/lib/cards/push-client';
import { openAllCount, openAllLabel, timerLine } from '@/lib/cards/rhythm-view';

import { CardFront, Gem, Ico } from './card-art';
import { AD_GRANTED_EVENT } from './kc-shell';
import { Pack3D } from './pack-3d';
import { PackHand } from './pack-hand';
import { groupInks, themeInks } from './pack-inks';
import { useCards } from './cards-provider';
import { PocketFoot } from './fav-star';
import { flyReward } from './reward-fly';
import { OddsBox } from './odds-box';
import { RhythmInviteCard } from './rhythm-invite';
import { RhythmBelow } from './rhythm-lobby';
import { RhythmFullArtChip } from './rhythm-today';
import { friendsPanelOn, useUpgrade } from './use-upgrade';
import { GuestCard } from './guest-card';
import { StickyOpen } from './sticky-open';
import { useLocalWhen } from './use-local-time';

import type { AdsContext } from '@/lib/cards/ads';
import type { AdClaimResult } from '@/lib/cards/types';
import type { AlmostItem } from '@/lib/kpopcards/contract';
import type { PushState } from '@/lib/cards/push-client';
import type { Rarity } from '@/lib/cards/types';
import type { WeekView } from '@/lib/cards/kc-views';
import type { CatalogOdds } from '@/lib/cards/types';

// The prototype controls exist in a development fixture only: the lazy import sits behind the production check, so a production build drops it.
const ProtoControls = process.env.NODE_ENV !== 'production' ? lazy(() => import('./proto-controls').then((m) => ({ default: m.ProtoControls }))) : null;

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** The aside of "On Bunnyverse" (the Kpopdle row, A3-03). Kpopdle grants packs (an older server answer: the prototype's "+1 pack each" would promise a pack for the quiz of the day too).
 *  A win is a Kpopdle win (a quiz of the day is finished, never won). At most the width of "+1 pack each" (78.6 px at 12.5 px), or the heading wraps. */
const QUIZ_ASIDE_DLE = 'Win: +1 pack';

// UX-1 Q19 (prototype B, W5): a pack is opened with shards, never bought ("Packs are never sold").
const SOURCE_LABEL: Record<string, string> = { stock: 'Pack', shards: 'Opened with shards', ad: 'Pack', bonus: 'Bonus pack', daily: 'Pack of the day', demo: 'Demo pack' };

/** `dailyGuest`: the group of today's pack of the day (server data, the same for everyone), for the signed-out visitor who has no wallet to read it from. */
export interface LobbyProps { ads: AdsContext; odds: CatalogOdds | null; dailyGuest?: { slug: string; name: string } | null }

export function LobbyView({ ads, odds, dailyGuest = null }: LobbyProps): React.ReactElement {
  const c = useCards({ clock: true });
  const { status, now, catalog, owned, lastPack, byN, toast, kc, socialHidden } = c;
  const w = c.lobby;
  // CARDS-UPGRADE-1 (lane C): the lot's flags. All off: today's lobby, to the character (components/cards/upgrade-flags-off.test.ts).
  const upg = useUpgrade();
  const rhythm = upg.rhythm;
  // The box shows only what the server grants: the quiz of the day gives a pack (inside the daily bonus cap, once a Paris day) while bridges.quizOfDay.enabled is true.
  const quizOn = w?.bridges?.quizOfDay?.enabled === true;
  const dleOn = w?.bridges?.kpopdle.enabled !== false;
  // A3-03: Kpopdle left the "On kpopquiz.org" box, so each box names its own pack source.
  const quizAside = quizOn ? '+1 pack a quiz' : null;
  const dleAside = dleOn ? QUIZ_ASIDE_DLE : null;
  const router = useRouter();
  const signIn = useSignIn();
  const ready = status === 'ready' && w !== null;
  const guest = status === 'guest';
  // UX-1 T4: before /api/cards/state answers, the lobby draws its final boxes with grey placeholders (no "-"). Signed in or not is not known yet: both the
  // guest card and the stage are in the page, and the CSS shows one from the hint the head script left on <html> (data-kc-in, components/cards/cards-landing.tsx).
  const loading = status === 'loading';
  const [theme, setThemeState] = useState<string>('all');
  const [adReady, setAdReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const adBtn = useRef<HTMLButtonElement | null>(null);
  const [push, setPush] = useState<PushState>('unsupported');

  useEffect(() => { if (w) setThemeState(w.theme); else { try { const t = localStorage.getItem(THEME_KEY); if (isThemeId(t)) setThemeState(t); } catch { /* private mode */ } } }, [w?.theme]);
  useEffect(() => { void pushState().then(setPush); }, []);

  // Owner decision 2026-11-18: his cards that are out of packs count in his number of cards and in his total.
  const counted = useMemo(() => countedCards(catalog, owned), [catalog, owned]);
  const total = catalog.cards.length;
  const ownTotal = counted.length;
  const daily = useMemo(() => { const g = w ? w.daily.group : dailyGuest; if (!g) return null; const p = paletteFor(`group:${g.name}`); return { slug: g.slug, name: g.name, a: p.a, c: p.c }; }, [w, dailyGuest]);
  // The pack of the day joins the shelf once the wallet is read; the snapping row must not stay on the pack that was first, so it starts at the left again (as the prototype's does).
  useEffect(() => { const el = document.getElementById('shelf'); if (el) el.scrollLeft = 0; }, [!!daily]);
  const own = useMemo(() => ownedCount(counted, owned), [counted, owned]);
  const lv = w ? { label: `Level ${w.level.level} \u00B7 ${w.level.title}`, nextLabel: `${w.level.toNext} more card${w.level.toNext === 1 ? '' : 's'} to level ${w.level.nextLevel}`, progress: w.level.progress / 10 } : { label: guest ? 'Level -' : '', nextLabel: guest ? 'Cards to collect to level up' : '', progress: 0 };
  const stock = w?.stock ?? 0;
  const cap = w?.cap ?? KC.STACK_CAP;
  const nextMs = w?.nextAt && now !== null ? Math.max(0, Date.parse(w.nextAt) - now) : 0;
  const midMs = w && now !== null ? Math.max(0, Date.parse(w.midnightAt) - now) : 0;
  // The reset of the day is at Paris midnight (the server's day). The player reads it on their own clock, worked out here after the mount (`now` is null before it).
  const resetAt = now === null ? null : w ? Date.parse(w.midnightAt) : nextParisMidnight(now);
  const reset = useLocalWhen(resetAt);
  const full = ready && stock >= cap;
  const rested = ready && (w?.timerLeft ?? 1) <= 0 && !full;
  const golden = w?.golden.next === true;
  const toGolden = w ? w.golden.packsUntil : null;
  const inks = themeInks(theme);

  const main = mainButton({ stock, shards: w?.shards ?? 0, adsLeft: w?.adsLeft ?? 0, adsAvailable: adReady && !!w?.adsEnabled, adReward: w?.adReward, nextMs: w?.nextAt ? nextMs : null });
  const hasPack = stock > 0;
  // Open all: today from a full stack of five; from 2 packs with the rhythm (the server takes 1 to 5 draws, CARDS-WEEK1 gap 1).
  const openN = rhythm ? openAllCount(stock) : stock >= KC.OPEN_MANY ? KC.OPEN_MANY : null;
  const openLabel = rhythm ? openAllLabel(stock) : stock > KC.OPEN_MANY ? `Open ${KC.OPEN_MANY}` : `Open all (${stock})`;
  const canShards = (w?.shards ?? 0) >= SHARD_PACK_COST;

  const goOpen = useCallback((kind: 'stock' | 'shards' | 'bonus', packs: 1 | 2 | 3 | 4 | 5 = 1): void => {
    if (kind === 'bonus') { router.push(kcPath.open('bonus')); return; }
    const q = kind === 'shards' ? '?from=shards' : '';
    router.push(packs > 1 ? kcPath.open(themeBy(theme).id, packs) : `${kcPath.open(themeBy(theme).id)}${q}`);
  }, [router, theme]);

  // A02: the answer of a claim. Granted: the shards fly into the pill, the toast, the chip on the pill; the cap reached or a claim too soon give nothing and say so.
  // The texts and the pill the reward flies into follow the reward the SERVER gives (w.adReward): shards by default, one pack with CARDS_AD_REWARD=pack.
  const ad = adCopy(w?.adReward);
  const onAdGranted = (r: AdClaimResult): void => {
    if (r.granted) {
      toast(ad.toastGranted);
      flyReward(document.getElementById(ad.flyTo), ad.flyAmount, adBtn.current);
      if (w?.adReward !== 'pack') window.dispatchEvent(new Event(AD_GRANTED_EVENT));
    } else if (r.reason === 'too_soon') toast(AD_TOAST_SOON);
    // UX-1 Q19: the time left to the reset of the ads (Paris midnight, the server's day), said as a countdown that is right in every zone
    else if (!r.replayed) toast(ad.toastCap((w ? Date.parse(w.midnightAt) : nextParisMidnight(Date.now())) - Date.now()));
    void c.refresh();
  };

  // The main action of a signed-in player (the guest card has its own, components/cards/guest-card.tsx).
  const primary = (): void => {
    if (!ready) return;
    if (main.kind === 'open') goOpen('stock');
    else if (main.kind === 'shards') goOpen('shards');
    else if (main.kind === 'ad') adBtn.current?.click();
    else toast(`${main.label}.`);
  };

  const choose = (id: string): void => {
    if (id === theme) return;
    setThemeState(id);
    try { localStorage.setItem(THEME_KEY, id); } catch { /* private mode */ }
    if (isThemeId(id)) void kc?.prefs({ theme: id });
  };

  const togglePush = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const next = push === 'on' ? await turnOff() : await turnOn();
      setPush(next);
      toast(next === 'on' ? "You'll get one notification when your packs are ready, never between 22:00 and 08:00, your time." : next === 'denied' ? 'Notifications are blocked in your browser settings.' : 'Notifications off.');
    } finally { setBusy(false); }
  };

  const [almost, setAlmost] = useState<AlmostItem[]>([]);
  const [friends, setFriends] = useState<{ pos: number; nickname: string; pct: number; me: boolean }[]>([]);
  useEffect(() => {
    if (!kc || !ready) return;
    let live = true;
    void kc.almost(4).then((r) => { if (live && !isApiError(r)) setAlmost(r.items); });
    if (friendsPanelOn(socialHidden, upg)) void kc.ranking('friends').then((r) => { if (live && !isApiError(r)) { const i = r.rows.findIndex((x) => x.me); const top = i >= 4 ? [...r.rows.slice(0, 3), r.rows[i]!] : r.rows.slice(0, 4); setFriends(top.map((x) => ({ pos: x.pos, nickname: x.nickname, pct: x.pct, me: x.me }))); } });
    return () => { live = false; };
  }, [kc, ready, w?.stock, w?.shards, own, socialHidden, upg.invites]);
  const last = useMemo(() => {
    if (lastPack) return lastPack.map((p) => ({ card: byN.get(p.n), isNew: p.isNew })).filter((x) => x.card);
    if (w?.last) return w.last.cards.map((p) => ({ card: byN.get(p.n), isNew: p.isNew })).filter((x) => x.card);
    return [];
  }, [lastPack, owned, byN, w?.last]);
  const topCards = useMemo(() => [...owned.keys()].map((n) => byN.get(n)).filter((x): x is NonNullable<typeof x> => !!x && !x.soon).sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || a.n - b.n).slice(0, 3), [owned, byN]);
  const adsLeft = w?.adsLeft ?? 0;
  const shards = w?.shards ?? 0;
  const pityLeft = w?.guarantee.left ?? null;
  const dailyUsed = w?.daily.used === true;
  // The development fixture has no push service (no VAPID key), yet it draws the tile as the prototype does: there it reads as "not turned on yet".
  const hl = ready && (w?.golden.opened ?? 0) > 0 && (push === 'off' || (c.fixture && push === 'unsupported'));
  const weekView = useMemo(() => (w ? weekOf(w.week, now ?? 0) : null), [w, now]);
  const bonusLeft = w?.bonusLeft ?? 0;

  return (
    <div className={`wrap page packs2 lobby${rhythm ? ' kcu-rhythm' : ''}${ready ? ' has-sticky' : ''}`}>
      <div className="p-head2">
        {/* The one H1 of /kpopcards is in the server HTML above (CardsIntro); "Your packs" is the H2 of this section. UX-1 Q4: the rhythm of the packs is
            the subtitle of the H1 now ("A pack every 10 min."), so no lede here. */}
        <h2 className="h1" id="t-lobby">Your packs</h2>
      </div>
      {/* UX-1 Q4 (prototype B): a visitor gets one card with one button in place of the stage, and the rule of the stack under it. */}
      {guest || loading ? (
        <>
          <GuestCard inks={inks} className={loading ? 'kc-ld-out' : undefined} />
          <p className={`after-line${loading ? ' kc-ld-out' : ''}`} id="guest-after">With an account: 1 new pack every {KC.PERIOD_MIN} min, up to {cap} waiting.</p>
        </>
      ) : null}
      {/* Lot 5: the quiet "still there?" check. After 2 hours without an action the server pauses the pack timer; one tap restarts it. It never costs a pack. */}
      {ready && w?.stillThere?.due ? (
        <div className="nudge" id="still-there" role="status">
          <p><b>Still there?</b> Your pack timer is paused after a while without any action. Tap to start it again. Nothing is taken.</p>
          <button type="button" className="btn-primary" id="still-btn" onClick={() => { void c.kc?.stillThere().then(() => c.refresh()); }}>I&rsquo;m here</button>
        </div>
      ) : null}

      {guest ? null : <div className={`stage${loading ? ' kc-ld kc-ld-in' : ''}`} id="stage" aria-busy={loading ? 'true' : undefined}>
        {loading ? <span className="golden-chip sk-chip" aria-hidden="true"><i className="sk" /></span> : <span className={`golden-chip${golden ? ' now' : ''}`} id="golden-chip" hidden={!ready || toGolden === null}>
          <svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-UR" /></svg>
          {/* before the wallet is read nobody knows when the golden pack comes: the rule of the game is written (the server HTML said "in null packs") */}
          {toGolden === null ? <><span className="lg">Every {KC.GOLDEN_EVERY}th pack is golden</span><span className="sh">Every {KC.GOLDEN_EVERY}th golden</span></> : <><span className="lg">{golden ? 'Next pack is golden' : `Golden pack in ${toGolden} packs`}</span><span className="sh">{golden ? 'Golden next' : `Golden in ${toGolden}`}</span></>}
        </span>}
        {/* UX-1 T4: the box of the hand has its final height from the server HTML (the CSS works it out from the width of the stage, as planHand does). */}
        {loading ? <div className="kph kph-sk" aria-hidden="true"><i className="pack-sk" /></div> : <PackHand id="pack" count={ready ? stock : 1} goldenIn={toGolden} theme={inks} empty={ready && !hasPack} label="Open a pack" disabled={!(!ready || hasPack || !main.disabled)} onOpen={primary} />}
        {ready ? (
          <div className="stackrow">
            <div className="stack" id="stack" aria-hidden="true">{Array.from({ length: Math.max(cap, stock) }, (_, i) => <i key={i} className={i < stock ? 'on' : undefined} />)}</div>
            <p className="stack-label" id="stack-label" aria-live="polite"><b className="num">{stock}</b> of {cap} packs ready{stock > cap ? ' (with bonus packs)' : ''}</p>
          </div>
        ) : loading ? (
          <div className="stackrow" aria-hidden="true">
            <div className="stack">{Array.from({ length: cap }, (_, i) => <i key={i} />)}</div>
            <p className="stack-label"><b className="num"><i className="sk" /></b> of {cap} packs ready</p>
          </div>
        ) : null}
        <div className="openrow">
          <button type="button" className="btn-primary xl" id="open-btn" onClick={primary} disabled={busy || !ready || main.disabled}><span id="open-label">{!ready ? 'Open a pack' : main.label}</span></button>
          {/* "Open all (N)": N is what the opening really takes in one go. The database opens one pack or exactly five (cards_open), so the button
              is there from a full stack of five; above five it opens five, and says so. */}
          {ready && openN !== null ? <button type="button" className="btn-x5" id="open5-btn" onClick={() => goOpen('stock', openN)}>{openLabel}</button> : null}
        </div>
        {ready && bonusLeft > 0 ? (
          // The pack a Kpopdle win or the quiz of the day earned. It is not in the stack: it opens from here, on its own button.
          <div className="bonus-line" id="bonus-line" role="status">
            <span className="bonus-txt"><b>Bonus pack ready</b></span>
            <button type="button" className="btn-primary" id="bonus-btn" onClick={() => goOpen('bonus')}>Open</button>
          </div>
        ) : null}
        <p className="hint" id="cta-sub">{!ready ? '' : hasPack ? 'You can also tap the pack.' : rested ? restingLine({ timerLeft: w?.timerLeft ?? 0, stock, cap }, reset?.time ?? null) ?? '' : main.kind === 'wait' && w?.nextAt ? `Or wait ${fmtClock(nextMs)} for a free pack.` : ''}</p>
        {ready ? (
          <div className="ichips">
            <span className="ichip">
              <span className="ring"><svg viewBox="0 0 48 48" aria-hidden="true"><circle className="bg" cx="24" cy="24" r="20" /><circle className="fg" id="ring-fg" cx="24" cy="24" r="20" strokeDasharray="125.66" strokeDashoffset={full ? 0 : rested ? 125.66 : (125.66 * (nextMs / PERIOD_MS)).toFixed(2)} /></svg></span>
              <span className="ct"><b className="num" id="timer-t">{full ? 'Stack full' : rested ? 'Daily limit' : fmtClock(nextMs)}</b><small id="timer-l">{full ? 'open one to start the timer' : rested ? (reset ? `back at ${reset.time}, your time` : 'back later today') : 'next pack'}</small></span>
            </span>
            <span className="ichip">
              <span className="moon"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg></span>
              <span className="ct"><b className="num" id="mid-t">{fmtHours(midMs)}</b><small>{reset ? `to the refill at ${reset.time}` : 'to the midnight refill'}</small></span>
            </span>
            {pityLeft !== null ? (
              <span className="ichip gold">
                <span className="moon gold"><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-UR" /></svg></span>
                <span className="ct"><b className="num" id="pity-t">{pityLeft <= 1 ? 'Next pack' : `${pityLeft} packs`}</b><small id="pity-l"><Link href={kcPath.odds}>{pityLeft <= 1 ? 'brings a sure Gold' : 'to a sure Gold'}</Link></small></span>
                <span className="pity" aria-hidden="true"><i id="pity-bar" style={{ width: `${pityProgress(pityLeft).toFixed(1)}%` }} /></span>
              </span>
            ) : null}
            {rhythm ? <RhythmFullArtChip up={w?.up} /> : null}
          </div>
        ) : loading ? (
          // UX-1 T4: the three chips with their labels and a grey bar for each number, so the stage keeps its height when the wallet is read.
          <div className="ichips" aria-hidden="true">
            <span className="ichip"><span className="ring sk-ring" /><span className="ct"><b className="num"><i className="sk" /></b><small>next pack</small></span></span>
            <span className="ichip"><span className="moon"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg></span><span className="ct"><b className="num"><i className="sk" /></b><small>{reset ? `to the refill at ${reset.time}` : 'to the midnight refill'}</small></span></span>
            <span className="ichip gold"><span className="moon gold"><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-UR" /></svg></span><span className="ct"><b className="num"><i className="sk" /></b><small>to a sure Gold</small></span></span>
          </div>
        ) : null}
      </div>}
      {/* UX-1 Q4: when "Open a pack" leaves the screen, a bar above the tabs takes it up (phones and tablets, where the tabs are at the bottom). */}
      {ready ? <StickyOpen label={main.label} disabled={busy || main.disabled} onOpen={primary} all={openN !== null && openLabel !== null ? { label: openLabel, onOpen: () => goOpen('stock', openN) } : null} /> : null}
      {rhythm && ready ? <RhythmBelow up={w?.up} line={timerLine({ full, rested, nextMs: w?.nextAt ? nextMs : null, resetTime: reset?.time ?? null, stock, cap })} daily={daily ? { name: daily.name } : null} dailyUsed={dailyUsed} goldLeft={toGolden} endOfStack={stock === 0} /> : null}

      <section className="shelf" aria-labelledby="t-shelf">
        <div className="shelf-head"><h2 className="h2" id="t-shelf">Choose your pack</h2><span>Same odds in every pack</span></div>
        <div className="shelf-row" id="shelf" role="radiogroup" aria-label="Packs">
          {daily ? (
            <div className="sp daily" style={{ '--p1': daily.a, '--p2': '#B48CFF', '--p3': daily.c } as Vars}>
              <span className="ribbon2">{dailyUsed ? 'Opened today' : 'Free today'}</span>
              <span className="sp-pack"><Pack3D kind="regular" w={58} theme={groupInks(daily.name, daily.a, daily.c)} lot="D" floor={false} /></span>
              <b>Pack of the day</b>
              <small>{daily.name} only {'·'} {dailyUsed ? 'a new one at midnight' : ready ? `${fmtHours(midMs)} left` : 'free once a day'}</small>
              <button type="button" className="sp-go" id="daily-btn" disabled={!guest && (!ready || dailyUsed)} onClick={() => (guest ? signIn({ title: 'Sign in to open packs', sub: 'Your collection lives with your account.' }) : router.push(kcPath.open('daily')))}>{dailyUsed ? 'Opened' : guest ? 'Sign in to open' : loading ? <><span className="kc-ld-out">Sign in to open</span><span className="kc-ld-in">Open free</span></> : 'Open free'}</button>{dailyUsed ? <span className="why" id="daily-why">You opened today's pack. A new one comes tomorrow.</span> : null}
            </div>
          ) : null}
          {THEMES.map((t) => (
            <button key={t.id} type="button" className="sp" role="radio" aria-checked={theme === t.id} data-theme={t.id} style={{ '--p1': t.c[0], '--p2': t.c[1], '--p3': t.c[2] } as Vars} onClick={() => choose(t.id)}>
              <span className="sp-pack"><Pack3D kind="regular" w={58} theme={themeInks(t.id)} lot="S" floor={false} /></span>
              <b>{t.name}</b>
              <small>{(w?.themes.find((x) => x.id === t.id)?.cards ?? (t.id === 'all' ? total : null)) !== null ? `${formatCount(w?.themes.find((x) => x.id === t.id)?.cards ?? total)} cards` : 'Themed pack'}</small>
              <span className="sp-sel">{theme === t.id ? <><Ico name="check" />Selected</> : 'Choose'}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="boost" aria-labelledby="t-boost">
        <div className="boost-head"><h2 className="h2" id="t-boost">Can&apos;t wait?</h2><span>Three ways to get more</span></div>
        <div className="tiles">
          {/* Nothing offers a rewarded ad before Google approved H5 Games Ads (ads.rewarded); a signed-in player sees the tile once an ad is there to watch. */}
          {guest && (ads.rewarded || (c.fixture && !ads.enabled)) ? (
            <div className="tile ad" id="tile-ad">
              <span className="ribbon">Free</span>
              <span className="t-ico"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9.5v5l4.5-2.5z" /></svg></span>
              <h3>Watch an ad</h3>
              <p className="big"><span>{ad.tile.n}</span><small>{ad.tile.unit}</small></p>
              <p id="ad-s">{ad.boxSignedOut}</p>
              <div className="t-act"><button type="button" className="btn-ad" onClick={() => signIn({ title: 'Sign in to watch an ad', sub: 'Shards belong to your account.' })}><span className="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg></span><span id="ad-lbl">Sign in to watch</span></button></div>
            </div>
          ) : null}
          {ready && w && w.adsEnabled && (ads.rewarded || (c.fixture && !ads.enabled)) ? (
            <div className="tile ad" id="tile-ad" hidden={ads.rewarded === true && adsLeft > 0 && !adReady}>
              <span className="ribbon">Free</span>
              <span className="t-ico"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9.5v5l4.5-2.5z" /></svg></span>
              <h3>Watch an ad</h3>
              <p className="big"><span>{ad.tile.n}</span><small>{ad.tile.unit}</small></p>
              <p id="ad-s">{adsLeft > 0 ? ad.boxLine : ad.boxNone}</p>
              <div className="t-act">
                {adsLeft > 0 && c.fixture && !ads.enabled ? (
                  // Development fixture without an ad context: no ad provider here, so the button draws the same and grants through the mock.
                  <button type="button" className="btn-ad" ref={adBtn} onClick={() => { void c.kc?.adTicket().then((t) => (isApiError(t) ? null : c.kc!.adGrant({ key: newKey(), ticket: t.ticket }))).then((r) => { if (r && !isApiError(r)) onAdGranted({ granted: true, replayed: false, shards: r.shards, shardsKept: r.shardsKept }); }); }}><span className="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg></span><span id="ad-lbl">Watch an ad</span></button>
                ) : adsLeft > 0 ? (
                  <RewardedAdButton ctx={ads} className="btn-ad" buttonRef={adBtn} onAvailable={setAdReady} left={adsLeft} cap={w?.adsCap ?? KC.ADS_PER_DAY} reward={w?.adReward ?? 'shards'} onGranted={(r) => { if (c.fixture && r.granted) { void c.kc?.adGrant({ key: newKey(), ticket: 'fixture' }).then(() => onAdGranted(r)); } else onAdGranted(r); }} label={<><span className="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg></span><span id="ad-lbl">Watch an ad</span></>} />
                ) : <button type="button" className="btn-ad" disabled><span className="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg></span><span id="ad-lbl">Back at midnight</span></button>}
              </div>
            </div>
          ) : null}
          <div className="tile sh" id="tile-sh">
            <span className="t-ico"><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-R" /></svg></span>
            <h3>Use {SHARD_PACK_COST} shards</h3>
            <p className="big"><span id="sh-n">{guest ? '-' : shards}</span><small>of {SHARD_PACK_COST}</small></p>
            <span className="sh-bar"><i id="sh-bar" style={{ width: `${Math.min(100, (shards / SHARD_PACK_COST) * 100)}%` }} /></span>
            <p id="sh-s">{guest ? `${SHARD_PACK_COST} shards open a pack` : canShards ? (shards >= SHARD_PACK_COST * 2 ? `Enough for ${Math.floor(shards / SHARD_PACK_COST)} packs` : 'Ready to open a pack') : `${SHARD_PACK_COST - shards} more to open a pack`}</p>
            <div className="t-act"><button type="button" className="btn-sh" id="buy-btn" disabled={!ready || !canShards} onClick={() => goOpen('shards')}>{canShards ? 'Open a pack' : 'Not enough shards yet'}</button></div>
          </div>
          {push !== 'unsupported' || c.fixture ? (
            <div className={`tile nt${hl ? ' hl' : ''}`} id="tile-nt">
              {hl ? <span className="rec" id="nt-rec">Suggested</span> : null}
              <span className="t-ico"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg></span>
              <h3>Notify me</h3>
              <p>One notification when your {cap} packs are ready. Never between 22:00 and 08:00, your time.</p>
              <div className="t-act"><button type="button" className="btn-nt" id="notify" aria-pressed={push === 'on'} disabled={busy || push === 'denied' || push === 'unsupported' || !ready} onClick={() => void togglePush()}><Ico name="check" /><span id="nt-lbl">{push === 'denied' ? 'Blocked' : push === 'on' ? 'On' : 'Turn on'}</span></button></div>
            </div>
          ) : null}
        </div>
        <p className="craft-hint">Missing a card? Craft it with shards from its page in the binder.</p>
      </section>

      <section className="almost" aria-labelledby="t-almost">
        <div className="sec-head"><h2 className="h2" id="t-almost">Almost there</h2><span>Cards that would finish something</span></div>
        <div className="almost-row" id="almost">
          {almost.length ? almost.map((x) => {
            const m = byN.get(x.next.n);
            if (!m) return null;
            // The prototype colours a row with its section's colour (an idol with its group's, a soloist with the Soloists').
            const col = catalog.sections.find((s) => s.ns.includes(m.n))?.color ?? paletteFor(`group:${x.name}`).dot;
            return (
              <div className="al" key={`${x.type}-${x.id}`} style={{ '--c': col } as Vars}>
                <span className="al-card"><CardFront card={m} /></span>
                <span className="al-txt"><b>{x.name}</b><small>{x.type === 'group' ? `${x.missing} card${x.missing > 1 ? 's' : ''} to finish${x.rewardPacks ? ` \u00B7 +${x.rewardPacks} pack${x.rewardPacks > 1 ? 's' : ''}` : ''}` : `1 edition left: ${RARITY_LABEL[m.rarity]}`}</small><span className="bar"><i style={{ width: `${((x.owned / x.total) * 100).toFixed(0)}%` }} /></span></span>
                {/* The server decides (AlmostItem.craft): when the shards cover the missing card, the prototype's "Craft · cost" button (data-craft), for a group
                    row too; otherwise an idol row offers the wishlist and a group row its page. */}
                {x.craft?.canAfford ? <button type="button" className="al-btn" data-craft={m.n} onClick={async () => { const r = await craftCard(m.n); if (isEconError(r)) toast(ECON_ERRORS[r.error] ?? ECON_ERRORS.failed!); else toast(`${m.name} is in your binder. ${r.card.cost} shards spent.`); await c.refresh(); }}>Craft {'\u00B7'} {x.craft.cost}</button>
                  : x.type === 'idol' ? (ready ? <button type="button" className="al-btn" data-want={m.n} aria-pressed={x.wished} onClick={async () => { const r = await wishCard(m.n, !x.wished); if (isEconError(r)) toast(ECON_ERRORS[r.error] ?? ECON_ERRORS.failed!); else await c.refresh(); }}>{x.wished ? 'Wished' : 'Wishlist'}</button> : null)
                  : <Link className="al-btn" href={kcPath.group(x.slug)}>Show</Link>}
              </div>
            );
          }) : <p className="emptyline">Open a few packs: groups and idols close to complete show up here.</p>}
        </div>
      </section>

      <div className="col">
        <div className="sec-head"><h2 className="h2">Last pull</h2><span id="last-when">{last.length ? 'Tap a card to see it in full' : ''}</span></div>
        {last.length ? (
          <div className="strip" id="last">
            {last.map((x, i) => (
              <div className="pw" key={`${x.card!.n}-${i}`}>
                <Link className="pocket" href={kcPath.card(x.card!.num)} aria-label={`${x.card!.name}, ${RARITY_LABEL[x.card!.rarity]}${x.isNew ? ', new' : ''}`}><CardFront card={x.card!} /></Link>
                <PocketFoot n={x.card!.n} name={x.card!.name} edition={RARITY_LABEL[x.card!.rarity]} isNew={x.isNew} copies={1} />
              </div>
            ))}
          </div>
        ) : <p className="emptyline" id="last-empty">Your last 5 cards will show here.</p>}

        <div className="more">
          <div className="mx m-coll">
            <div className="mx-head"><span className="mx-ico"><Ico name="binder" /></span><h2 className="h2">Your collection</h2></div>
            <div className="coll-row">
              <span className="ringbig"><svg viewBox="0 0 80 80" aria-hidden="true"><circle className="bg" cx="40" cy="40" r="34" /><circle className="fg" id="coll-ring" cx="40" cy="40" r="34" strokeDasharray="213.6" strokeDashoffset={(213.6 * (1 - (ownTotal ? own / ownTotal : 0))).toFixed(1)} /></svg><b className="num" id="a-pct">{total ? Math.round((own / total) * 100) : 0}%</b></span>
              <div className="coll-txt"><p><b className="num" id="a-own">{formatCount(own)}</b> of <span className="num" id="a-total">{formatCount(ownTotal)}</span> cards</p><p className="lvl" id="a-lvl">{lv.label}</p><span className="bar"><i id="a-bar" style={{ width: `${lv.progress * 100}%` }} /></span><small id="a-next">{lv.nextLabel}</small></div>
            </div>
            <div className="mini-fan" id="mini-fan" aria-hidden="true">{topCards.map((d, i) => <span key={d.n} style={{ '--i': i } as Vars}><CardFront card={d} /></span>)}</div>
            <Link href={kcPath.collection} className="mx-btn">Open the collection</Link>
          </div>
          <div className="mx m-week">
            <div className="mx-head"><span className="mx-ico"><Ico name="goals" /></span><h2 className="h2">This week</h2><span className="mx-aside" id="wk-left">{(guest ? guestWeek(now ?? Date.now()) : weekView)?.leftLabel ?? ''}</span></div>
            <WeekList week={guest ? guestWeek(now ?? Date.now()) : weekView} />
            <Link href={kcPath.missions} className="mx-btn">All missions and sets</Link>
          </div>
          {!friendsPanelOn(socialHidden, upg) ? null : <div className="mx m-rank">
            <div className="mx-head"><span className="mx-ico"><Ico name="trophy" /></span><h2 className="h2">Friends</h2><span className="mx-aside">By completion</span></div>
            <ol className="rk-mini" id="rk-mini">
              {guest ? [1, 2, 3, 4].map((k) => <li key={k} className={k === 4 ? 'me' : undefined}><span className="pos">-</span><span className="av sm" /><b>{k === 4 ? 'You' : '-'}</b><span className="num">-</span></li>) : null}
              {friends.map((x) => <li key={`${x.pos}-${x.nickname}`} className={x.me ? 'me' : undefined}><span className="pos">{x.pos}</span><span className="av sm">{x.nickname.charAt(0).toUpperCase()}</span><b>{x.me ? 'You' : x.nickname}</b><span className="num">{x.pct}%</span></li>)}
            </ol>
            {upg.invites && ready ? <RhythmInviteCard className="kcu-invite-lobby" /> : null}
            <Link href={kcPath.ranking} className="mx-btn">Full ranking</Link>
          </div>}
          {/* The prototype's three rows, always, with its words ("Finish it for a pack, opened here.") while the server grants the pack
              (bridges.quizOfDay.enabled); with the bridges off the rows promise nothing and the aside names the source of packs that is on. */}
          <div className="mx m-quiz">
            <div className="mx-head"><span className="mx-ico"><Ico name="help" /></span><h2 className="h2">On kpopquiz.org</h2>{quizAside ? <span className="mx-aside">{quizAside}</span> : null}</div>
            <a className="qrow" href="https://kpopquiz.org/daily" target="_blank" rel="noopener"><b>Quiz of the day</b><span>{quizOn ? 'Finish it for a pack, opened here.' : "Today's quiz, on kpopquiz.org."}</span></a>
            <a className="qrow" href="https://kpopquiz.org" target="_blank" rel="noopener"><b>Your account</b><span>One account for kpopquiz.org and KpopCards.</span></a>
          </div>
          {/* A3-03: Kpopdle lives on bunnyverse.org/kpopdle (kpopquiz.org has no /kpopdle: that link was a dead end), so it is a same-site link in its own box. */}
          <div className="mx m-quiz m-bv">
            <div className="mx-head"><span className="mx-ico"><Ico name="help" /></span><h2 className="h2">On Bunnyverse</h2>{dleAside ? <span className="mx-aside">{dleAside}</span> : null}</div>
            <Link className="qrow" href="/kpopdle"><b>Kpopdle</b><span>{dleOn ? <>Guess today&apos;s idol. A win gives a pack.</> : <>Guess today&apos;s idol.</>}</span></Link>
          </div>
          <div className="mx m-odds" id="odds-box">
            <div className="mx-head"><span className="mx-ico"><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-L" /></svg></span><h2 className="h2">Drop rates</h2><span className="mx-aside">The same for everyone</span></div>
            <OddsBox odds={odds} pityLeft={pityLeft} />
          </div>
        </div>

        {(w?.recent ?? []).length > 0 ? (
          <div id="hist-wrap">
            <div className="sec-head"><h2 className="h2">Pull history</h2><span>Your last 10 packs</span></div>
            <ol className="hist" id="hist">
              {(w?.recent ?? []).map((h) => { const r: Rarity = EDITION_RARITY[h.best]; return (
                <li key={h.at}><span className="when">{now !== null ? whenLabel(Date.parse(h.at), now) : ''}</span><span className="best"><Gem r={r} className={`gem gc-${r}`} />{RARITY_LABEL[r]}</span><span>{SOURCE_LABEL[h.source] ?? 'Pack'}</span>{h.newCount !== null ? <span className="nw"><b>{h.newCount}</b> new</span> : null}</li>
              ); })}
            </ol>
          </div>
        ) : null}
      </div>

      {ProtoControls && c.fixture ? <Suspense fallback={null}><ProtoControls /></Suspense> : null}
      <footer className="foot"><Link href={kcPath.credits}>Photo credits</Link><Link href={kcPath.report}>Report a photo</Link><span>KpopCards is free. Packs are never sold. bunnyverse.org/kpopcards, part of Bunnyverse.</span><span id="age-note">KpopCards is for players aged 15 and up.</span></footer>
    </div>
  );
}

/** The week of a visitor: the goals are the rules (goals.ts), the progress is zero, and the week ends as the signed-in list says (Monday, Paris). */
export function guestWeek(now: number): WeekView {
  const day = new Date(now).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 7);
  return weekOf({
    endsAt: d.toISOString(), done: false, claimed: false, rewardPacks: WEEK_GOALS.rewardPacks, rewardShards: WEEK_GOALS.rewardShards,
    items: [
      { key: 'packs', label: `Open ${WEEK_GOALS.packs} packs`, value: 0, goal: WEEK_GOALS.packs },
      { key: 'dle', label: `Win ${WEEK_GOALS.wins} Kpopdle games`, value: 0, goal: WEEK_GOALS.wins },
      { key: 'newc', label: `Add ${WEEK_GOALS.cards} new cards to your binder`, value: 0, goal: WEEK_GOALS.cards },
    ],
  }, now);
}

export function WeekList({ week }: { week: WeekView | null }): React.ReactElement {
  if (!week) return <ul className="wk" id="wk-mini"><li className="done" hidden /></ul>;
  return (
    <ul className="wk" id="wk-mini">
      {week.items.map((x) => { const v = Math.min(x.value, x.target); const done = v >= x.target; return (
        <li key={x.key} className={done ? 'done' : ''}><span className="tick"><Ico name="check" /></span><span>{x.label}</span><small>{v} of {x.target}</small><span className="bar"><i style={{ width: `${(v / x.target) * 100}%` }} /></span></li>
      ); })}
    </ul>
  );
}
