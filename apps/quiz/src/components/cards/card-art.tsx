// Bunnyverse Cards, lane U: the card, its back and the small marks, ported from the approved prototype v4 (cardHTML, backHTML, the gem sprite).
// Server-safe: no hook, no state. The finishes (silver keyline, spotlight beams, holo film, era, gold foil, full art) are CSS, in
// styles/cards/cards-art.css, keyed by the classes ed-* and k-*. A card with a photo (an idol or a group) shows it as a cover crop at its
// focal point; a card without one (an event, a subject whose photo is not readable) keeps the drawn figure.
import { CardBakeMount } from './card-bake-mount';
import '@/styles/cards/cards-face-tex.css';
import '@/styles/cards/cards-face.css';

import { withBasePath } from '@/lib/site/base-path';
import { MASCOT_PATH } from '@/lib/cards/ui-logo';
import { use } from 'react';

import { useDesign3 } from './card-design3-ctx';
import { design3Api, loadDesign3 } from './card-design3-slot';
import { faceOf } from './card-face-ext';
import { EditionFace, eraYear, faceVars, longClass, plateMeta } from './card-face';
import { eventShort, monogram, paletteFor } from '@/lib/cards/ui-palette';

import type { Rarity } from '@/lib/cards/types';
import type { FaceArt } from './card-face';
import type { SlimCard, SlimPano } from '@/lib/cards/ui-types';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** One rarity gem (a symbol of the sprite in CardsSprite). */
export function Gem({ r, className = 'gem' }: { r: Rarity; className?: string }): React.ReactElement {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true"><use href={`#bvc-g-${r}`} /></svg>;
}

/** One icon of the sprite (the prototype's `ico(id)`): `name` is the prototype id without its prefix ("pack", "check"...). */
export function Ico({ name, className = 'ico' }: { name: string; className?: string }): React.ReactElement {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true"><use href={`#bvc-i-${name}`} /></svg>;
}

/** The symbols the pages use, drawn once per page. */
export function CardsSprite(): React.ReactElement {
  return (
    <>
    <CardBakeMount />
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {/* The ladder gems: the Stage steel, the Gold ingot and the Full Art prism, on the dark plate and on the light sheet. */}
        <linearGradient id="bvc-gg-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#B8FFE2" /><stop offset=".55" stopColor="#4BE3A3" /><stop offset="1" stopColor="#1E9E6C" /></linearGradient>
        <linearGradient id="bvc-gg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF3C4" /><stop offset=".5" stopColor="#F2C24E" /><stop offset="1" stopColor="#B07A12" /></linearGradient>
        <linearGradient id="bvc-gg-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF8CB8" /><stop offset=".3" stopColor="#FFD37A" /><stop offset=".55" stopColor="#9CF7B6" /><stop offset=".78" stopColor="#8FD8FF" /><stop offset="1" stopColor="#C9A6FF" /></linearGradient>
        <linearGradient id="bvc-gg-gold-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E8B21C" /><stop offset="1" stopColor="#9A6500" /></linearGradient>
        <linearGradient id="bvc-gg-prism-d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E8457A" /><stop offset=".35" stopColor="#D98A00" /><stop offset=".6" stopColor="#12A877" /><stop offset=".8" stopColor="#2F80ED" /><stop offset="1" stopColor="#9B59D9" /></linearGradient>
        <symbol id="bvc-g-C" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6.5" /></symbol>
        <symbol id="bvc-g-U" viewBox="0 0 24 24"><path d="M12 3.5l7.5 8.5-7.5 8.5L4.5 12z" /></symbol>
        <symbol id="bvc-g-R" viewBox="0 0 24 24"><path d="M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z" /></symbol>
        <symbol id="bvc-g-SR" viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" /></symbol>
        {/* Gold: the faceted ingot (D2: the crown is retired everywhere; "Golden pack" keeps its name). */}
        <symbol id="bvc-g-UR" viewBox="0 0 24 24"><path d="M7.3 6.2h9.4l2.9 4.9H4.4z" /><path d="M3.9 12.4h16.2l1.9 6.2H2z" /></symbol>
        <symbol id="bvc-g-L" viewBox="0 0 24 24"><path d="M10 2l1.9 6.1L18 10l-6.1 1.9L10 18l-1.9-6.1L2 10l6.1-1.9zM18.5 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" /></symbol>
        {/* the icons of the v6 prototype, ids prefixed bvc-i- */}
        <symbol id="bvc-i-pack" viewBox="0 0 24 24"><path d="M7 3h10l1 3v13l-1 2H7l-1-2V6z" /><path d="M6 7h12M6 17h12" /></symbol>
        <symbol id="bvc-i-binder" viewBox="0 0 24 24"><path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" /><path d="M5 7h2M5 12h2M5 17h2M10 8h6M10 12h6" /></symbol>
        <symbol id="bvc-i-goals" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".9" /></symbol>
        <symbol id="bvc-i-help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7M12 17.2v.3" /></symbol>
        <symbol id="bvc-i-sound" viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></symbol>
        <symbol id="bvc-i-filter" viewBox="0 0 24 24"><path d="M4 6.5h16M7 12h10M10 17.5h4" /></symbol>
        <symbol id="bvc-i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></symbol>
        <symbol id="bvc-i-heart" viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" /></symbol>
        <symbol id="bvc-i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></symbol>
        <symbol id="bvc-i-craft" viewBox="0 0 24 24"><path d="M4 20L14 10" /><path d="M15.5 3.5v3M19.5 5l-2 2M20.5 9.5h-3M12.5 5l1.5 1.5" /></symbol>
        <symbol id="bvc-i-camera" viewBox="0 0 24 24"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.4" /></symbol>
        <symbol id="bvc-i-trophy" viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></symbol>
      </defs>
    </svg>
    </>
  );
}

