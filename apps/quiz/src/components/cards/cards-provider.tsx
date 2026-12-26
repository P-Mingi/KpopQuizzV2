'use client';

// Bunnyverse Cards, lane U: what the Cards pages share while the player moves between Packs and Binder: the catalog (handed down by the
// server layout), the wallet read from GET /api/cards/state, a one second clock, the cards pulled and not yet looked at (the Binder badge)
// and the small toast. A guest (401) gets status 'guest' and no wallet: no page shows a fake stack.
import { createContext, use, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { isError } from '@/lib/cards/ui-api';
import { createHttpApi } from '@/lib/kpopcards/http-api';
import { createHttpUpgradeApi } from '@/lib/kpopcards/http-upgrade';
import { legacyApi } from '@/lib/kpopcards/legacy';
import { setKcApi } from '@/lib/kpopcards/registry';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import { syncPrefs } from './opening-prefs-sync';
import { ownedMap, withOwnedRetired } from '@/lib/cards/ui-model';

import { Design3Provider } from './card-design3-ctx';
import { clearPendingDemo, deviceId, pendingDemo } from './demo-store';

import type { CardsApi, RecycleResult } from '@/lib/cards/ui-api';
import type { KpopCardsApi, LobbyState } from '@/lib/kpopcards/contract';
import type { KpopCardsUpgradeApi, UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';
import type { OpenResult, OpenedCard, OwnedEntry, WalletState } from '@/lib/cards/types';
import type { SlimCard, SlimCatalog, SlimPano } from '@/lib/cards/ui-types';

export type CardsStatus = 'loading' | 'guest' | 'ready' | 'error';

export interface CardsCtx {
  status: CardsStatus;
  state: WalletState | null;
  catalog: SlimCatalog;
  byN: Map<number, SlimCard>;
  owned: Map<number, OwnedEntry>;
  /** Lot 7: the panoramas of the catalog by pano_no, and the pano_no of those the player holds (the wallet's `panoramas`). */
  panoByP: Map<number, SlimPano>;
  panoOwned: ReadonlySet<number>;
  api: CardsApi | null;
  /** The contract's API (the seeded mock in a development fixture, the fetch client otherwise) and the lobby state it last answered (null for a guest or before the first read). */
  kc: KpopCardsApi | null;
  lobby: LobbyState | null;
  fixture: boolean;
  /** Development fixture only: the prototype's example binder is in place and nothing was opened yet (the prototype shows a line about it). */
  protoExample: boolean;
  /** Point A18: the server can draw a demo pack for a signed-out visitor (a secret is set); false: the sign-in call to action only. */
  demo: boolean;
  /** NET_CARDS_SOCIAL_HIDDEN (server flag, read by the layout): the friends panel and the "Everyone" ranking are hidden. */
  socialHidden: boolean;
  /** CARDS-V4: NET_CARDS_OPENING4 (server flag, read by the layout): one pack opens in the v4 opening (opening-mount.tsx). Absent: today's opening. */
  opening4?: boolean;
  /** CARDS-UPGRADE-1 (hour 0, seam S0): the lot's six flags, read on the server by the layout (lib/cards/upgrade-flags.ts). All off: today's UI.
   *  Screens read it with use-upgrade.ts useUpgrade(), never directly. */
  upgrade: UpgradeFlags;
  /** CARDS-UPGRADE-1: the client of the lot's new routes (upgrade-contract.ts KpopCardsUpgradeApi). Lane A wires it (checkpoint A0); absent or null
   *  until then. Screens read it with use-upgrade.ts useUpgradeApi(). */
  kcu?: KpopCardsUpgradeApi | null;
  lastPack: OpenedCard[] | null;
  newSet: ReadonlySet<number>;
  clearNew: (n?: number) => void;
  applyResult: (r: OpenResult) => void;
  refresh: () => Promise<void>;
  toggleFav: (n: number) => Promise<void>;
  recycle: () => Promise<RecycleResult | { error: string }>;
  toast: (msg: string) => void;
}

const Ctx = createContext<CardsCtx | null>(null);
/** The clock ticks every second, so it has its own context: a screen that shows no time (the binder, a card, the opening) must not draw its cards again each second. */
const ClockCtx = createContext<number | null>(null);

/** ms since epoch, null until the browser has mounted (so the server and the first client paint agree). */
export interface CardsClock { now: number | null }

/** The cards of the page. `useCards({ clock: true })` adds `now`, and draws the component again every second: only where a time is shown. */
export function useCards(opt: { clock: true }): CardsCtx & CardsClock;
export function useCards(): CardsCtx;
export function useCards(opt?: { clock: true }): CardsCtx | (CardsCtx & CardsClock) {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCards outside CardsProvider');
  // `use` (not a hook with an order) may be called under a condition.
  return opt?.clock ? { ...c, now: use(ClockCtx) } : c;
}

export function CardsProvider({ catalog: base, fixture, demo = false, socialHidden = false, upgrade = UPGRADE_FLAGS_OFF, design3 = false, opening4 = false, children }: { catalog: SlimCatalog; fixture: boolean; demo?: boolean; socialHidden?: boolean; upgrade?: UpgradeFlags; design3?: boolean; opening4?: boolean; children: React.ReactNode }): React.ReactElement {
  const [api, setApi] = useState<CardsApi | null>(null);
  const [kc, setKc] = useState<KpopCardsApi | null>(null);
  const [kcu, setKcu] = useState<KpopCardsUpgradeApi | null>(null);
  const [upgradeOverride, setUpgradeOverride] = useState<UpgradeFlags | null>(null);
  // The flags the screens see: the server's (the layout), or the fixture's `?kcflags=` override (development fixture only).
  const flags = upgradeOverride ?? upgrade;
  const upgradeRef = useRef<UpgradeFlags>(upgrade);
  upgradeRef.current = flags;
  const [status, setStatus] = useState<CardsStatus>('loading');
  const [state, setState] = useState<WalletState | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [protoExample, setProtoExample] = useState(false);
  const [lastPack, setLastPack] = useState<OpenedCard[] | null>(null);
  const [newSet, setNewSet] = useState<ReadonlySet<number>>(new Set());
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const owned = useMemo(() => ownedMap(state?.owned ?? []), [state]);
  // Owner decision 2026-11-18: the cards the player owns that are out of packs stay in the binder, as the "New photo coming" frame.
  const catalog = useMemo(() => withOwnedRetired(base, owned), [base, owned]);
  const byN = useMemo(() => new Map([...base.retired, ...base.cards].map((c) => [c.n, c])), [base]);
  const panoByP = useMemo(() => new Map((catalog.panos ?? []).map((p) => [p.p, p])), [catalog]);
  const panoOwned = useMemo<ReadonlySet<number>>(() => new Set(state?.panoramas ?? []), [state]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      // NODE_ENV is inlined by the build: in production this branch (and the mock with its fixture) is dead code and leaves the bundle.
      const [mock, fx, ex, mockUp] = process.env.NODE_ENV !== 'production' && fixture ? await Promise.all([import('@/lib/kpopcards/mock-api'), import('@/lib/cards/ui-fixture'), import('./proto-example'), import('@/lib/kpopcards/mock-upgrade')]) : [null, null, null, null];
      const world = mock && fx ? mock.fixtureWorld(fx.fixtureCatalog()) : null;
      const themes = fx ? fx.fixtureThemes(fx.fixtureCatalog()) : null;
      if (world && themes) for (const [id, t] of themes) world.themeOf.set(id, t);
      const k = mock && world ? mock.createMockApi({ world, example: new URLSearchParams(window.location.search).get('kcstate') !== 'empty', nickname: 'mingi' }) : createHttpApi();
      const example = new URLSearchParams(window.location.search).get('kcstate') !== 'empty';
      if (mock && fx && ex && example && 'data' in k && ex.applyProtoExample((k as { data: Parameters<typeof ex.applyProtoExample>[0] }).data, fx.fixtureCatalog().cards, Date.now())) setProtoExample(true);
      if (mock && fx && ex && 'data' in k) ex.applyDevOwn((k as { data: Parameters<typeof ex.applyProtoExample>[0] }).data, fx.fixtureCatalog().cards, window.location.search, Date.now());
      // Development fixture only: the prototype controls on window.__kcMock and the ?kcpack= pattern of the next pack (agent A's
      // installDevHooks), so the QA harness opens the same pack as the prototype's seed. Dead code in production, like the mock.
      if (mock && world) mock.installDevHooks(k as Parameters<typeof mock.installDevHooks>[0], window as unknown as Record<string, unknown>, window.location.search);
      // CARDS-UPGRADE-1 (checkpoint A0): the client of the lot's new routes. Production: fetch. Development fixture: the in-memory twin on the same player, with the
      // flags of `?kcflags=v7,rhythm,auto,invites,collector,types` when given (the provider's flags follow, so the screens and the mock agree) and `?kcup=` (mock-upgrade.ts).
      let ku: KpopCardsUpgradeApi = createHttpUpgradeApi();
      let kuFlags: UpgradeFlags | null = null;
      if (mock && world && mockUp) {
        kuFlags = mockUp.parseUpgradeFlags(window.location.search);
        const mu = mockUp.createMockUpgrade(k as Parameters<typeof mockUp.createMockUpgrade>[0], kuFlags ?? upgradeRef.current);
        mockUp.installUpgradeDevHooks(mu, window as unknown as Record<string, unknown>, window.location.search, k as Parameters<typeof mockUp.installUpgradeDevHooks>[3]);
        ku = mu;
      }
      if (!alive) return;
      if (kuFlags) setUpgradeOverride(kuFlags);
      setKcu(ku);
      setKcApi(k);
      setKc(k);
      const a = legacyApi(k);
      setApi(a);
      // Development fixture only: ?kcstate=guest shows the signed-out lobby (the QA harness and the prototype's guest view).
      const r = process.env.NODE_ENV !== 'production' && fixture && new URLSearchParams(window.location.search).get('kcstate') === 'guest' ? null : await a.state();
      if (!alive) return;
      if (r === null) setStatus('guest');
      else if (isError(r)) setStatus('error');
      else { setState(r); setStatus('ready'); }
    })();
    return () => { alive = false; };
  }, [fixture]);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const prefSound = (state as LobbyState | null)?.prefs?.sound;
  const prefVibration = (state as LobbyState | null)?.prefs?.vibration;
  useEffect(() => syncPrefs(kc, prefSound === undefined || prefVibration === undefined ? null : { sound: prefSound, vibration: prefVibration }), [kc, prefSound, prefVibration]);

  const refresh = useCallback(async (): Promise<void> => {
    if (!api) return;
    const r = await api.state();
    if (r && !isError(r)) setState(r);
  }, [api]);

  // The refill and the midnight happen on the server: when the clock passes either, read the wallet again (once per instant).
  const refetchAt = useRef<number | null>(null);
  useEffect(() => {
    if (!state || now === null) return;
    const due = [state.nextAt, state.midnightAt].filter((x): x is string => !!x).map((x) => Date.parse(x)).filter((t) => t <= now);
    if (due.length === 0) { refetchAt.current = null; return; }
    const key = Math.max(...due);
    if (refetchAt.current === key) return;
    refetchAt.current = key;
    void refresh();
  }, [state, now, refresh]);

  const toast = useCallback((msg: string): void => {
    setToastMsg(msg); setToastOn(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastOn(false), 3800);
  }, []);

  const applyResult = useCallback((r: OpenResult): void => {
    setState(r.state);
    setProtoExample(false);
    setLastPack(r.pack.cards);
    setNewSet((prev) => { const s = new Set(prev); for (const c of r.pack.cards) if (c.isNew) s.add(c.n); return s; });
  }, []);

  // Point A18: a demo pack opened before sign in is attached to the account once the visitor is signed in: the token is posted once (it is
  // dropped on any answer except a dropped connection, which keeps it for the next visit).
  const claiming = useRef(false);
  useEffect(() => {
    if (status !== 'ready' || !api || claiming.current) return;
    const token = pendingDemo();
    if (!token) return;
    claiming.current = true;
    void (async () => {
      const r = await api.demoClaim(token, deviceId());
      if (isError(r)) {
        if (r.error !== 'network' && r.error !== 'failed') clearPendingDemo();
        if (r.error === 'limit') toast('Your demo cards could not be added today. Open a real pack instead.');
        claiming.current = false;
        return;
      }
      clearPendingDemo();
      setState(r.state);
      setNewSet((prev) => { const s = new Set(prev); for (const c of r.added) if (c.isNew) s.add(c.n); return s; });
      toast(`Your demo pack is in your binder: ${r.added.length} cards.`);
      claiming.current = false;
    })();
  }, [status, api, toast]);

  const toggleFav = useCallback(async (n: number): Promise<void> => {
    if (!api || !state) return;
    const cur = state.owned.find((o) => o.n === n);
    if (!cur) return;
    const on = !cur.fav;
    setState((s) => (s ? { ...s, owned: s.owned.map((o) => (o.n === n ? { ...o, fav: on } : o)) } : s));
    const ok = await api.favorite(n, on);
    if (!ok) {
      setState((s) => (s ? { ...s, owned: s.owned.map((o) => (o.n === n ? { ...o, fav: !on } : o)) } : s));
      toast('Could not save the favorite. Try again.');
    }
  }, [api, state, toast]);

  const recycle = useCallback(async (): Promise<RecycleResult | { error: string }> => {
    if (!api) return { error: 'network' };
    const r = await api.recycle();
    if (!isError(r)) setState(r.state);
    return r;
  }, [api]);

  const value = useMemo<CardsCtx>(() => ({
    status, state, catalog, byN, owned, panoByP, panoOwned, api, kc, lobby: (state as LobbyState | null), fixture, protoExample, demo, socialHidden, opening4, upgrade: flags, kcu, lastPack, newSet, clearNew: (n?: number) => setNewSet((prev) => { if (n === undefined) return new Set(); const s = new Set(prev); s.delete(n); return s; }), applyResult, refresh, toggleFav, recycle, toast,
  }), [status, state, catalog, byN, owned, panoByP, panoOwned, api, kc, fixture, protoExample, demo, socialHidden, opening4, flags, kcu, lastPack, newSet, applyResult, refresh, toggleFav, recycle, toast]);

  return (
    <Ctx.Provider value={value}>
      <ClockCtx.Provider value={now}><Design3Provider value={design3} load={design3 || opening4}>{children}</Design3Provider></ClockCtx.Provider>
      <div id="toast" className={toastOn ? 'show' : undefined} role="status" aria-live="polite">{toastMsg}</div>
    </Ctx.Provider>
  );
}
