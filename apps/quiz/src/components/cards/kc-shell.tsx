'use client';

// KpopCards: the frame of every page, from the v6 prototype: the top bar (the rabbit and the name, five tabs, the packs and shards pills, the bell, the
// avatar with the level and the profile panel with the Sound and Vibration switches and the kpopquiz.org links), the phone tab bar, and the main area.
// It reads the wallet through useCards(); a signed-out visitor sees the bar and no wallet. The panels close on an outside tap and on Escape.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useMe } from '@/lib/auth/use-me';
import { useKcPrefs } from '@/lib/cards/kc-prefs';
import { useShortcuts } from '@/lib/keyboard-shortcuts';
import { AD_PILL_CHIP, AD_PILL_CHIP_MS, AD_KEPT_CHIP } from '@/lib/cards/ads';
import { walletView } from '@/lib/cards/economy';
import { KC } from '@/lib/kpopcards/contract';
import { kcPath } from '@/lib/cards/kc-paths';
import { withBasePath } from '@/lib/site/base-path';
import { MASCOT_PATH } from '@/lib/cards/ui-logo';
import { SiteSwitch } from '@/components/site-switch/site-switch';

import type { SiteSwitchModel } from '@/lib/site-switch/model';

import { Ico } from './card-art';
import { previewTick } from './opening-output';
import { useCards } from './cards-provider';
import { RhythmInviteAsk } from './rhythm-invite-ask';
import { usePendingInvite, useZonePost } from './rhythm-zone';


type TabId = 'lobby' | 'collection' | 'missions' | 'ranking' | 'help';
const TABS: readonly { id: TabId; href: string; label: string; icon: string }[] = [
  { id: 'lobby', href: kcPath.lobby, label: 'Lobby', icon: 'pack' },
  { id: 'collection', href: kcPath.collection, label: 'Collection', icon: 'binder' },
  { id: 'missions', href: kcPath.missions, label: 'Missions', icon: 'goals' },
  { id: 'ranking', href: kcPath.ranking, label: 'Ranking', icon: 'trophy' },
  { id: 'help', href: kcPath.help, label: 'Help', icon: 'help' },
];

/** The tab a path belongs to: the lobby holds the opening, the collection holds the card and the idol pages, the ranking the player pages. */
export function tabOf(path: string): TabId | null {
  const p = path.replace(/\/+$/, '') || '/';
  if (p === kcPath.lobby || p.startsWith(`${kcPath.lobby}/open`)) return 'lobby';
  if (p.startsWith(`${kcPath.lobby}/collection`) || p.startsWith(`${kcPath.lobby}/c/`) || p.startsWith(`${kcPath.lobby}/idol`)) return 'collection';
  if (p.startsWith(kcPath.missions)) return 'missions';
  if (p.startsWith(kcPath.ranking) || p.startsWith(`${kcPath.lobby}/u/`)) return 'ranking';
  if (p.startsWith(kcPath.help) || p.startsWith(kcPath.odds) || p.startsWith(kcPath.report)) return 'help';
  return null;
}