const CROWD = [72, 86, 94, 86, 72];

/** The photo of a card: a plain img, the cover crop of the stored file centred on its focal point (no image optimiser on this path). `z` is the zoom of the edition's window around that point. */
function Photo({ card, img, z = 1, cls = '' }: { card: SlimCard; img: NonNullable<SlimCard['img']>; z?: number; cls?: string | undefined }): React.ReactElement {
  const half = card.part === 1 || card.part === 2 || card.part === 3;
  // A half of a pair is never zoomed: both halves must keep the same geometry so the photo runs on from one card to the other.
  const zz = half ? 1 : z;
  const el = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={cls ? `c-photo ${cls}` : 'c-photo'} src={img.src} srcSet={img.srcSet ?? undefined} sizes={img.srcSet ? '320px' : undefined} alt="" loading="lazy" decoding="async" draggable={false}
      style={{ objectPosition: `${card.fx}% ${card.fy}%`, ...(zz !== 1 ? { '--zs': zz } : {}) } as Vars}
    />
  );
  // Lot 2: a half of a group photo from the source photo (no cut file yet): the 11:8.5 window of the pair is a box twice as wide as the
  // card, cover-cropped at the focal point; half 1 shows its left side (offset 0), half 2 its right side (offset -100%). A cut half is its
  // own file and shows as is.
  // Lot 7: a photo in 3 cards has a window three cards wide (16.5:8.5); the third part shows its right side (offset -200%).
  if (half && !img.cut) return <span className={`c-pair c-half${card.part}${card.parts === 3 ? ' c-p3' : ''}`} data-part={card.part}>{el}</span>;
  return el;
}

