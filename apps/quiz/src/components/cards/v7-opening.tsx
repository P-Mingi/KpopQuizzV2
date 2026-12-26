'use client';

// KpopCards CARDS-DESIGN-2: THE opening of a pack (the one of CARDS-UPGRADE-1 lane B, redesigned: ascending rarity, truthful tells, one moment per edition). React owns
// the shell (the room layers, the bar, the buttons, the words of the summary, the panorama reveal); the stage is the imperative engine (v7-engine.tsx).
// The flag NET_CARDS_V7_OPENING no longer picks the opening: this one always runs. It keeps its other meaning (the automatic shards need it).
import Link from 'next/link';
import { createElement, useCallback, useEffect, useMemo, useRef, useState, startTransition } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { analytics } from '@/lib/analytics';
import { AD_KEPT_PACK_LINE } from '@/lib/cards/ads';
import { kcPath } from '@/lib/cards/kc-paths';
import { meetIdol } from '@/lib/cards/kc-idol';
import { useKcPrefs } from '@/lib/cards/kc-prefs';
import { BONUS_OFFER, LABEL, ri } from '@/lib/cards/opening-plan-v7';
import { Gem } from './card-art';
import { EditionLadder } from './edition-ladder';
import { groupInks, themeInks } from './pack-inks';
import { firstLine, headline, ladderAt, ladderLine, openingTitle, ownedBeforeByRarity, progressChips, sortRows } from '@/lib/cards/opening-plan-d2';
import { PACK_SIZE } from '@/lib/cards/rules';
import { shareImagePath } from '@/lib/cards/rhythm-view';
import { paletteFor } from '@/lib/cards/ui-palette';
import { withBasePath } from '@/lib/site/base-path';
import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';

import { useDesign3 } from './card-design3-ctx';
import { design3Api } from './card-design3-slot';
import { useCards } from './cards-provider';
import { PanoReveal, panoLine } from './pano-reveal';
import { useUpgrade } from './use-upgrade';
import { setCardHtmlDesign3 } from './v7-cards';
import { Engine } from './v7-engine';

import '@/styles/cards/cards-opening-v7.css';

import type { OpeningCard, OpeningProps } from './opening-types';
import type { EngineRow, LineInfo, SumInfo, Then } from './v7-engine';
import type { SlimCard, SlimPano } from '@/lib/cards/ui-types';

/** What an opening card carries once the lot's server fields are on (opening-input.ts fills them; every one is optional). */
export interface OpeningCardV7 extends OpeningCard { copy?: number; converted?: boolean; shards?: number; kept?: boolean; wished?: boolean; fullArtGuarantee?: boolean }
/** `packs` is 1 to 5 here: Open all (NET_CARDS_RHYTHM) opens 2 to 4 as well; every one of them is dealt as a grid after its mini packs are torn. */
export type OpeningPropsV7 = Omit<OpeningProps, 'cards' | 'packs'> & { cards: OpeningCardV7[]; packs?: 1 | 2 | 3 | 4 | 5; bonusLeft?: number };

/** The sound chip shows once per device (WEEK1 gap 2): the first opening that makes a sound, then never again. */
export const SOUND_CHIP_KEY = 'kpc:v7:sound-chip';
function chipSeen(): boolean {
  try { return localStorage.getItem(SOUND_CHIP_KEY) === '1'; } catch { return true; }
}
function markChipSeen(): void {
  try { localStorage.setItem(SOUND_CHIP_KEY, '1'); } catch { /* private mode: it shows again, which is harmless */ }
}

const BOKEH: [string, string][] = [
  ['rgba(255,92,158,.55)', 'left:-6%;top:6%;width:46vmax;height:46vmax;--t:44s;--dx:40px;--dy:30px'],
  ['rgba(124,92,255,.5)', 'right:-10%;top:-4%;width:52vmax;height:52vmax;--t:52s;--dx:-30px;--dy:40px'],
  ['rgba(76,201,255,.35)', 'left:30%;top:52%;width:40vmax;height:40vmax;--t:47s;--dx:-40px;--dy:-20px'],
  ['rgba(255,194,75,.18)', 'right:12%;top:40%;width:22vmax;height:22vmax;--t:39s;--dx:24px;--dy:-30px'],
  ['rgba(255,118,182,.25)', 'left:8%;bottom:-8%;width:30vmax;height:30vmax;--t:58s;--dx:30px;--dy:-26px'],
];
const styleOf = (s: string): React.CSSProperties => Object.fromEntries(s.split(';').filter(Boolean).map((kv) => { const [k, v] = kv.split(':'); return [k!.startsWith('--') ? k : k!.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase()), v]; })) as React.CSSProperties;