// Owner, 2026-11-23: the bar carries the site switcher of the other sites (KpopQuiz, OtakuQuiz, Bunnyverse; KpopCards is the current row). It IS the brand, as
// on the other sites: the button holds the rabbit and the KPOPCARDS wordmark. The model is read on the server (the layout); with none the bar keeps the
// plain brand link to the lobby, which the Lobby tab and the phone tab bar reach anyway.
export function KcShell({ children, switcher = null }: { children: React.ReactNode; switcher?: SiteSwitchModel | null }): React.ReactElement {
  const { status, lobby: w, newSet, refresh, toast, demo } = useCards();
  const path = usePathname() ?? '';
  const tab = tabOf(path);
  const me = useMe();
  const [prefs, setPrefs] = useKcPrefs();
  const [keys, setKeys] = useShortcuts();
  const [open, setOpen] = useState<'bell' | 'profile' | 'wallet' | null>(null);
  // ADS-READY-1 (A02): the chip "50 from ads" under the shards pill for 4 seconds after a rewarded ad gave its shards (the lobby sends the event).
  const [adChip, setAdChip] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const on = (): void => { setAdChip(true); if (t) clearTimeout(t); t = setTimeout(() => setAdChip(false), AD_PILL_CHIP_MS); };
    window.addEventListener(AD_GRANTED_EVENT, on);
    return () => { window.removeEventListener(AD_GRANTED_EVENT, on); if (t) clearTimeout(t); };
  }, []);
  const bar = useRef<HTMLDivElement>(null);

  // Reduced motion: the prototype's `rm` class (short fades instead of motion) on <html>, read again when the setting changes.
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = (): void => { root.classList.toggle('rm', mq.matches); };
    on();
    mq.addEventListener('change', on);
    return () => { mq.removeEventListener('change', on); root.classList.remove('rm'); };
  }, []);

  useEffect(() => { setOpen(null); }, [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event): void => { if (bar.current && !(e.target as Element | null)?.closest('.setwrap, .walletpop, .wallet-scrim')) setOpen(null); };
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('click', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', away); document.removeEventListener('keydown', key); };
  }, [open]);

  const lv = w ? { level: w.level.level, label: `Level ${w.level.level} \u00B7 ${w.level.title}`, progress: w.level.progress / 10, nextLabel: `${w.level.toNext} more card${w.level.toNext === 1 ? '' : 's'} to level ${w.level.nextLevel}` } : { level: 1, label: '', progress: 0, nextLabel: '' };
  const nick = w?.nickname ?? me?.profile?.username ?? (status === 'ready' ? 'you' : null);
  const initial = (me?.profile?.display_name ?? nick ?? '?').trim().charAt(0).toUpperCase() || '?';
  const items = w?.bell ?? [];
  const badges: Partial<Record<TabId, number>> = { collection: Math.max(newSet.size, w?.newCards ?? 0), missions: w?.claimable ?? 0 };
  const toggle = useCallback((which: 'bell' | 'profile' | 'wallet') => setOpen((o) => (o === which ? null : which)), []);
  const signedIn = status === 'ready' && !!w;
  // UX-1 T4: before the wallet is read, the bar holds the pills of both cases with grey bars for the numbers; the CSS keeps the one the head hint
  // (html[data-kc-in]) points to, so nothing in the bar moves when the answer comes.
  const loading = status === 'loading';
  // CARDS-UPGRADE-1 (NET_CARDS_RHYTHM): the browser's zone goes to the server once per visit, so the days of the rhythm are the player's own.
  useZonePost(signedIn, () => { void refresh(); });
  // NET_CARDS_INVITES: a friendship a visitor left waiting on an invite page is made once they are signed in (the sign-in button), or asked for once
  // (the free pack, review R3-3); a waiting invite older than a day is dropped.
  const pendingInvite = usePendingInvite(signedIn, (friend) => { toast(`You and ${friend} are friends.`); void refresh(); });

  const badge = (id: TabId): React.ReactElement | null => ((badges[id] ?? 0) > 0 ? <span className="badge" aria-label={`${badges[id]} ${id === 'collection' ? 'new' : 'to claim'}`}>{badges[id]}</span> : null);

  // The Bunnyverse rabbit (public/mascot), not the card icon of the older bar.
  const brandMark = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="kc-ico" src={withBasePath(MASCOT_PATH)} alt="" width={34} height={34} />
      <span className="kc-word">Kpop<b>Cards</b></span>
    </>
  );

  return (
    <>
      <header className="top" ref={bar}>
        <div className="wrap">
          {switcher ? <SiteSwitch model={switcher} label="KpopCards, switch site" brand={<span className="brand kc kc-brand">{brandMark}</span>} /> : (
            <Link className="brand kc" href={kcPath.lobby} aria-label="KpopCards lobby">{brandMark}</Link>
          )}
          <nav className="tabs" aria-label="KpopCards">
            {TABS.map((t) => (
              <Link key={t.id} href={t.href} {...(t.id === 'collection' ? { 'data-kc-target': 'collection' } : {})} aria-current={tab === t.id ? 'page' : undefined}><Ico name={t.icon} />{t.label}{t.id === 'collection' || t.id === 'missions' ? <> {badge(t.id)}</> : null}</Link>
            ))}
          </nav>
          <div className="wallet">
            {(status === 'guest' || loading) && demo ? (
              // UX-1 Q3 (HE9): a visitor has no wallet, so no empty pills with a dash: one pill says what they can do now and leads to the guest card of the lobby.
              <Link className={`pill pill-free${loading ? ' kc-ld-out' : ''}`} id="pill-free" href={`${kcPath.lobby}#guest`}><Ico name="pack" /><b>1 free pack</b></Link>
            ) : null}
            {loading ? (
              <>
                <span className="pill sk-packs kc-ld-in" aria-hidden="true"><Ico name="pack" /><span className="slot"><i className="sk" /></span><span className="lbl">packs</span></span>
                <span className="walletwrap kc-ld-in" aria-hidden="true">
                  <span className="pill pill-merged"><Ico name="pack" /><span className="slot"><i className="sk" /></span><span className="sep">·</span><svg className="gem" viewBox="0 0 24 24"><use href="#bvc-g-R" /></svg><span className="slot"><i className="sk" /></span></span>
                  <span className="pill sk-shards"><svg className="gem" viewBox="0 0 24 24"><use href="#bvc-g-R" /></svg><span className="slot"><i className="sk" /></span><span className="lbl">shards</span></span>
                </span>
              </>
            ) : null}
            {signedIn && w ? (
              <>
                <span className="pill" id="pill-packs" title="Free packs waiting"><Ico name="pack" /><span className="num"><b id="w-packs">{w.stock}</b>/{w.cap}</span><span className="lbl">packs</span></span>
                <div className="setwrap walletwrap">
                  {/* UX-1 Q3: up to 480 px the packs and the shards are one pill, "3/5 · 120", that opens the wallet (the CSS shows it there and hides the two others). */}
                  <button type="button" className="pill pillbtn pill-merged" id="pill-merged" aria-label={`${w.stock} of ${w.cap} packs ready, ${fmtN(w.shards)} shards. ${open === 'wallet' ? 'Wallet open.' : 'Open the wallet.'}`} aria-expanded={open === 'wallet'} aria-controls="wallet-pop" aria-haspopup="dialog" onClick={() => toggle('wallet')}><Ico name="pack" /><span className="slot"><b className="num">{w.stock}/{w.cap}</b></span><span className="sep" aria-hidden="true">·</span><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-R" /></svg><span className="slot"><b className="num">{fmtN(w.shards)}</b></span></button>
                  <button type="button" className="pill pillbtn" id="pill-shards" title="Shards" aria-label={`Shards ${w.shards}, ${open === 'wallet' ? 'wallet open' : 'open the wallet'}`} aria-expanded={open === 'wallet'} aria-controls="wallet-pop" aria-haspopup="dialog" onClick={() => toggle('wallet')}><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-R" /></svg><b id="w-shards" className="num">{w.shards}</b><span className="lbl">shards</span></button>
                  {adChip ? <span className="pillchip" role="status" data-testid="cards-ad-chip">{AD_PILL_CHIP}</span> : null}
                  {open === 'wallet' ? <WalletPop stock={w.stock} cap={w.cap} shards={w.shards} kept={w.shardsKept ?? 0} adsEnabled={w.adsEnabled && w.adReward !== 'pack'} adsCap={w.adsCap ?? KC.ADS_PER_DAY} onClose={() => setOpen(null)} /> : null}
                </div>
              </>
            ) : null}
            {signedIn || status === 'guest' || loading ? (
              <div className="setwrap">
                <button className="iconbtn" id="bell-btn" type="button" aria-label="Notifications" aria-expanded={open === 'bell'} aria-controls="bell-pop" onClick={() => toggle('bell')}>
                  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
                  {items.length > 0 ? <span className="dot" id="bell-n">{items.length}</span> : null}
                </button>
                <div className="setpop bellpop" id="bell-pop" hidden={open !== 'bell'}>
                  <b className="pop-h">Notifications</b>
                  <ul>
                    {items.length ? items.map((x) => <li key={`${x.id}-${x.title}`}><Link href={x.href}><i /><span>{x.title}<small>{x.text}</small></span></Link></li>) : <li className="empty">Nothing new right now.</li>}
                  </ul>
                </div>
              </div>
            ) : null}
            <div className="setwrap">
              {/* UX-1 Q3 (HE9): a visitor has no level, so no "Lv -" chip: the avatar is the round button of the prototype. */}
              <button className={`avatar${signedIn ? '' : loading ? ' kc-ld-av' : ' solo'}`} id="set-btn" type="button" aria-label="Your profile, sound and vibration" aria-expanded={open === 'profile'} aria-controls="set-pop" onClick={() => toggle('profile')}>
                <span className="av">{initial}</span>{signedIn ? <span className="lv" id="lv-chip">Lv {lv.level}</span> : loading ? <span className="lv kc-ld-in" aria-hidden="true"><i className="sk" /></span> : null}
              </button>
              <div className="setpop" id="set-pop" hidden={open !== 'profile'}>
                {signedIn ? (
                  <>
                    <div className="me"><span className="av big">{initial}</span><span><b>{nick}</b><small id="me-lv">{lv.label}</small></span></div>
                    <span className="bar"><i id="me-bar" style={{ width: `${lv.progress * 100}%` }} /></span>
                    <small className="me-next" id="me-next">{lv.nextLabel}</small>
                  </>
                ) : null}
                <label className="srow"><span><b>Sound</b><small>Rip, flip and reveal sounds</small></span><input type="checkbox" className="switch" id="o-snd" checked={prefs.sound} onChange={(e) => { setPrefs({ sound: e.target.checked }); if (e.target.checked) previewTick(); }} /></label>
                <label className="srow"><span><b>Vibration</b><small>On phones that support it</small></span><input type="checkbox" className="switch" id="o-hap" checked={prefs.vibration} onChange={(e) => setPrefs({ vibration: e.target.checked })} /></label>
                {/* UX-1 A3 (prototype D): on by default; off, 1 to 4, Enter and F do nothing (voice control types digits) */}
                <label className="srow"><span><b>Keyboard shortcuts (1 to 4, Enter, F)</b><small>Turn off if you use voice control.</small></span><input type="checkbox" className="switch" id="o-kbd" checked={keys} onChange={(e) => setKeys(e.target.checked)} /></label>
                {signedIn ? (
                  <Link className="srow linkrow" href={kcPath.ranking}><span><b>Your profile and ranking</b><small>Showcase, badges, friends</small></span><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></Link>
                ) : null}
                <a className="srow linkrow" href="https://kpopquiz.org" target="_blank" rel="noopener"><span><b>kpopquiz.org</b><small>Your account, quizzes and Kpopdle</small></span><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg></a>
              </div>
            </div>
          </div>
        </div>
      </header>
      <div className="kc-main" id="kc-main">{pendingInvite.ask ? <RhythmInviteAsk invite={pendingInvite.ask} onAdd={pendingInvite.accept} onDismiss={pendingInvite.dismiss} /> : null}{children}</div>
      <nav className="bottomnav" aria-label="KpopCards">
        {TABS.map((t) => (
          <Link key={t.id} href={t.href} {...(t.id === 'collection' ? { 'data-kc-target': 'collection' } : {})} aria-current={tab === t.id ? 'page' : undefined}><Ico name={t.icon} />{t.label}{t.id === 'collection' || t.id === 'missions' ? badge(t.id) : null}</Link>
        ))}
      </nav>
    </>
  );
}

