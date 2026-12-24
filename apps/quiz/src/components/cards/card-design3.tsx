// CARDS-DESIGN-3 (D1): the six cards as in the approved prototype (docs/cards-design3, kpopcards-design3.html): the frame of each edition with its own colours,
// plates, pill and emblem baked in, the photo behind it in the frame's window, and the words on top as live SVG text (name, group, number, edition, the
// share of pulls). Server-safe: no hook, no state. card-art.tsx draws this face instead of the one of card-face.tsx only while NET_CARDS_DESIGN3 is on.
//
// What is NOT on the card (owner, 2026-12-24): no role, no debut date, no sound wave. The year stays on Era only. The photo is never touched: it is the
// stored photo, covered into the window, no zoom, no cut, no ray.
// The percent is ODDS (lib/cards/rules.ts), never typed here. The words are fitted with the advance widths of the fonts (card-design3-metrics.ts), so the
// server and the client draw the same size without a canvas.
// Stylesheet, fonts and frames: public/cards-d3 (a plain file, loaded only by a card of this face, so a page without it never fetches or bundles any of it).
import { ODDS, RARITIES, RARITY_LABEL } from '@/lib/cards/rules';
import { SOLOIST } from '@/lib/cards/ui-model';

import { ADVANCE, HOLE } from './card-design3-metrics';

import type { Rarity } from '@/lib/cards/types';
import type { FaceArt } from './card-face';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
type Face = keyof typeof ADVANCE;

/** Where the stylesheet of the face lives (a static file, never part of the page's own CSS). */
export const DESIGN3_CSS = '/cards-d3/d3.css';

/* ---------------------------------------------------------------------------------------------- colours */