/** What a card shows in its photo window when it has no photo to show (or a photo that left): the drawn placeholder. */
function drawnArt(card: SlimCard): React.ReactNode {
  // Owner decision 2026-11-18: a card the player owns whose photo left shows its number, edition and name on this frame, no image, until a new photo comes.
  if (card.soon) {
    return (
      <>
        <i className="c-bg" />
        <span className="c-soon" data-soon="true">
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-i-camera" /></svg>
          <b>New photo</b>
          <b>coming</b>
        </span>
      </>
    );
  }
  if (card.kind === 'idol') {
    return (
      <>
        <i className="c-bg" />
        <span className="c-mono">{monogram(card.name)}</span>
        <i className="c-fig" />
      </>
    );
  }
  if (card.kind === 'group') {
    const n = Math.min(5, Math.max(3, 4));
    return (
      <>
        <i className="c-bg" />
        <span className="c-mono">{monogram(card.name)}</span>
        <span className="c-crowd">{Array.from({ length: n }, (_, i) => <i key={i} style={{ '--h': `${CROWD[(i + (5 - n)) % 5]}%` } as Vars} />)}</span>
      </>
    );
  }
  return (
    <>
      <i className="c-bg" />
      <i className="c-beams" />
      <span className="c-screen">{eventShort(card.name)}</span>
      <i className="c-stagefloor" />
      <i className="c-sticks" />
      <i className="c-heads" />
    </>
  );
}

/** The art of a card for a face: its photo at the zoom the edition asks, or the drawn placeholder. */
export function artOf(card: SlimCard): FaceArt {
  const img = !card.soon && (card.kind === 'idol' || card.kind === 'group') ? card.img : null;
  if (!img) return { photo: () => null, drawn: drawnArt(card) };
  return { photo: (z, cls) => <><i className="c-bg" /><Photo card={card} img={img} z={z} cls={cls} /></>, inkSrc: img.src };
}

/** The line under the name on the new face: the group of an idol ("Soloist" for none), "Group" (with the half of a pair), or the type of an event. */
function groupLine(card: SlimCard, soloistLine: (g: string | null) => string): string {
  if (card.kind === 'idol') return soloistLine(card.group);
  if (card.kind === 'group') return kindTag(card) ?? 'Group';
  return card.sub ?? 'Event';
}

export function metaLine(card: SlimCard): string {
  return plateMeta(card);
}

/** The kind tag of a group or event card: a half of a group photo says which half of the pair it is ("Group · 1/2"). */
export function kindTag(card: Pick<SlimCard, 'kind' | 'part' | 'parts'>): string | null {
  if (card.kind === 'group') return card.part === 1 || card.part === 2 || card.part === 3 ? `Group · ${card.part}/${card.parts ?? 2}` : 'Group';
  return card.kind === 'event' ? 'Event' : null;
}

/** The chip of a card's kind, as the prototype draws it: "Group 1/2", the word going away on a card under 150 px (the container query keeps "1/2"). */
function KindChip({ card }: { card: Pick<SlimCard, 'kind' | 'part' | 'parts'> }): React.ReactElement | null {
  if (card.kind === 'group') {
    const half = card.part === 1 || card.part === 2 || card.part === 3;
    return <span className="c-kind"><span className="kw">Group{half ? ' ' : ''}</span>{half ? <span className="kh">{card.part}/{card.parts ?? 2}</span> : null}</span>;
  }
  return card.kind === 'event' ? <span className="c-kind">Event</span> : null;
}

/** What NET_CARDS_COLLECTOR adds to a face (lane D). Every field is optional and absent today: the markup is then the one of before the lot. */
export interface CardFrontExt {
  /** "S1 · 042/1050" for the plate (C2#5); absent keeps "0042". */
  numberLine?: string | null | undefined;
  /** The one rule for a card the player does not own (C2#10): dimmed art and "Missing" in the plate. */
  missing?: boolean | undefined;
  /** The Era finish (C2#4): the line printed on an Era card, "ERA · 2019 · KCON LA"; true prints "ERA" alone. Ignored on other editions. */
  era?: string | true | null | undefined;
}