const fmtN = (n: number): string => n.toLocaleString('en-US');

/** The wallet pill the player sees: the merged one up to 480 px, the shards pill above (UX-1 Q3). */
function walletPill(): HTMLElement | null {
  const m = document.getElementById('pill-merged');
  return m && m.getClientRects().length > 0 ? m : document.getElementById('pill-shards');
}

/** The event the lobby sends when a rewarded ad gave its shards: the bar shows the chip "50 from ads" under the shards pill for a few seconds. */
export const AD_GRANTED_EVENT = 'kc:ad-granted';

/**
 * A03, the shard wallet: a popover under the shards pill on a desktop, a sheet from the bottom edge on a phone (the same element, the sheet is CSS). Free shards
 * and kept shards, where shards come from and where they go. It closes on Escape, on an outside tap and on a route change (the shell does that).
 */
function WalletPop({ stock, cap, shards, kept, adsEnabled, adsCap, onClose }: { stock: number; cap: number; shards: number; kept: number; adsEnabled: boolean; adsCap: number; onClose: () => void }): React.ReactElement {
  const v = walletView({ shards, shardsKept: kept, adsEnabled, adsCap });
  const box = useRef<HTMLDivElement>(null);
  // The focus moves into the wallet when it opens, and back to the pill on Escape.
  useEffect(() => { box.current?.focus(); }, []);
  // On a phone the wallet is a sheet fixed to the screen: the bar has its own stacking context, so the sheet is drawn from a portal.
  const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
  const body = (
    <>
      <div className="wallet-scrim" aria-hidden="true" onClick={onClose} />
      <div className="walletpop" id="wallet-pop" role="dialog" aria-label="Shards" data-testid="cards-wallet" tabIndex={-1} ref={box} onKeyDown={(e) => { if (e.key === 'Escape') { onClose(); walletPill()?.focus(); } }}>
        <h2 className="wp-h">Shards <span className="num" data-testid="cards-wallet-total">{v.total}</span></h2>
        {/* UX-1 Q3: on a phone the one pill that opens the wallet also shows the packs, so the wallet says them too. */}
        <p className="wp-packs" data-testid="cards-wallet-packs"><b className="num">{stock}</b> of {cap} packs ready</p>
        {v.rows.map((r) => (
          <div className={`wp-row ${r.kind}`} key={r.kind} data-testid={`cards-wallet-${r.kind}`}>
            <span className="wp-ico" aria-hidden="true">{r.kind === 'kept' ? <svg viewBox="0 0 24 24" className="ico"><path d="M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3" /></svg> : <svg className="gem" viewBox="0 0 24 24"><use href="#bvc-g-R" /></svg>}</span>
            <span className="wp-tx"><span><b>{r.title}</b>{r.text}</span>{r.kind === 'kept' ? <span className="ad-lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3" /></svg>{AD_KEPT_CHIP}</span> : null}</span>
          </div>
        ))}
        {v.message ? <p className="wp-msg" data-testid="cards-wallet-msg">{v.message}</p> : null}
        <b className="wp-sub">Where shards come from</b>
        <ul>{v.comes.map((x) => <li key={x.a}><b>{x.a}</b>{x.b}</li>)}</ul>
        <b className="wp-sub">Where they go</b>
        <ul>{v.goes.map((x) => <li key={x.a}><b>{x.a}</b>{x.b}</li>)}</ul>
        <div className="wp-links">
          <Link href={kcPath.collection} onClick={onClose}>Recycle duplicates</Link>
          <Link href={`${kcPath.collection}?show=want`} onClick={onClose}>Craft</Link>
        </div>
      </div>
    </>
  );
  return phone ? createPortal(body, document.querySelector('.bvc') ?? document.body) : body;
}
