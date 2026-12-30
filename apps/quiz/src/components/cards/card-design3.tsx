// CARDS-DESIGN-3, CARDS-V4: the six smoothed cards approved by the owner on 2026-12-26 (docs/chantier/cards-v4, kit.zip: cards/out and cards/work/type.cjs).
// Four layers, in this order: the backdrop (the dark ground and the quiet pattern of the window), the person (the stored photo, whole, covered into the
// window and clipped to its outline), the frame (metal, light line and soft shadow, rendered in Blender), then the words as LIVE SVG text with the
// positions, fonts, gradients and outlines of type.cjs. The kit's `type` image is never used: it holds the names of the six examples.
// Server-safe: no hook, no state. card-art.tsx draws this face instead of the one of card-face.tsx only while NET_CARDS_DESIGN3 is on.
//
// What is NOT on the card (owner, 2026-12-24): no role, no debut date, no sound wave. The year stays on Era only. The photo is never touched: it is the
// stored photo, covered into the window, no zoom, no cut, no ray. One fixed colour set per edition (the phase of group colours is cancelled).
// The percent is ODDS (lib/cards/rules.ts), never typed here. The words are fitted with the advance widths of the fonts (card-design3-metrics.ts), so the
// server and the client draw the same size without a canvas.
// Stylesheet, fonts, frames and backdrops: public/cards-d3 (plain files, loaded only by a card of this face, so a page without it never fetches any of it).
import { ODDS, RARITIES, RARITY_LABEL } from '@/lib/cards/rules';
import { SOLOIST } from '@/lib/cards/ui-model';
import { paletteFor } from '@/lib/cards/ui-palette';

import { faceOnCard, fitFace, cropOf } from './card-design3-fit';
import { ADVANCE, HOLE, WIN } from './card-design3-metrics';
import { eraYear, faceVars, longClass } from './card-face';
import { registerDesign3 } from './card-design3-slot';

import type { Rarity } from '@/lib/cards/types';
import type { FaceArt } from './card-face';
import type { SlimCard } from '@/lib/cards/ui-types';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
type Face = keyof typeof ADVANCE;

/** Where the stylesheet of the face lives (a static file, never part of the page's own CSS). */
export const DESIGN3_CSS = '/cards-d3/d3.css';

/** The card in units: 1000 wide, as type.cjs draws it (720 x 1112 px). */
export const CARD_H = 1544.44;

/* ---------------------------------------------------------------------------------------------- colours (type.cjs) */

interface Ink {
  /** Light print: group, number, edition label. */ lt: string;
  /** Accent: the percent and the edition word. */ ac: string;
  /** Print on an accent tab (Holo, Era, Full Art), else none. */ on?: string;
  /** The name: its fill, top to bottom (Full Art: the prism of `PRISM`), its edge colour and the edge's opacity. */ g: readonly string[] | null; k: string; ko: number;
  /** The dark ground of the frame (comp.py DARK). */ dk: string;
  /** The glow of the light of the edition (the soft band of the focused card). */ gl: string;
}
const INK: Record<Rarity, Ink> = {
  C: { lt: '#E4E6FB', ac: '#F4FF3A', g: ['#4A5270', '#262B42'], k: '#FFFFFF', ko: 0.55, dk: '#0D0E2A', gl: '#DDE2FF' },
  U: { lt: '#FBE3E8', ac: '#37F2E6', g: ['#FFFFFF', '#F3F6F8', '#C3D3DA'], k: '#4A0316', ko: 0.9, dk: '#1A040B', gl: '#2FE6E0' },
  R: { lt: '#E2E8FF', ac: '#FF9A64', on: '#1A0A14', g: ['#FFFFFF', '#EEF4FF', '#B7CEFF'], k: '#0A1A66', ko: 0.95, dk: '#060A28', gl: '#A08CFF' },
  SR: { lt: '#EEE5FF', ac: '#9FFFE0', on: '#160635', g: ['#FFFFFF', '#FBEEFF', '#CDB4FF'], k: '#210A5C', ko: 0.95, dk: '#120530', gl: '#B9B4FF' },
  UR: { lt: '#FFEEC6', ac: '#FFD66B', g: ['#FFF6D2', '#FFD873', '#DD9A2C'], k: '#2A1500', ko: 1, dk: '#0E0803', gl: '#FFA531' },
  L: { lt: '#EEEEFF', ac: '#D3FF5A', on: '#0A1002', g: null, k: '#120A2C', ko: 1, dk: '#050509', gl: '#A05BFF' },
};
/** The Full Art name: a prism across the plate (type.cjs, gradient p). */
const PRISM = ['#FFC4E6', '#FFFFFF', '#C3E6FF', '#E2D0FF'] as const;