const hexl = (h: string): number[] => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const lum = (h: string): number => { const [r = 0, g = 0, b = 0] = hexl(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const mix = (a: string, b: string, t: number): string => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const contrast = (a: string, b: string): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** The original colours of each frame (the first palette of the prototype): main and accent of the frame, its dark ground, the light and the glow. */
const PAL: Record<Rarity, { main: string; accent: string; dark: string; la: string; glow?: string }> = {
  C: { main: '#6E7BF2', accent: '#F4FF3A', dark: '#0b0c24', la: '#6E7BF2' },
  U: { main: '#E8174B', accent: '#37F2E6', dark: '#160208', la: '#E8174B' },
  R: { main: '#2657FF', accent: '#FF6A1F', dark: '#040820', la: '#2657FF' },
  SR: { main: '#5B1FE0', accent: '#6DFFC8', dark: '#0e0424', la: '#8A55FF' },
  UR: { main: '#FF4A26', accent: '#FF4A26', dark: '#0c0702', la: '#E9A93A', glow: '#FFA531' },
  L: { main: '#4A5470', accent: '#C6FF1A', dark: '#030306', la: '#7B5CFF' },
};

/** The text colours that follow the palette: the accent lifted until it reads on the dark wells, the print that sits on an accent plate. */
export function inksOf(r: Rarity): Record<`--${string}`, string> {
  const p = PAL[r];
  let ac = r === 'UR' ? '#FFD66B' : p.accent;
  while (contrast(ac, p.dark) < 7) ac = mix(ac, '#ffffff', 0.12);
  let od = ac;
  while (contrast(od, p.dark) < 10) od = mix(od, '#ffffff', 0.08);
  const dk = mix(p.dark, '#000000', 0.2);
  const on = r === 'UR' ? '#FFF6DC' : contrast(dk, p.accent) >= 4.7 ? dk : '#ffffff';
  return { '--ac': ac, '--od': od, '--on': on, '--lt': mix(r === 'UR' ? '#FFE9B8' : p.main, '#ffffff', r === 'UR' ? 0.25 : 0.84), '--gl': r === 'UR' ? (p.glow ?? p.accent) : p.accent };
}

/** The metal of a name: the face, the rim band and the outline (chisel.js of the prototype, as three SVG layers). */
type Stops = ReadonlyArray<readonly [number, string]>;
interface Metal { face: Stops; rim?: Stops; key: string; keyW: number; rimW: number }
const METAL: Record<Rarity, Metal> = {
  C: { keyW: 0.03, rimW: 0, key: '#20242c', face: [[0, '#5b6472'], [0.45, '#3a414d'], [0.5, '#20252e'], [1, '#48505d']] },
  U: { keyW: 0.05, rimW: 0.035, key: '#06131a', face: [[0, '#ffffff'], [0.4, '#d3dee6'], [0.52, '#7f95a3'], [0.56, '#dff7f0'], [1, '#ffffff']], rim: [[0, '#0b2a31'], [0.5, '#47a898'], [1, '#c8ffee']] },
  R: { keyW: 0.05, rimW: 0.045, key: '#071026', face: [[0, '#ffffff'], [0.38, '#c4dcff'], [0.5, '#3c5c96'], [0.55, '#eaf4ff'], [0.8, '#b8d2ff'], [1, '#ffffff']], rim: [[0, '#122a60'], [0.5, '#6aa9f5'], [1, '#eaf6ff']] },
  SR: { keyW: 0.055, rimW: 0.05, key: '#150733', face: [[0, '#ffffff'], [0.4, '#ead9ff'], [0.5, '#8b62d6'], [0.55, '#fbf2ff'], [0.8, '#d9beff'], [1, '#fff4fb']], rim: [[0, '#2f1170'], [0.5, '#a77af0'], [1, '#ffe6f6']] },
  UR: { keyW: 0.06, rimW: 0.055, key: '#2a1300', face: [[0, '#fff3c0'], [0.3, '#ffdf7c'], [0.6, '#e2a42a'], [1, '#fff6cf']], rim: [[0, '#6b3503'], [0.45, '#d8952a'], [0.8, '#ffe79a'], [1, '#ffffff']] },
  L: { keyW: 0.065, rimW: 0.06, key: '#0b0620', face: [[0, '#ffffff'], [1, '#ffffff']], rim: [[0, '#6a5cc0'], [0.35, '#ff9fe0'], [0.6, '#9ff4ff'], [0.8, '#f4ffb8'], [1, '#ffffff']] },
};

const stopsOf = (s: Stops): React.ReactNode[] => s.map(([o, c]) => <stop key={`${o}${c}`} offset={o} stopColor={c} />);

/** The gradients the names are filled with, drawn once per page (the Cards layout puts it in the page only while the flag is on). */
export function Design3Defs(): React.ReactElement {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {RARITIES.map((r) => (
          <linearGradient key={r} id={`kd3-n-${r}`} x1="0" y1="0" x2="0" y2="1">{stopsOf(METAL[r].face)}</linearGradient>
        ))}
        {RARITIES.map((r) => (METAL[r].rim ? <linearGradient key={r} id={`kd3-r-${r}`} x1="0" y1="0" x2="1" y2="1">{stopsOf(METAL[r].rim ?? [])}</linearGradient> : null))}
      </defs>
    </svg>
  );
}

/* ---------------------------------------------------------------------------------------------- layout (units of the 1000 x 1545 card) */

interface At { x: number; y: number; s: number; w?: number; a?: 'middle' }
interface Slots {
  n: string;
  name: At & { w: number };
  tab: { x: number; y: number; ink: 0 | 1 | 2; a?: 'middle' };
  px: At & { ink: 0 | 1 | 2 };
  grp: At & { w: number };
  numb: At & { w: number };
  odd: { x: number; cy: number; cap: number; w: number };
  /** U only: the tab and the edition word are written up the left plate. */
  rot?: string;
  era?: At;
  sparks?: ReadonlyArray<readonly [number, number, number]>;
}
const SLOTS: Record<Rarity, Slots> = {
  C: { n: '01', name: { x: 80, y: 1342, s: 100, w: 570 }, tab: { x: 172, y: 76, ink: 0 }, px: { x: 172, y: 125, s: 50, ink: 1 }, grp: { x: 92, y: 1420, s: 61, w: 504 }, numb: { x: 92, y: 1458, s: 27, w: 300 }, odd: { x: 765, cy: 1426, cap: 50, w: 246 } },
  U: { n: '02', name: { x: 78, y: 1328, s: 92, w: 560 }, rot: 'translate(88 1046) rotate(-90)', tab: { x: 288, y: 10, ink: 0 }, px: { x: 0, y: 21, s: 60, ink: 1 }, grp: { x: 162, y: 1420, s: 61, w: 368 }, numb: { x: 162, y: 1460, s: 27, w: 300 }, odd: { x: 699, cy: 1428, cap: 50, w: 246 } },
  R: { n: '03', name: { x: 322, y: 1340, s: 106, w: 590 }, tab: { x: 676, y: 1130, ink: 2 }, px: { x: 676, y: 1182, s: 51, ink: 2 }, grp: { x: 106, y: 1410, s: 61, w: 490 }, numb: { x: 106, y: 1446, s: 27, w: 300 }, odd: { x: 765, cy: 1430, cap: 50, w: 246 } },
  SR: { n: '04', name: { x: 84, y: 1346, s: 92, w: 560 }, tab: { x: 622, y: 1161, ink: 2 }, px: { x: 622, y: 1217, s: 58, ink: 2 }, grp: { x: 258, y: 1424, s: 56, w: 334 }, numb: { x: 258, y: 1454, s: 25, w: 300 }, odd: { x: 763, cy: 1439, cap: 50, w: 250 }, era: { x: 96, y: 1138, s: 116 } },
  UR: { n: '05', name: { x: 500, y: 1338, s: 96, w: 760, a: 'middle' }, tab: { x: 500, y: 68, ink: 0, a: 'middle' }, px: { x: 503.5, y: 118, s: 56, a: 'middle', ink: 1 }, grp: { x: 206, y: 1445, s: 56, w: 226, a: 'middle' }, numb: { x: 794, y: 1441, s: 27, w: 226, a: 'middle' }, odd: { x: 500, cy: 1432, cap: 50, w: 264 }, sparks: [[164, 338, 30], [880, 452, 24]] },
  L: { n: '06', name: { x: 500, y: 1361, s: 102, w: 850, a: 'middle' }, tab: { x: 614, y: 1176, ink: 2 }, px: { x: 614, y: 1228, s: 50, ink: 2 }, grp: { x: 100, y: 1440, s: 56, w: 498 }, numb: { x: 100, y: 1472, s: 26, w: 300 }, odd: { x: 781, cy: 1446, cap: 46, w: 222 }, sparks: [[118, 262, 30], [880, 420, 36]] },
};
const INK = ['kd3-lt', 'kd3-ac', 'kd3-on'] as const;
/** The bands of the metal are shares of the capital height of the name face. */
const CAP = 0.7;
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
  return full <= w || full === 0 ? max : R1((max * w) / full);
}

