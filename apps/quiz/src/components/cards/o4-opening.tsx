'use client';

// CARDS-V4 (lot V4-B): THE opening of one pack with NET_CARDS_OPENING4 on, the approved v4 prototype (docs/chantier/cards-v4, anim/). React renders the
// shell once (the room, the bar, the hints, the summary words, which are today's words); the stage (o4-stage.ts, fetched with this screen) throws the cards
// and writes transform and opacity only. Before the pack can be torn the five faces, the back and the light (public/cards-opening4/kfx.js) are loaded and
// decoded, each waited for 8 s at most: a photo that does not come gives the drawn face, a light that does not come gives the 2D sparkles. The result is
// the server's (opening-mount.tsx applied it before this screen): nothing here decides a card.
import Link from 'next/link';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { analytics } from '@/lib/analytics';
import { AD_KEPT_PACK_LINE } from '@/lib/cards/ads';
import { kcPath } from '@/lib/cards/kc-paths';
import { announce, firstLine, openingTitle, ownedBeforeByRarity, sortRows } from '@/lib/cards/opening-plan-d2';
import { BONUS_OFFER, packHint, summaryText, VIBE_V7 } from '@/lib/cards/opening-plan-v7';
import type { RowV7 } from '@/lib/cards/opening-plan-v7';
import { cardTags4, copyCounts, fanTag, fuses, shareOf, worthLine4 } from '@/lib/cards/opening4-plan';
import { PACK_SIZE, RARITIES } from '@/lib/cards/rules';
import { withBasePath } from '@/lib/site/base-path';

import { CardBack, CardFront } from './card-art';
import { Design3Provider, useDesign3 } from './card-design3-ctx';
import { design3Api, loadDesign3 } from './card-design3-slot';
import { useCards } from './cards-provider';
import { loadKfx } from './o4-fx';
import { colorwayOf, groupInks, themeInks } from './pack-inks';
import { PanoReveal, panoLine } from './pano-reveal';
import { useUpgrade } from './use-upgrade';
import { V7Sound } from './v7-sound';

import type { OpeningPropsV7 } from './v7-opening';
import type { PackInks } from './design2-contract';
import type { PackLook } from '@/lib/cards/kc-themes';
import type { Stage, StageCue, StageRow } from './o4-stage';
import type { Rarity } from '@/lib/cards/types';
import type { SlimCard, SlimPano } from '@/lib/cards/ui-types';

/** Each picture of the opening is waited for this long at most before the stage starts without it. */
export const IMAGE_WAIT_MS = 8000;
/** The stylesheet of the opening (public/, like d3.css): drawn below as a <link precedence>, so no module of the Cards pages imports it and a page
 *  with the flag off never asks for it. */
export const OPENING4_CSS = '/cards-opening4/opening4.css';
/** Resolves when the stylesheet of the opening is in the page (8 s at most): the stage measures nothing before it. */
function cssReady(ms: number): Promise<boolean> {
  const l = document.querySelector<HTMLLinkElement>(`link[rel="stylesheet"][href$="${OPENING4_CSS}"]`);
  if (!l) return Promise.resolve(false);
  if (l.sheet) return Promise.resolve(true);
  return within(new Promise((ok, ko) => { l.addEventListener('load', ok, { once: true }); l.addEventListener('error', ko, { once: true }); }), ms);
}

/** Mingi 2026-12-26: the pack keeps the kit's shape and motion and takes the colours of the site's pack. The inks are chosen as today's opening
 *  chooses them for Pack3D (v7-opening.tsx: the group's colours for the pack of the day, the theme's for a themed pack, the default pack without a
 *  look), and the colourway is Pack3D's own (pack-inks.ts colorwayOf): its film body, mid and edge for the kit's gradient, its type for the words. */
export function packInks4(look: PackLook | undefined): PackInks | null {
  return look ? (look.path === 'daily' ? groupInks(look.title, look.c[0], look.c[2]) : themeInks(look.path)) : null;
}
export function packColors4(look: PackLook | undefined): { a: string; b: string; c: string; ink: string } {
  const cw = colorwayOf(packInks4(look));
  return { a: cw.body, b: cw.mid, c: cw.edge, ink: cw.type };
}