/** The front of a card, in the edition's own face (card-face.tsx). `live` marks the one foreground card that moves: it gets the will-change hints, the Holo blend and the Full Art rim spin. */
export function CardFront({ card, className = '', numberLine, missing, live }: { card: SlimCard; className?: string; live?: boolean } & CardFrontExt): React.ReactElement {
  // CARDS-UPGRADE-1 seam (lane E, wave 2): a card of a new type draws the face registered for its variant; no entry, no variant: today's face.
  const d3 = useDesign3();
  // CARDS-V4: the renderer of the new face is fetched on demand (card-design3-slot.ts); the provider already waited for it, so this never waits in the app.
  const m = d3 ? (design3Api() ?? use(loadDesign3())) : null;
  const ext = faceOf(card);
  if (ext) return ext({ card, className, numberLine, missing });
  const p = paletteFor(card.entity);
  const half = card.part === 1 || card.part === 2 || card.part === 3;
  // CARDS-DESIGN-3: with NET_CARDS_DESIGN3 on the face is the prototype's (card-design3.tsx); off, the markup below is the one of before the lot.
  const face = m
    ? (
      <m.Design3Face
        rarity={card.rarity} art={artOf(card)} chip={<KindChip card={card} />} missing={missing === true}
        name={card.name} group={groupLine(card, m.soloistLine)} num={numberLine ?? card.num} year={card.rarity === 'SR' ? eraYear({ photoYear: card.photoYear ?? null, debutYear: null }) : null}
      />
    )
    : (
      <EditionFace
        rarity={card.rarity} fx={card.fx} fy={card.fy} art={artOf(card)} chip={<KindChip card={card} />} missing={missing === true}
        year={card.rarity === 'SR' ? eraYear(card) : null}
        text={{ name: card.name, meta: plateMeta(card), numLong: numberLine ?? card.num, numShort: numberLine ?? card.num.slice(4), rate: card.rarity === 'L' ? card.rate : undefined }}
      />
    );
  return (
    <div
      className={`card kb-card${longClass(card.name)} r-${card.rarity} ed-${card.edition} k-${card.kind}${half ? ` h${card.part} half half-${card.part}${card.parts === 3 ? ' p3' : ''}` : ''}${missing ? ' kc-missing' : ''}${live ? ' kb-live kb-lit' : ''}${live && card.rarity === 'R' ? ' kb-blend' : ''}${m ? m.design3Class(card.rarity) : ''} ${className}`.trim()}
      style={m ? { ...faceVars(p, card.fx, card.fy, card.name), ...m.design3Vars(card.rarity) } : faceVars(p, card.fx, card.fy, card.name)} data-fx={card.fx} data-fy={card.fy}
    >
      {face}
      <i className="c-sheen" />
    </div>
  );
}