/** The text colours of an edition, as CSS variables. */
export function inksOf(r: Rarity): Record<`--${string}`, string> {
  const i = INK[r];
  return { '--ac': i.ac, '--od': i.ac, '--on': i.on ?? i.lt, '--px': i.on ?? i.ac, '--lt': i.lt, '--gl': i.gl, '--kc': i.k };
}

/* ---------------------------------------------------------------------------------------------- layout (type.cjs, units of the 1000 x 1544.44 card) */

interface Slots {
  n: string;
  /** Name: x, baseline, size; the widest it may print (its plate, less a margin). */
  name: { x: number; y: number; s: number; w: number };
  /** The edition label and the edition word (Stage: up the left plate, in the frame of `rot`). */
  tab: { x: number; y: number };
  px: { x: number; y: number; s: number };
  rot?: string;
  grp: { x: number; y: number; s: number; w: number };
  numb: { x: number; y: number; s: number; w: number };
  /** Percent: centre x, centre y, cap height, widest. */
  odd: { x: number; cy: number; cap: number; w: number };
  /** Gold: tab, word, group and number are centred. Gold and Full Art: the name is centred. */
  mid?: 'all' | 'name';
  era?: { x: number; y: number; s: number };
  /** The four point sparkles (comp.py SPARK): x, y, radius. */
  sparks?: ReadonlyArray<readonly [number, number, number]>;
}
const SLOTS: Record<Rarity, Slots> = {
  C: { n: '01', name: { x: 80, y: 1340, s: 104, w: 600 }, tab: { x: 176, y: 78 }, px: { x: 174, y: 126, s: 48 }, grp: { x: 92, y: 1421, s: 61, w: 520 }, numb: { x: 92, y: 1460, s: 27, w: 500 }, odd: { x: 767, cy: 1422, cap: 50, w: 236 } },
  U: { n: '02', name: { x: 84, y: 1328, s: 96, w: 852 }, rot: 'translate(109 1040) rotate(-90)', tab: { x: 268, y: 10 }, px: { x: 0, y: 21, s: 60 }, grp: { x: 162, y: 1421, s: 61, w: 380 }, numb: { x: 162, y: 1461, s: 27, w: 380 }, odd: { x: 700, cy: 1419, cap: 50, w: 236 } },
  R: { n: '03', name: { x: 322, y: 1338, s: 108, w: 620 }, tab: { x: 614, y: 1131 }, px: { x: 614, y: 1183, s: 51 }, grp: { x: 106, y: 1420, s: 61, w: 500 }, numb: { x: 106, y: 1458, s: 27, w: 500 }, odd: { x: 767, cy: 1421, cap: 50, w: 236 } },
  SR: { n: '04', name: { x: 98, y: 1343, s: 96, w: 840 }, tab: { x: 606, y: 1163 }, px: { x: 606, y: 1217, s: 56 }, grp: { x: 218, y: 1423, s: 56, w: 390 }, numb: { x: 218, y: 1457, s: 26, w: 390 }, odd: { x: 768, cy: 1429, cap: 46, w: 236 }, era: { x: 96, y: 1186, s: 98 } },
  UR: { n: '05', name: { x: 500, y: 1336, s: 104, w: 800 }, mid: 'all', tab: { x: 530, y: 74 }, px: { x: 533, y: 123, s: 54 }, grp: { x: 206, y: 1450, s: 56, w: 230 }, numb: { x: 794, y: 1446, s: 27, w: 230 }, odd: { x: 500, cy: 1425, cap: 50, w: 230 }, sparks: [[166, 330, 30]] },
  L: { n: '06', name: { x: 500, y: 1361, s: 104, w: 880 }, mid: 'name', tab: { x: 590, y: 1181 }, px: { x: 590, y: 1230, s: 48 }, grp: { x: 100, y: 1437, s: 54, w: 540 }, numb: { x: 100, y: 1469, s: 25, w: 540 }, odd: { x: 786, cy: 1440.5, cap: 42, w: 210 }, sparks: [[118, 262, 30], [884, 452, 36]] },
};
/** Letter spacing of type.cjs, in user units at the slot's size: label 2.6 at 29, group 2, number 1.3. */
const TRACK = { tab: 2.6, grp: 2, numb: 1.3 } as const;
/** The name's outline is 8.5 percent of its size, drawn under the fill. */
const EDGE = 0.085;
/** The Full Art hair zone (cards/NOTES.md): above y 215, left of x 750, the person passes in front of the rail; 18 units of fade. */
export const HAIR = { y: 215, x: 750, fade: 18 } as const;
const R1 = (v: number): number => Math.round(v * 10) / 10;