/** The real card as a static string, its photo loaded at once (the opening shows it within seconds); `photo: false` gives the drawn face. */
export function faceHTML(card: SlimCard, photo = true): string {
  const c: SlimCard = photo ? card : { ...card, img: null };
  return renderToStaticMarkup(createElement(Design3Provider, { value: true, children: createElement(CardFront, { card: c }) }))
    .replace(/ loading="lazy"/g, ' loading="eager"').replace(/ decoding="async"/g, ' decoding="sync"');
}
export function backHTML4(): string {
  return renderToStaticMarkup(createElement(Design3Provider, { value: true, children: createElement(CardBack) }));
}

/** Resolves when `p` settles or after `ms`, whichever comes first: true when it loaded. */
function within(p: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((ok) => { const t = setTimeout(() => ok(false), ms); p.then(() => { clearTimeout(t); ok(true); }, () => { clearTimeout(t); ok(false); }); });
}
function decodeUrl(u: string, ms: number): Promise<boolean> {
  const im = new Image();
  im.decoding = 'async';
  im.src = u;
  return within(im.decode(), ms);
}
/** Lays the faces out of sight, waits for every photo and every background picture of them (8 s each at most), and says which photos failed. */
async function preload(host: HTMLElement, faces: string[], back: string, ms: number): Promise<boolean[]> {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;left:0;top:0;width:300px;opacity:0.001;pointer-events:none;z-index:-1';
  box.innerHTML = [...faces, back].map((h) => `<div style="position:relative;width:300px;height:465px">${h}</div>`).join('');
  host.appendChild(box);
  try {
    // The stylesheet of the faces first (it carries their frames and backdrops), then every picture it names.
    await Promise.all([...box.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => (l.sheet ? Promise.resolve(true) : within(new Promise((ok, ko) => { l.addEventListener('load', ok, { once: true }); l.addEventListener('error', ko, { once: true }); }), ms))));
    const parts = [...box.children] as HTMLElement[];
    const urls = new Set<string>();
    for (const el of box.querySelectorAll<HTMLElement>('*')) {
      const bg = getComputedStyle(el).backgroundImage;
      for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) if (!m[1]!.startsWith('data:')) urls.add(m[1]!);
    }
    const photos = parts.slice(0, faces.length).map(async (p) => {
      const imgs = [...p.querySelectorAll('img')];
      const ok = await Promise.all(imgs.map((im) => within(im.decode(), ms)));
      return ok.every(Boolean);
    });
    const [res] = await Promise.all([Promise.all(photos), Promise.all([...urls].map((u) => decodeUrl(u, ms)))]);
    return res;
  } finally {
    box.remove();
  }
}

type Row4 = StageRow & { card: SlimCard; panorama?: SlimPano; v7: RowV7 };