/** The back of every card: the rabbit of Bunnyverse and the name of the game (the B design: lattice, rays, frame, seal with a ring of text, the mascot). `tell` lights its edge in the colour of the best card of a pack. */
export function CardBack({ tell = null, live = false }: { tell?: Rarity | null; live?: boolean } = {}): React.ReactElement {
  // CARDS-V4: with NET_CARDS_DESIGN3 on the back is the smoothed back of the kit (cards/out/back.webp, the bunny emblem), one image; off, the markup below is the one of before.
  const d3 = useDesign3();
  const m = d3 ? (design3Api() ?? use(loadDesign3())) : null;
  if (m) return <m.Design3Back tell={tell} live={live} />;
  const ring = 'Bunnyverse \u00B7 KpopCards \u00B7 Collector series 01 \u00B7 ';
  return (
    <div className={`cback kb-back${live ? ' kb-live' : ''}`} data-tell={tell && tell !== 'C' && tell !== 'U' ? tell : undefined}>
      <div className="kb-tilt"><div className="kb-face">
        <i className="kb-l bk-base" /><i className="kb-l bk-rays" /><i className="kb-l bk-frame" />
        <i className="kb-l bk-corner bk-c1" /><i className="kb-l bk-corner bk-c2" /><i className="kb-l bk-corner bk-c3" /><i className="kb-l bk-corner bk-c4" />
        <div className="kb-l bk-seal">
          <svg className="kb-l bk-ring" viewBox="0 0 100 100" aria-hidden="true">
            <defs><path id="bvc-ringp" d="M50 50m-41 0a41 41 0 1 1 82 0a41 41 0 1 1 -82 0" /></defs>
            <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(226,214,255,.22)" strokeWidth=".4" /><circle cx="50" cy="50" r="35.5" fill="none" stroke="rgba(226,214,255,.22)" strokeWidth=".4" />
            <text><textPath href="#bvc-ringp" textLength="252">{ring}</textPath></text>
          </svg>
          {/* The real mascot (public/mascot), not a redrawn emblem. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="kb-l bk-mascot" src={withBasePath(MASCOT_PATH)} alt="" width={128} height={128} draggable={false} />
        </div>
        <b className="kb-l bk-word">KPOP<i>CARDS</i></b><span className="kb-l bk-set">Series 01 {'\u00B7'} BV1</span>
        <i className="kb-l bk-sheen kb-mv" /><i className="kb-l bk-glint kb-mv" /><i className="kb-l bk-tell" /><i className="kb-l kb-glare kb-mv" />
      </div></div>
    </div>
  );
}

export const LOCK_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
);
export const STAR_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.65 5.37 5.93.86-4.29 4.18 1.01 5.9L12 16.93l-5.3 2.79 1.01-5.9-4.29-4.18 5.93-.86z" /></svg>
);

/** Lot 7: the picture of a panorama: its own file (the whole window), the parts' files side by side, or the source photo cropped in CSS to the window. */
function PanoPhoto({ pano }: { pano: SlimPano }): React.ReactElement | null {
  const img = pano.img;
  if (!img) return null;
  if (img.kind === 'parts') {
    return (
      <span className="c-strip">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img.parts.map((u, k) => <img key={k} className="c-photo" src={u} alt="" loading="lazy" decoding="async" draggable={false} />)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="c-photo" src={img.src} srcSet={img.srcSet ?? undefined} sizes={img.srcSet ? `${pano.parts * 320}px` : undefined} alt="" loading="lazy" decoding="async" draggable={false}
      style={img.kind === 'source' ? { objectPosition: `${pano.fx}% ${pano.fy}%` } : undefined}
    />
  );
}

/** The meta line of a panorama: the group's years, as the group cards print them. */
export function panoMeta(pano: Pick<SlimPano, 'debutYear' | 'endYear'>): string {
  if (pano.endYear) return `Disbanded ${pano.endYear}`;
  return pano.debutYear ? `Debut ${pano.debutYear}` : 'Group';
}

/**
 * Lot 7: the front of a panorama, the landscape card of a complete group photo, in the frame of the v6 card: its edition's finish, its P number,
 * the group's name, the rarity line, the credit on its page. It is the window of the photo (11:8.5 or 16.5:8.5), the parts' frame kept at the
 * size of ONE part (every size in the CSS is a share of the card width divided by the number of parts).
 */
export function PanoFront({ pano, className = '' }: { pano: SlimPano; className?: string }): React.ReactElement {
  const p = paletteFor(pano.entity);
  const art: FaceArt = pano.img ? { photo: () => <><i className="c-bg" /><PanoPhoto pano={pano} /></> } : { photo: () => null, drawn: <><i className="c-bg" /><span className="c-mono">{monogram(pano.name)}</span></> };
  return (
    <div className={`card kb-card${longClass(pano.name)} pano pano-${pano.parts} r-${pano.rarity} ed-${pano.edition} k-group ${className}`.trim()} style={{ ...faceVars(p, pano.fx, pano.fy, pano.name), '--np': pano.parts } as Vars} data-pano={pano.p}>
      <EditionFace
        rarity={pano.rarity} fx={pano.fx} fy={pano.fy} art={art} pano chip={<span className="c-kind"><span className="kw">Panorama</span></span>}
        year={pano.rarity === 'SR' ? eraYear({ photoYear: null, debutYear: pano.debutYear }) : null}
        text={{ name: pano.name, meta: panoMeta(pano), numLong: pano.num, numShort: pano.num }}
      />
      <i className="c-sheen" />
    </div>
  );
}