/** The share of pulls an edition takes, as the page prints it, one number and a percent sign: ODDS, never a typed number. */
export function oddsText(r: Rarity): string {
  return `${ODDS[r]}%`;
}

/** The reading of the card for a screen reader: the edition's share of pulls, not the chance of getting this idol. */
export function readingOf(p: { name: string; group: string; edition: string; num: string; pct: string }): string {
  return `${p.name}, ${p.group}, ${p.edition} edition, ${p.num}. ${p.pct} of pulls are ${p.edition} cards.`;
}

const spark = (x: number, y: number, r: number, i: number): React.ReactElement => (
  <path key={i} className="kd3-spk" d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`} />
);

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
}

export const soloistLine = (g: string | null): string => g ?? SOLOIST;

/** The inside of a card: `.kb-tilt > .kb-face` with the window, the frame and the words. */
export function Design3Face({ rarity: r, art, name, group, num, year, missing, chip }: Design3Props): React.ReactElement {
  const sl = SLOTS[r], m = METAL[r], ed = RARITY_LABEL[r], pct = oddsText(r);
  const hole = HOLE[r], pad = 8;
  const win: Vars = {
    left: `${R1((hole[0] - pad) / 10)}%`, top: `${R1(((hole[1] - pad) / 1545) * 100)}%`,
    width: `${R1((hole[2] - hole[0] + 2 * pad) / 10)}%`, height: `${R1(((hole[3] - hole[1] + 2 * pad) / 1545) * 100)}%`,
  };
  const printed = missing ? 'Missing' : num;
  const nameS = fitSize(name, 'name', sl.name.w, sl.name.s);
  const nameS95 = fitSize(name, 'name', sl.name.w, R1(sl.name.s * 1.16));
  const grpS = fitSize(group, 'tech', sl.grp.w, sl.grp.s, 0.035);
  const numS = fitSize(printed, 'text', sl.numb.w, sl.numb.s, 0.05);
  const oddsS = fitSize(pct, 'tech', sl.odd.w, R1(sl.odd.cap / 0.46), 0.035);
  const oddsY = R1(sl.odd.cy + 0.23 * oddsS);
  const a = (o: { a?: 'middle' }): { textAnchor?: 'middle' } => (o.a ? { textAnchor: 'middle' } : {});
  const g = (kids: React.ReactNode, cls?: string): React.ReactElement => <g className={cls} {...(sl.rot ? { transform: sl.rot } : {})}>{kids}</g>;
  const eraVars = (sl.era ? { '--ks': R1(sl.era.s * CAP * (m.keyW + m.rimW) * 2), '--rs': R1(sl.era.s * CAP * m.rimW * 2) } : {}) as Vars;
  const nameBox = { x: sl.name.x, y: sl.name.y, ...a(sl.name) };
  // The metal of a name: the outline, the rim band, the face (three layers of one text; the layers are decoration, the face is the text).
  const layer = (cls: string, size: number): React.ReactElement => (
    <text className={cls} {...nameBox} fontSize={size} style={{ '--ks': R1(size * CAP * (m.keyW + m.rimW) * 2), '--rs': R1(size * CAP * m.rimW * 2) } as Vars}>{name}</text>
  );
  return (
    <div className="kb-tilt">
      <link rel="stylesheet" href={DESIGN3_CSS} precedence="kpopcards-d3" />
      <div className="kb-face kd3-face">
        <div className={`kb-win kd3-win${missing ? ' kd3-dim' : ''}`} style={win}>{art.drawn ?? art.photo(1)}{chip}</div>
        <i className="kd3-frame" />
        <svg className="kd3-type" viewBox="0 0 1000 1545" role="img" aria-label={readingOf({ name, group, edition: ed, num: printed, pct })}>
          <g aria-hidden="true">
            {g(<text className={`kd3-lab ${INK[sl.tab.ink]}`} x={sl.tab.x} y={sl.tab.y} fontSize={29} {...a(sl.tab)}>{`EDITION ${sl.n}`}</text>, 'kd3-full')}
            {g(<text className={`kd3-px ${INK[sl.px.ink]}`} x={sl.px.x} y={sl.px.y} fontSize={sl.px.s} {...a(sl.px)}>{ed.toUpperCase()}</text>)}
            <g className="kd3-full">
              <text className="kd3-tt" x={sl.grp.x} y={sl.grp.y} fontSize={grpS} {...a(sl.grp)}>{group}</text>
              <text className="kd3-nu" x={sl.numb.x} y={sl.numb.y} fontSize={numS} {...a(sl.numb)}>{printed}</text>
            </g>
            <text className="kd3-od" x={sl.odd.x} y={oddsY} textAnchor="middle" fontSize={oddsS}>{pct}</text>
            {sl.sparks ? <g className="kd3-sparks kd3-full">{sl.sparks.map(([x, y, rr], i) => spark(x, y, rr, i))}</g> : null}
            <g className="kd3-name kd3-nmg" style={{ '--s95': nameS95 } as Vars}>
              {layer('kd3-key', nameS)}
              {m.rim ? layer('kd3-rim', nameS) : null}
              {layer('kd3-nm', nameS)}
            </g>
            {r === 'SR' && year && sl.era ? (
              <g className="kd3-name kd3-era">
                <text className="kd3-key" x={sl.era.x} y={sl.era.y} fontSize={sl.era.s} style={eraVars}>{year}</text>
                <text className="kd3-rim" x={sl.era.x} y={sl.era.y} fontSize={sl.era.s} style={eraVars}>{year}</text>
                <text className="kd3-nm" x={sl.era.x} y={sl.era.y} fontSize={sl.era.s} style={eraVars}>{year}</text>
              </g>
            ) : null}
          </g>
        </svg>
      </div>
    </div>
  );
}

/** The class an edition's frame carries; the stylesheet keys the frame image, the colours and the name's gradient on it. */
export const design3Class = (r: Rarity): string => ` kd3 kd3-${r}`;

/** The vars of the colours of a card (the prototype's inks). */
export function design3Vars(r: Rarity): Vars {
  return { ...inksOf(r), '--dk': PAL[r].dark } as Vars;
}