export function PackOpeningV4({ cards, source, look, golden: goldenProp, finished = [], kept = false, onClose, demo, bonusLeft = 0 }: OpeningPropsV7): React.ReactElement {
  const ctx = useCards();
  const flags = useUpgrade();
  const design3 = useDesign3(), d3 = design3Api();
  const page = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const [panoQ, setPanoQ] = useState<{ pano: SlimPano; done: () => void } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const golden = goldenProp ?? look?.golden ?? false;

  // The cards in show order (ascending rarity, the best last), as today.
  const base = useMemo(() => sortRows(cards.flatMap((c) => {
    const card = ctx.byN.get(c.n);
    if (!card) return [];
    const pano = c.pano !== undefined ? ctx.panoByP.get(c.pano) : undefined;
    const v7: RowV7 = { r: card.rarity, isNew: c.isNew, copy: c.copy ?? 0, converted: c.converted === true && flags.autoShards, shards: c.shards ?? 0, kept: c.kept === true, wished: c.wished === true, fullArtGuarantee: c.fullArtGuarantee === true, pity: c.pity === true, pair: c.completesPair === true, name: card.name };
    return [{ ...v7, card, v7, ...(pano ? { panorama: pano } : {}) }];
  })), [cards, ctx.byN, ctx.panoByP, flags.autoShards]);
  // Read once: the wallet after this pack (the mount applied the result before this screen).
  const [owned] = useState(() => new Map([...ctx.owned].map(([n, e]) => [n, e.copies])));
  const rows: Row4[] = useMemo(() => {
    const counts = copyCounts(base.map((x) => ({ n: x.card.n, isNew: x.isNew, copy: x.copy, converted: x.converted })), (n) => owned.get(n), { demo: !!demo });
    const fresh = new Set(base.filter((x) => x.isNew).map((x) => x.card.n));
    const before = ownedBeforeByRarity(ctx.catalog.cards, (n) => owned.has(n), fresh);
    return base.map((x, i) => {
      const count = counts[i] ?? null;
      const o = { demo: !!demo };
      const row: Row4 = {
        card: x.card, v7: x.v7, r: x.r, count, face: '', fuse: fuses(x, o), tags: cardTags4(x, count, o), worth: worthLine4(x, o), landTag: o.demo ? '' : x.isNew ? 'New' : '+1 copy', fanTag: fanTag(x, count, o),
        say: announce(x.r, x.card.name, x.card.group ?? null, { isNew: x.isNew, ...(count ? { copy: count.after } : {}), first: firstLine(base, i, before), demo: !!demo }),
        ...(x.panorama ? { pano: true, panorama: x.panorama } : {}),
      };
      return row;
    });
  }, [base, owned, demo, ctx.catalog.cards]);

  const sumText = useMemo(() => summaryText(rows.map((x) => ({ ...x.v7, copy: x.count?.after ?? (x.v7.isNew ? 1 : 0) })), { multi: false, demo: !!demo }), [rows, demo]);
  const stockLeft = ctx.state?.stock ?? 0;
  const bonus0 = flags.rhythm && bonusLeft > 0 && !demo;
  // Mingi 2026-12-26: today's Share button, its rule, words and behaviour (v7-opening.tsx onShare): the system share sheet where there is one, else the link.
  const shared = useMemo(() => shareOf(rows.map((x) => ({ r: x.r, n: x.card.n })), { invites: flags.invites, demo: !!demo }), [rows, flags.invites, demo]);
  const share = shared ? withBasePath(shared.path) : null;
  const onShare = (e: React.MouseEvent<HTMLAnchorElement>): void => {
    if (!share || typeof navigator === 'undefined' || !navigator.share) return;
    e.preventDefault();
    const url = new URL(share, window.location.origin).toString();
    void navigator.share({ url }).catch(() => { window.location.assign(share); });
  };
  const newPanos = useMemo(() => rows.flatMap((x) => (x.panorama ? [x.panorama] : [])).filter((p, k, a) => a.findIndex((y) => y.p === p.p) === k), [rows]);
  const live = useRef({ onClose, rows, demo });
  live.current = { onClose, rows, demo };

  useEffect(() => {
    const host = root.current, pg = page.current;
    if (!host || !pg || !rows.length) return;
    const html = document.documentElement;
    const scope = pg.closest('.bvc');
    html.style.overflow = 'hidden'; html.classList.add('ovopen'); scope?.classList.add('ovopen');
    let gone = false, st: Stage | null = null, reported = false;
    const snd = new V7Sound(() => 1);
    const unlock = (): void => snd.unlock();
    host.addEventListener('pointerdown', unlock, { capture: true });
    host.addEventListener('keydown', unlock, { capture: true });
    const ready = host.querySelector<HTMLElement>('.hint-pack');
    const slow = setTimeout(() => { if (ready && !st) { ready.textContent = 'Getting your pack ready'; ready.style.cssText = 'top:46%;opacity:1'; } }, 400);
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMq = (): void => st?.setReduced(!!mq?.matches);
    mq?.addEventListener?.('change', onMq);

    const cue = (name: StageCue, r?: Rarity): void => {
      const k = r ? RARITIES.indexOf(r) : 0;
      switch (name) {
        case 'rip': snd.rip(); break;
        case 'tear': snd.pop(); snd.buzz(VIBE_V7.tear); break;
        case 'charge': if (k >= 2) snd.hum(400 + k * 160, k); if (k >= 4) snd.buzz(k === 5 ? VIBE_V7.Lcharge : VIBE_V7.URcharge); break;
        case 'land': snd.flip(); snd.sparkle(k); if (k === 4) snd.fanfare(4); if (k === 5) { snd.boom(); snd.fanfare(5); } if (r) snd.buzz(VIBE_V7[r]); break;
        case 'fuse': snd.glass(); break;
        case 'count': snd.tick(); snd.buzz(VIBE_V7.stamp); break;
        case 'fly': snd.whoosh(0.5); break;
        case 'all': snd.whoosh(0.8); break;
        case 'best': snd.sparkle(Math.min(k, 3)); snd.buzz(VIBE_V7.land); break;
        default: break;
      }
    };
    void (async () => {
      const [kfx, mod] = await Promise.all([loadKfx(IMAGE_WAIT_MS), import('./o4-stage'), cssReady(IMAGE_WAIT_MS), loadDesign3()]);
      if (gone) return;
      const r0 = live.current.rows;
      const faces = r0.map((x) => faceHTML(x.card));
      const back = backHTML4();
      const ok = await preload(host, faces, back, IMAGE_WAIT_MS);
      if (gone) return;
      clearTimeout(slow);
      if (ready) ready.style.cssText = '';
      st = mod.createStage({
        root: host,
        rows: r0.map((x, i) => ({ ...x, face: ok[i] ? faces[i]! : faceHTML(x.card, false) })),
        back, title: look?.title ?? 'ALL IDOLS', golden, colors: golden ? null : packColors4(look), reduced: !!mq?.matches, kfx,
        packHint: golden ? packHint(false, true) : '<b>Tap the pack</b> to open it',
        hooks: {
          cue,
          onSummary: () => {
            if (reported || live.current.demo) return;
            reported = true;
            analytics.gameComplete({ site: 'hub', game: 'cards', mode: 'classic', kind: 'cards_standard', score: PACK_SIZE, max: PACK_SIZE });
          },
          onLeave: (then) => live.current.onClose(then === 'stock' ? 'stock' : 'none'),
          pano: (i, done) => {
            const p = live.current.rows[i]?.panorama;
            if (!p) return false;
            setPanoQ({ pano: p, done });
            return true;
          },
        },
      });
      stage.current = st;
    })();
    return () => {
      gone = true; clearTimeout(slow);
      mq?.removeEventListener?.('change', onMq);
      host.removeEventListener('pointerdown', unlock, { capture: true });
      host.removeEventListener('keydown', unlock, { capture: true });
      st?.destroy(); stage.current = null; snd.destroy();
      html.style.overflow = ''; html.classList.remove('ovopen'); scope?.classList.remove('ovopen');
    };
    // The stage is built once per opening: the props it reads at start are the cards of this opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The dialog keeps the focus: Tab and Shift+Tab go round its own controls; Escape shows every card (as today).
  const onKey = (e: React.KeyboardEvent<HTMLElement>): void => {
    if (e.key === 'Escape') { stage.current?.revealAll(); return; }
    if (e.key !== 'Tab' || !root.current) return;
    const list = [...root.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]')].filter((x) => !x.closest('[inert]') && x.offsetParent !== null && getComputedStyle(x).visibility !== 'hidden' && !(x as HTMLButtonElement).disabled);
    if (!list.length) return;
    const at = list.indexOf(document.activeElement as HTMLElement);
    const to = e.shiftKey ? (at <= 0 ? list.length - 1 : at - 1) : (at < 0 || at === list.length - 1 ? 0 : at + 1);
    e.preventDefault();
    list[to]!.focus();
  };
  const leave = (then: 'none' | 'stock'): void => { if (leaving) return; setLeaving(true); stage.current?.leave(then); };
  const path = typeof window === 'undefined' ? 'kpopcards/open' : window.location.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  const step = demo ? 'Demo pack' : source === 'daily' || source === 'bonus' ? openingTitle({ source }).toLowerCase().replace(/^./, (c) => c.toUpperCase()) : `${stockLeft} pack${stockLeft === 1 ? '' : 's'} left`;

  return (
    <div ref={page} className="kco4-page" data-testid="cards-opening-v4">
      <link rel="stylesheet" href={withBasePath(OPENING4_CSS)} precedence="kpopcards-o4" />
      {design3 || !d3 ? null : <d3.Design3Defs />}
      <section ref={root} className="kco4 dark" role="dialog" aria-modal="true" aria-label="Pack opening" onKeyDown={onKey}>
        <div className="room" aria-hidden="true" />
        <div className="tone" aria-hidden="true" />
        <div className="scrim" aria-hidden="true"><i className="dim" /></div>
        <header className="ov-top">
          <span className="ov-step"><span className="ov-path">{path}</span><span>{step}</span></span>
          <button type="button" className="btn-quiet skip">Reveal all</button>
        </header>
        <p className="hint hint-pack" />
        <div className="tray" aria-hidden="true" />
        <div className="scene">
          <button type="button" className="hit" aria-label="Reveal the next card" />
        </div>
        <canvas className="fx" aria-hidden="true" />
        <div className="labels" aria-hidden="true" />
        <p className="hint hint-next" />
        <div className="sum" inert>
          <h2>{sumText.title}</h2>
          <div className={share ? 'totals lift' : 'totals'}>
            {sumText.totals.map((t) => <span key={t.kind} className="tot">{t.parts.map((p, k) => (p.b ? <b key={k}>{p.t}</b> : <span key={k}>{p.t}</span>))}</span>)}
            {newPanos.length && !demo ? <span className="tot"><b>{newPanos.length}</b>panorama{newPanos.length > 1 ? 's' : ''}</span> : null}
            {finished.map((s) => <span key={s.id} className="tot">You finished {s.name}. +{s.packs ?? 1} pack{(s.packs ?? 1) > 1 ? 's' : ''} in Missions</span>)}
            {kept && !demo ? <span className="tot" data-testid="cards-kept-line">{AD_KEPT_PACK_LINE}</span> : null}
            {newPanos.length && !demo ? newPanos.map((p) => <span key={p.p} className="tot">{panoLine(p)}</span>) : null}
            {bonus0 ? <Link className="tot" href={kcPath.open('bonus')}>{BONUS_OFFER}</Link> : null}
          </div>
          <div className="ov-actions">
            {demo ? (
              <>
                <button type="button" className="btn-primary" onClick={demo.onSignIn}>Sign in to keep these cards</button>
                <button type="button" className="btn-outline" onClick={() => leave('none')} disabled={leaving}>Close</button>
              </>
            ) : (
              <>
                {stockLeft > 0 ? <button type="button" className="btn-primary" onClick={() => leave('stock')} disabled={leaving}>{`Open another (${stockLeft} left)`}</button> : null}
                <button type="button" className={stockLeft > 0 ? 'btn-outline' : 'btn-primary'} onClick={() => leave('none')} disabled={leaving}>Done</button>
              </>
            )}
          </div>
          {/* after the actions: the summary's focus stays on its first action */}
          {share ? <div className="ov-share"><a className="btn-outline" href={share} onClick={onShare}>{shared!.label}</a></div> : null}
        </div>
        <p className="sr live" aria-live="polite" />
      </section>
      {panoQ ? (
        <PanoReveal key={panoQ.pano.p} pano={panoQ.pano} parts={panoQ.pano.cards.map((n) => ctx.byN.get(n)).filter((c): c is SlimCard => !!c)} from="pack" onDone={() => { const q = panoQ; setPanoQ(null); q.done(); }} />
      ) : null}
    </div>
  );
}