/** Width of a text in units at `size`, from the advance table (a letter the table does not know counts as the widest one), with its letter spacing in em. */
export function textWidth(text: string, face: Face, size: number, tracking = 0): number {
  const t = ADVANCE[face];
  let em = 0;
  for (const ch of text) em += (t.w[ch] ?? t.max) + tracking;
  return em * size;
}
/** The size that fits `w`, never above `max`. */
export function fitSize(text: string, face: Face, w: number, max: number, tracking = 0): number {
  const full = textWidth(text, face, max, tracking);
  // rounded DOWN to a tenth, so the fitted text is never wider than its place
  return full <= w || full === 0 ? max : Math.floor((max * w * 10) / full) / 10;
}

/** The share of pulls an edition takes, as the page prints it, one number and a percent sign: ODDS, never a typed number. */
export function oddsText(r: Rarity): string {
  return `${ODDS[r]}%`;
}

/** The reading of the card for a screen reader: the edition's share of pulls, not the chance of getting this idol. */
export function readingOf(p: { name: string; group: string; edition: string; num: string; pct: string }): string {
  return `${p.name}, ${p.group}, ${p.edition} edition, ${p.num}. ${p.pct} of pulls are ${p.edition} cards.`;
}

/** A four point sparkle of comp.py (x = r sgn(cos t) |cos t|^3.4, y the same with sin), 32 points. */
export function sparkPath(x: number, y: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 32; i++) {
    const t = (i / 32) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    pts.push(`${R1(x + r * Math.sign(c) * Math.abs(c) ** 3.4)} ${R1(y + r * Math.sign(s) * Math.abs(s) ** 3.4)}`);
  }
  return `M${pts.join('L')}Z`;
}