export function PackOpeningV7({ cards, source, look, packs = 1, golden: goldenProp, goldenPacks: _gp = 0, finished = [], kept = false, fullArtOdds = null, onClose, demo, cardHref, bonusLeft = 0 }: OpeningPropsV7): React.ReactElement {
  const ctx = useCards();
  const flags = useUpgrade();
  // CARDS-V4: with NET_CARDS_OPENING4 on, Open 5 keeps this flow but deals the new faces and the new back (the gradients of their names come with them).
  const design3 = useDesign3(), opening4 = ctx.opening4 === true, d3 = design3Api();
  // CARDS-V4, Mingi 2026-12-26: Open 5 as the single pack, the cream room before the tear and the dark room from the tear to the summary.
  const day = opening4 && packs > 1;
  setCardHtmlDesign3(design3 || opening4);
  const [prefs, setPrefs] = useKcPrefs();
  const root = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [sum, setSum] = useState<SumInfo | null>(null);
  const [panoQ, setPanoQ] = useState<{ pano: SlimPano; done: () => void } | null>(null);
  const [chipGone, setChipGone] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const multi = packs >= 2;
  const golden = (goldenProp ?? look?.golden ?? false) && !multi;
  const hrefOf = cardHref ?? ((c: SlimCard) => `/kpopcards/c/${c.num}`);

  // The cards are shown by ascending rarity (the best is last); the draw order is kept inside a rarity. The panorama queue and the engine read this same order.
  const rows: EngineRow[] = useMemo(() => sortRows(cards.flatMap((c) => {
    const card = ctx.byN.get(c.n);
    if (!card) return [];
    const p = paletteFor(card.entity);
    const pano = c.pano !== undefined ? ctx.panoByP.get(c.pano) : undefined;
    return [{
      card, pal: [p.a, p.b, p.c] as const, group: card.group ?? '', r: card.rarity, isNew: c.isNew, copy: c.copy ?? 0, converted: c.converted === true && flags.autoShards, shards: c.shards ?? 0, kept: c.kept === true,
      wished: c.wished === true, fullArtGuarantee: c.fullArtGuarantee === true, pity: c.pity === true, pair: c.completesPair === true, name: card.name, ...(pano ? { pano } : {}),
    } as EngineRow & { pano?: SlimPano }];
  })), [cards, ctx.byN, ctx.panoByP, flags.autoShards]);
  const meet = useMemo(() => meetIdol(rows.map((r) => ({ isNew: r.isNew, card: r.card })), ctx.catalog.cards, ctx.owned, !!demo), [rows, ctx.catalog.cards, ctx.owned, demo]);
  const newPanos = useMemo(() => (rows as (EngineRow & { pano?: SlimPano })[]).flatMap((r) => (r.pano ? [r.pano] : [])).filter((p, k, a) => a.findIndex((x) => x.p === p.p) === k), [rows]);
  // What the player owned before this pack, by edition: the "Your first Gold" line and the idol ladder count from it, plus the cards already shown (never the ones to come).
  const fresh = useMemo(() => new Set(rows.filter((r) => r.isNew).map((r) => r.card.n)), [rows]);
  const before = useMemo(() => ownedBeforeByRarity(ctx.catalog.cards, (n) => ctx.owned.has(n), fresh), [ctx.catalog.cards, ctx.owned, fresh]);
  const lineInfo = useCallback((i: number): LineInfo => {
    const r = rows[i];
    if (!r) return { first: null, owned: [], exists: [] };
    const shown = new Set(rows.slice(0, i + 1).map((x) => x.card.n));
    const lad = ladderAt(ctx.catalog.cards.filter((c) => c.entity === r.card.entity), (n) => ctx.owned.has(n), fresh, shown);
    return { first: firstLine(rows, i, before), owned: lad.owned, exists: lad.exists };
  }, [rows, ctx.catalog.cards, ctx.owned, fresh, before]);
  const live = useRef({ onClose, demo, newPanos, rows, lineInfo });
  live.current = { onClose, demo, newPanos, rows, lineInfo };
  const stockLeft = ctx.state?.stock ?? 0;
  const share0 = flags.invites && !demo && rows.some((r) => ri(r.r) >= 4);
  const bonus0 = flags.rhythm && bonusLeft > 0 && !demo;
  const reserve = (share0 || bonus0 ? 48 : 0) + 24 * ((meet ? 1 : 0) + (kept && !demo ? 1 : 0) + (newPanos.length && !demo ? 1 : 0));

  // U1 W1, the same counts as the binder: the ladder of the best idol (from Holo up) and where the best card takes its section.
  const top = rows[rows.length - 1];
  const topLadder = useMemo(() => { const l = lineInfo(rows.length - 1); return !demo && top && ri(top.r) >= 2 && l.exists.length ? l : null; }, [demo, top, rows.length, lineInfo]);
  const progress = useMemo(() => (demo || multi || !top ? [] : progressChips({ n: top.card.n, rarity: top.r }, ctx.catalog.sections, (n) => ctx.byN.get(n)?.rarity, (n) => ctx.owned.has(n), fresh)), [demo, multi, top, ctx.catalog.sections, ctx.byN, ctx.owned, fresh]);
  const more = { ladder: !!topLadder, progress: progress.length > 0, rows: finished.length + (newPanos.length && !demo ? 1 : 0) };

  useEffect(() => {
    const host = root.current;
    if (!host || !rows.length) return;
    const html = document.documentElement;
    const scope = host.closest('.bvc');
    html.style.overflow = 'hidden'; html.classList.add('ovopen'); scope?.classList.add('ovopen');
    setChipGone(chipSeen());
    const e = new Engine({
      root: host, rows, multi, packCount: packs, reserve, more, demo: !!demo, title: look?.title ?? 'ALL IDOLS', inks: look ? (look.path === 'daily' ? groupInks(look.title, look.c[0], look.c[2]) : themeInks(look.path)) : null, lot: 'A', golden, odds: fullArtOdds, stock5: stockLeft >= 5,
      lineInfo: (i) => live.current.lineInfo(i),
      ladderHTML: (owned, exists, fresh) => renderToStaticMarkup(createElement(EditionLadder, { owned, exists, fresh, size: 'md', label: false, className: 'v7-ladder' })),
      onSummary: (s) => {
        startTransition(() => setSum(s)); // the words of the summary render in slices, never in the frame of a card
        if (!live.current.demo) analytics.gameComplete({ site: 'hub', game: 'cards', mode: 'classic', kind: 'cards_standard', score: PACK_SIZE * packs, max: PACK_SIZE * packs });
      },
      onLeave: (then: Then) => live.current.onClose(then),
      ...(day ? { onTear: () => { const h = root.current; if (!h?.classList.contains('v7-day')) return; h.classList.remove('v7-day'); h.querySelector('.v7-day-veil')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' }); } } : {}),
      onCard: (r) => { window.location.assign(withBasePath(hrefOf(r.card))); },
      pano: (i, done) => {
        const p = (live.current.rows[i] as (EngineRow & { pano?: SlimPano }) | undefined)?.pano;
        if (!p) return false;
        setPanoQ({ pano: p, done });
        return true;
      },
    });
    engine.current = e;
    return () => { e.destroy(); engine.current = null; html.style.overflow = ''; html.classList.remove('ovopen'); scope?.classList.remove('ovopen'); };
    // The engine is built once per opening: the props it reads at start are the cards of this opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (sum) engine.current?.sumTextIn(); }, [sum]);

  const leave = (then: Then): void => { if (leaving) return; setLeaving(true); engine.current?.leave(then); };
  const showChip = prefs.sound && !chipGone && !sum;
  const dismissChip = (off: boolean): void => { markChipSeen(); setChipGone(true); if (off) setPrefs({ sound: false }); };
  const best = sum?.best;
  // U1 W1: from Holo up the headline names the best card (an edition chip, then "Yeji, ITZY", then "Your first Gold · 1 in 83 cards"); below Holo it gives counts.
  const head = useMemo(() => headline(rows.map((r) => ({ r: r.r, isNew: r.isNew, name: r.card.name, group: r.group || null })), { demo: !!demo, first: lineInfo(rows.length - 1).first, odds: fullArtOdds }), [rows, demo, lineInfo, fullArtOdds]);
  const share = flags.invites && !demo && best && ri(best.r) >= 4 ? withBasePath(shareImagePath(best.card.n, 'story')) : null;
  const onShare = (e: React.MouseEvent<HTMLAnchorElement>): void => {
    if (!share || typeof navigator === 'undefined' || !navigator.share) return;
    e.preventDefault();
    const url = new URL(share, window.location.origin).toString();
    void navigator.share({ url }).catch(() => { window.location.assign(share); });
  };

  return (
    <div ref={root} className={day ? 'kcu-v7 v7-day' : 'kcu-v7'} data-testid="cards-opening-v7">
      {day ? <link rel="stylesheet" href={withBasePath('/cards-opening4/open5.css')} precedence="kpopcards-o4" /> : null}
      {opening4 && !design3 && d3 ? <d3.Design3Defs /> : null}
      <div className="v7-room" aria-hidden="true">
        <div className="v7-r-far">{BOKEH.map(([c, s]) => <i key={s} style={{ '--c': c, ...styleOf(s) } as React.CSSProperties} />)}</div>
        <div className="v7-r-spot" />
        <div className="v7-r-floor" />
      </div>
      {day ? <div className="v7-day-veil" aria-hidden="true" /> : null}
      <div className="v7-r-tint" aria-hidden="true" />
      <div className="v7-takeover" aria-hidden="true"><div className="v7-world"><i className="v7-w-beam" /><i className="v7-w-beam v7-w-b2" /></div><i className="v7-prism" /><i className="v7-prism2" /></div>
      <div className="v7-rays" aria-hidden="true"><i /></div>
      <div className="v7-r-dim" aria-hidden="true" />
      <i className="v7-flash" aria-hidden="true" />
      <div className="v7-cam"><i className="v7-slit" aria-hidden="true" /><div className="v7-scene" role="main" aria-label="Pack opening" /></div>
      <p className="v7-live v7-sr" role="status" aria-live="polite" />
      <div className="v7-to-name" aria-live="polite" />
      <div className="v7-label" aria-live="polite" />
      <p className="v7-hint" aria-live="polite" />
      <div className="v7-tray" role="group" aria-label="Cards pulled" />
      <canvas className="v7-fx" aria-hidden="true" />
      <div className="v7-shards" aria-hidden="true" />

      <header className="v7-hud">
        <div className="v7-hud-l"><span className="v7-path">{openingTitle({ demo: !!demo, source, title: look?.title })}</span></div>
        <div className="v7-hud-r">
          <span className="v7-pill" hidden={!!demo} title="What the duplicates of this pack are worth in shards">
            <svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z" /></svg>
            <b className="v7-shard-n">0</b><small>shards</small>
          </span>
          <button className="v7-icon-btn" type="button" data-v7-binder="" aria-label="Binder" disabled={!sum || leaving} onClick={() => leave('none')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" /><path d="M5 7h2M5 12h2M5 17h2M10 8h6M10 12h6" /></svg>
          </button>
          <button className="v7-icon-btn" type="button" aria-pressed={prefs.sound} aria-label={prefs.sound ? 'Sound on. Turn it off' : 'Sound off. Turn it on'} onClick={() => setPrefs({ sound: !prefs.sound })}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />{prefs.sound ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}</svg>
          </button>
        </div>
      </header>

      <div className="v7-ctrls">
        <button className="v7-ff" type="button" aria-label={UPGRADE_COPY.holdToSpeedUp}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l9 6-9 6zM12 6l9 6-9 6z" /></svg><span>{UPGRADE_COPY.holdToSpeedUp}</span></button>
        <button className="v7-ghost" type="button">{UPGRADE_COPY.revealAll}</button>
      </div>
      <div className="v7-toast" role="status" />
      {showChip ? (
        <div className="v7-chip-sound" role="status">
          <span>Sound on</span>
          <button type="button" onClick={() => dismissChip(true)}>Turn off</button>
          <button type="button" aria-label="Keep the sound on" onClick={() => dismissChip(false)}>OK</button>
        </div>
      ) : null}

      {sum ? (
        <div className="v7-sum v7-sum-text" style={{ '--sumTitleY': `${sum.vars.titleY}px`, '--sumTotY': `${sum.vars.totY}px`, '--sumActY': `${sum.vars.actY}px` } as React.CSSProperties}>
          <h2 className="v7-sum-title">
            <span className="v7-sum-line">
              {head.chip ? <span className={`v7-tag v7-t-${head.chip} v7-ed`}><Gem r={head.chip} />{LABEL[head.chip]}</span> : null}
              <span className="v7-sum-name">{head.title}</span>
            </span>
            <small className="v7-sum-sub">{head.sub}</small>
            {topLadder && top && sum.vars.ladder ? <span className="v7-sum-lad"><EditionLadder owned={topLadder.owned} exists={topLadder.exists} size="sm" label={false} /><span>{ladderLine(top.card.name, topLadder.owned.length, topLadder.exists.length)}</span></span> : null}
          </h2>
          <div className="v7-sum-tot">
            {/* The best card is named by the headline: its own chip would say it twice. */}
            {sum.text.totals.filter((t) => t.kind !== 'best').map((t) => (
              <span key={t.kind} className="v7-tot">{t.parts.map((p, k) => (p.b ? <b key={k} className={p.cls}>{p.t}</b> : <span key={k}>{p.t}</span>))}</span>
            ))}
            {newPanos.length && !demo ? <span className="v7-tot"><b>{newPanos.length}</b>panorama{newPanos.length > 1 ? 's' : ''}</span> : null}
            {finished.map((s) => <span key={s.id} className="v7-tot">You finished {s.name}. +{s.packs ?? 1} pack{(s.packs ?? 1) > 1 ? 's' : ''} in Missions</span>)}
            {progress.length && sum.vars.progress ? <div className="v7-sum-prog">{progress.map((p) => <Link key={p.text} href={kcPath.group(p.section)}>{p.text}</Link>)}</div> : null}
          </div>
          <div className="v7-sum-act">
            {demo ? (
              <>
                <button type="button" className="v7-btn-primary" onClick={demo.onSignIn}>Sign in to keep these cards</button>
                <button type="button" className="v7-btn-outline" onClick={() => leave('none')} disabled={leaving}>Close</button>
              </>
            ) : (
              <>
                {stockLeft > 0 ? <button type="button" className="v7-btn-primary" onClick={() => leave(multi && stockLeft >= 5 ? 'stock5' : 'stock')} disabled={leaving}>{stockLeft >= 5 && multi ? 'Open 5 more' : `Open another (${stockLeft} left)`}</button> : null}
                <button type="button" className={stockLeft > 0 ? 'v7-btn-outline' : 'v7-btn-primary'} onClick={() => leave('none')} disabled={leaving}>Done</button>
              </>
            )}
          </div>
          <div className="v7-sum-extra" style={{ '--sumRow2': share || bonus0 ? '48px' : '0px' } as React.CSSProperties}>
            {bonus0 || share ? (
              <div className="v7-row2">
                {bonus0 ? <Link className="v7-offer" href={kcPath.open('bonus')}>{BONUS_OFFER}</Link> : null}
                {share ? <a className="v7-btn-outline v7-small" href={share} onClick={onShare}>Share {LABEL[best!.r]}</a> : null}
              </div>
            ) : null}
            {kept && !demo ? <p className="v7-note" data-testid="cards-kept-line">{AD_KEPT_PACK_LINE}</p> : null}
            {meet ? <p className="v7-meet"><Link href={meet.href}>New to you: meet {meet.name}</Link></p> : null}
            {newPanos.length && !demo ? <p className="v7-note">{newPanos.map((p) => <span key={p.p}>{panoLine(p)} </span>)}</p> : null}
          </div>
        </div>
      ) : null}
      {panoQ ? (
        <PanoReveal key={panoQ.pano.p} pano={panoQ.pano} parts={panoQ.pano.cards.map((n) => ctx.byN.get(n)).filter((c): c is SlimCard => !!c)} from="pack" onDone={() => { const q = panoQ; setPanoQ(null); q.done(); }} />
      ) : null}
    </div>
  );
}