/** The gradients of the names and the glow of the sparkles, drawn once per page (the Cards layout puts it in the page only while the flag is on). */
export function Design3Defs(): React.ReactElement {
  const stops = (cs: readonly string[]): React.ReactNode[] => cs.map((c, i) => <stop key={`${i}${c}`} offset={R1(i / Math.max(1, cs.length - 1) * 100) / 100} stopColor={c} />);
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {RARITIES.map((r) => {
          const n = SLOTS[r].name, g = INK[r].g;
          return g
            ? <linearGradient key={r} id={`kd3-n-${r}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={R1(n.y - n.s * 0.74)} y2={n.y}>{stops(g)}</linearGradient>
            : <linearGradient key={r} id={`kd3-n-${r}`} gradientUnits="userSpaceOnUse" x1="190" x2="810" y1={n.y - 40} y2={n.y}>{stops(PRISM)}</linearGradient>;
        })}
        {(() => { const e = SLOTS.SR.era!; return <linearGradient id="kd3-y-SR" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={R1(e.y - e.s * 0.74)} y2={e.y}>{stops(INK.SR.g ?? [])}</linearGradient>; })()}
        <filter id="kd3-spark-glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="9.7" /></filter>
      </defs>
    </svg>
  );
}

/* ---------------------------------------------------------------------------------------------- the face */

export interface Design3Props {
  rarity: Rarity;
  art: FaceArt;
  /** The idol or group or event name. */
  name: string;
  /** The line under the name: the group of an idol ("Soloist" for none), "Group", or the event type. */
  group: string;
  /** The number printed on the plate ("BV1-0042", or the collector line). */
  num: string;
  /** The Era poster's year, null prints none (every other edition prints none anyway). */
  year: number | null;
  missing: boolean;
  chip?: React.ReactNode;
  /** The cut-out of the person (transparent around them), per card. Drawn only when validated (cutoutOf): the backdrop shows around the person, and on Full
   *  Art the hair passes in front of the frame. Absent or not validated: the whole photo fills the window and the hair stays behind the frame. */
  cutout?: CardCutout | null | undefined;
  /** The card's photo and its focal y, for the face fit. Absent (no photo): the art as it is. */
  photo?: { src: string; fy: number } | null | undefined;
}

/** A photo whose face cannot show while it covers the window: the whole photo, placed by the fit, over a soft copy of itself (no dark band). */
function placedPhoto(r: Rarity, photo: { src: string }, at: { s: number; t: number }): React.ReactElement {
  const [, y0, , y1] = HOLE[r];
  return (
    <>
      <i className="c-bg" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="kd3-under" src={photo.src} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="c-photo kd3-placed" src={photo.src} alt="" loading="lazy" decoding="async" draggable={false}
        style={{ left: `${R1((1 - at.s) * 50)}%`, width: `${R1(at.s * 100)}%`, top: `${R1((at.t / (y1 - y0)) * 100)}%`, aspectRatio: '640 / 989', height: 'auto' }}
      />
    </>
  );
}

export const soloistLine = (g: string | null): string => g ?? SOLOIST;

/** Mingi 2026-12-26: the cut-out of one card and whether it is validated, which means ORCH checked its sheet and Mingi gave a go. There is no default yes:
 *  a cut-out is used only when validated is exactly true, and CardFront passes none today (no card has a validated cut-out yet). */
export interface CardCutout { readonly src: string; readonly validated: boolean }
/** The cut-out a face may use: a validated one with a source, else null (no cut-out at all, never a dimmer one). */
export const cutoutOf = (c: CardCutout | null | undefined): CardCutout | null => (c && c.validated === true && typeof c.src === 'string' && c.src !== '' ? c : null);

const pc = (v: number, of: number): string => `${Math.round((v / of) * 1000) / 10}%`;

/** The box of the photo window, in percent of the card, and its outline as a clip. */
export function windowStyle(r: Rarity): Vars {
  const [x0, y0, x1, y1] = HOLE[r];
  return { left: pc(x0, 1000), top: pc(y0, CARD_H), width: pc(x1 - x0, 1000), height: pc(y1 - y0, CARD_H), clipPath: `polygon(${WIN[r]})` };
}
/** The Full Art hair: the same box as the window, clipped to the hair zone instead of the window, faded over its last 18 units. */
export function hairStyle(): Vars {
  const [x0, y0, x1, y1] = HOLE.L, w = x1 - x0, h = y1 - y0;
  const right = R1(Math.max(0, ((x1 - HAIR.x) / w) * 100)), bottom = R1(Math.max(0, ((y1 - HAIR.y) / h) * 100));
  const fade0 = R1(((HAIR.y - HAIR.fade - y0) / h) * 100), fade1 = R1(((HAIR.y - y0) / h) * 100);
  const mask = `linear-gradient(180deg,#000 ${fade0}%,transparent ${fade1}%)`;
  return { ...windowStyle('L'), clipPath: `inset(0 ${right}% ${bottom}% 0)`, WebkitMaskImage: mask, maskImage: mask };
}

/** The inside of a card: `.kb-tilt > .kb-face` with the backdrop, the window, the frame and the words. */
export function Design3Face({ rarity: r, art, name, group, num, year, missing, chip, cutout, photo }: Design3Props): React.ReactElement {
  const sl = SLOTS[r], ink = INK[r], ed = RARITY_LABEL[r], pct = oddsText(r);
  const printed = missing ? 'Missing' : num;
  const all = sl.mid === 'all', midName = !!sl.mid;
  const nameS = fitSize(name, 'name', sl.name.w, sl.name.s);
  const nameS95 = fitSize(name, 'name', sl.name.w, R1(sl.name.s * 1.16));
  const grpS = fitSize(group, 'tech', sl.grp.w, sl.grp.s, TRACK.grp / sl.grp.s);
  const numS = fitSize(printed, 'text', sl.numb.w, sl.numb.s, TRACK.numb / sl.numb.s);
  // type.cjs: the percent takes the cap height of its badge, or less when it is wider than the badge.
  const oddsS = R1(Math.min(sl.odd.cap / 0.46, (100 * sl.odd.w) / textWidth(pct, 'tech', 100)));
  const oddsY = R1(sl.odd.cy + 0.23 * oddsS);
  const mid = (on: boolean): { textAnchor?: 'middle' } => (on ? { textAnchor: 'middle' } : {});
  const ok = cutoutOf(cutout);
  // eslint-disable-next-line @next/next/no-img-element
  const cut = ok ? <img className="c-cut" src={ok.src} alt="" draggable={false} /> : null;
  // CARDS B1: the face is never under the frame (card-design3-fit.ts). The card's own focal stays when the face already shows.
  const fit = !cut && photo ? fitFace(r, photo.src, photo.fy) : null;
  const person = cut ?? art.drawn ?? (fit?.place ? placedPhoto(r, photo!, fit.place) : art.photo(1));
  const moved = !!fit && !fit.place && fit.fy !== photo!.fy;
  const face = fit?.box ? faceOnCard(r, fit.box, fit.place ?? { s: 1, t: (-cropOf(r) * fit.fy) / 100 }) : null;
  // a sparkle never sits on the face
  const sparks = sl.sparks?.filter(([x, y, rr]) => !face || ((x - face.cx) / (face.rx + rr)) ** 2 + ((y - face.cy) / (face.ry + rr)) ** 2 >= 1);
  // The name: its edge under its fill (two layers of one text; the edge is decoration, the fill is the text).
  const name2 = (t: string, x: number, y: number, s: number, fill: string, anchor: boolean, cls: string): React.ReactElement => (
    <g className={cls}>
      <text className="kd3-key" x={x} y={y} fontSize={s} strokeWidth={R1(s * EDGE)} {...mid(anchor)}>{t}</text>
      <text className="kd3-nm" x={x} y={y} fontSize={s} fill={fill} {...mid(anchor)}>{t}</text>
    </g>
  );
  return (
    <div className="kb-tilt">
      <link rel="stylesheet" href={DESIGN3_CSS} precedence="kpopcards-d3" />
      <div className="kb-face kd3-face">
        <i className="kd3-bd" />
        <div
          className={`kb-win kd3-win${missing ? ' kd3-dim' : ''}${cut ? ' kd3-cut' : ''}${moved ? ' kd3-fit' : ''}`}
          style={moved ? { ...windowStyle(r), '--fyf': `${fit!.fy}%` } : windowStyle(r)}
        >{person}{chip}</div>
        <i className="kd3-frame" />
        {cut && r === 'L' ? <div className="kd3-hair" aria-hidden="true" style={hairStyle()}>{cut}</div> : null}
        <svg className="kd3-type" viewBox={`0 0 1000 ${CARD_H}`} preserveAspectRatio="none" role="img" aria-label={readingOf({ name, group, edition: ed, num: printed, pct })}>
          <g aria-hidden="true">
            {sparks && sparks.length ? (
              <g className="kd3-sparks kd3-full">
                {sparks.map(([x, y, rr]) => <path key={`g${x}`} className="kd3-spg" d={sparkPath(x, y, rr)} />)}
                {sparks.map(([x, y, rr]) => <path key={`s${x}`} className="kd3-spk" d={sparkPath(x, y, rr)} />)}
              </g>
            ) : null}
            <g {...(sl.rot ? { transform: sl.rot } : {})}>
              <text className="kd3-lab kd3-full" x={sl.tab.x} y={sl.tab.y} fontSize={29} letterSpacing={TRACK.tab} {...mid(all)}>{`EDITION ${sl.n}`}</text>
              <text className="kd3-px" x={sl.px.x} y={sl.px.y} fontSize={sl.px.s} {...mid(all)}>{ed.toUpperCase()}</text>
            </g>
            <g className="kd3-full">
              <text className="kd3-tt" x={sl.grp.x} y={sl.grp.y} fontSize={grpS} letterSpacing={R1(TRACK.grp * grpS / sl.grp.s * 100) / 100} {...mid(all)}>{group}</text>
              <text className="kd3-nu" x={sl.numb.x} y={sl.numb.y} fontSize={numS} letterSpacing={R1(TRACK.numb * numS / sl.numb.s * 100) / 100} {...mid(all)}>{printed}</text>
            </g>
            <text className="kd3-od" x={sl.odd.x} y={oddsY} textAnchor="middle" fontSize={oddsS}>{pct}</text>
            <g className="kd3-name kd3-nmg" style={{ '--s95': nameS95 } as Vars}>
              {name2(name, sl.name.x, sl.name.y, nameS, `url(#kd3-n-${r}) ${ink.g?.[0] ?? '#FFFFFF'}`, midName, 'kd3-nml')}
            </g>
            {r === 'SR' && year && sl.era ? name2(String(year), sl.era.x, sl.era.y, sl.era.s, `url(#kd3-y-SR) #FFFFFF`, false, 'kd3-name kd3-era') : null}
          </g>
        </svg>
      </div>
    </div>
  );
}

/** The class an edition's frame carries; the stylesheet keys the frame image, the backdrop and the colours on it. */
export const design3Class = (r: Rarity): string => ` kd3 kd3-${r}`;

/** The vars of the colours of a card (the inks of type.cjs). */
export function design3Vars(r: Rarity): Vars {
  return { ...inksOf(r), '--dk': INK[r].dk, '--ko': INK[r].ko } as Vars;
}

/** CARDS-V4: the whole front of a card in the new face. card-art.tsx's CardFront hands it over through the slot (card-design3-slot.ts), so this code is
 *  fetched only with the flag on. `tag` is card-art's kindTag ("Group · 1/2"); the classes and the colour variables are those of the face of before, plus
 *  the edition's own. */
export function Design3Card({ card, art, chip, tag, className = '', numberLine, missing, live, cutout = null }: { card: SlimCard; art: FaceArt; chip: React.ReactNode; tag: string | null; className?: string; numberLine?: string | null | undefined; missing?: boolean | undefined; live?: boolean | undefined; cutout?: CardCutout | null }): React.ReactElement {
  const half = card.part === 1 || card.part === 2 || card.part === 3;
  // The line under the name: the group of an idol ("Soloist" for none), "Group" (with the half of a pair), or the type of an event.
  const group = card.kind === 'idol' ? soloistLine(card.group) : card.kind === 'group' ? tag ?? 'Group' : card.sub ?? 'Event';
  return (
    <div
      className={`card kb-card${longClass(card.name)} r-${card.rarity} ed-${card.edition} k-${card.kind}${half ? ` h${card.part} half half-${card.part}${card.parts === 3 ? ' p3' : ''}` : ''}${missing ? ' kc-missing' : ''}${live ? ' kb-live kb-lit' : ''}${live && card.rarity === 'R' ? ' kb-blend' : ''}${design3Class(card.rarity)} ${className}`.trim()}
      style={{ ...faceVars(paletteFor(card.entity), card.fx, card.fy, card.name), ...design3Vars(card.rarity) }} data-fx={card.fx} data-fy={card.fy}
    >
      <Design3Face
        rarity={card.rarity} art={art} chip={chip} missing={missing === true}
        name={card.name} group={group} cutout={cutout} photo={art.drawn || !card.img ? null : { src: card.img.src, fy: card.fy }} num={numberLine ?? card.num} year={card.rarity === 'SR' ? eraYear({ photoYear: card.photoYear ?? null, debutYear: null }) : null}
      />
      <i className="c-sheen" />
    </div>
  );
}

/** CARDS-V4: the back of a card (cards/out/back.webp of the kit: the bunny emblem on the smoothed frame). One image at two sizes; the tell of the opening keeps
 *  its slot and its data attribute, as on the back of before. */
export function Design3Back({ tell = null, live = false }: { tell?: Rarity | null; live?: boolean }): React.ReactElement {
  return (
    <div className={`cback kb-back kd3-back${live ? ' kb-live' : ''}`} data-tell={tell && tell !== 'C' && tell !== 'U' ? tell : undefined}>
      <link rel="stylesheet" href={DESIGN3_CSS} precedence="kpopcards-d3" />
      <div className="kb-tilt"><div className="kb-face kd3-face"><i className="kd3-bk" /><i className="kb-l bk-tell" /></div></div>
    </div>
  );
}

registerDesign3({ Design3Card, Design3Back, Design3Defs });
