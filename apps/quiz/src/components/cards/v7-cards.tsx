// KpopCards CARDS-UPGRADE-1, lane B: the markup strings of the v7 opening (prototype section 5: cardHTML, backHTML, faceHTML and the tear polygons).
// The cards are the REAL card art (card-art.tsx, server-safe, no hook): rendered to a string once and cloned into the engine's nodes, so the opening
// shows the same card as the binder. The pack is drawn here (the prototype's face: ring, sparks, word, title, crimps, foil), under the v7- classes.
import { renderToStaticMarkup } from 'react-dom/server';

import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';
import { TEAR_V7 } from '@/lib/cards/opening-plan-v7';

import { CardBack, CardFront } from './card-art';

import type { SlimCard } from '@/lib/cards/ui-types';

const NS = TEAR_V7.strips;
const TY = TEAR_V7.lineY;
const TA = TEAR_V7.teeth;
const SER = TEAR_V7.serration;
export const SH = TY + TA + 0.5;
const pct = (v: number): string => `${(+v).toFixed(3)}%`;

export function polyWhole(): string {
  const T = NS * 2;
  const pts: string[] = [];
  for (let i = 0; i <= T; i++) pts.push(`${pct((i / T) * 100)} ${pct(i % 2 ? 0 : SER)}`);
  for (let i = T; i >= 0; i--) pts.push(`${pct((i / T) * 100)} ${pct(100 - (i % 2 ? 0 : SER))}`);
  return `polygon(${pts.join(',')})`;
}
export function polyBody(): string {
  const pts: string[] = [];
  for (let i = 0; i < NS; i++) pts.push(`${pct((i / NS) * 100)} ${pct(TY - TA)}`, `${pct(((i + 0.5) / NS) * 100)} ${pct(TY + TA)}`);
  pts.push(`100% ${pct(TY - TA)}`);
  const T = NS * 2;
  for (let i = T; i >= 0; i--) pts.push(`${pct((i / T) * 100)} ${pct(100 - (i % 2 ? 0 : SER))}`);
  return `polygon(${pts.join(',')})`;
}
export function polyStrip(): string {
  const y = (v: number): string => pct((v / SH) * 100);
  return `polygon(0% ${y(SER)},25% 0%,50% ${y(SER)},75% 0%,100% ${y(SER)},100% ${y(TY - TA)},50% ${y(TY + TA)},0% ${y(TY - TA)})`;
}
/** One-piece flap of a mini pack of Open 5. */
export function polyTop(): string {
  const pts: string[] = [];
  const T = NS * 2;
  for (let i = 0; i <= T; i++) pts.push(`${pct((i / T) * 100)} ${pct(i % 2 ? 0 : SER)}`);
  for (let i = NS; i > 0; i--) pts.push(`${pct((i / NS) * 100)} ${pct(TY - TA)}`, `${pct(((i - 0.5) / NS) * 100)} ${pct(TY + TA)}`);
  pts.push(`0% ${pct(TY - TA)}`);
  return `polygon(${pts.join(',')})`;
}

const spark4 = (l: number, t: number, s: number, o: number): string =>
  `<svg class="v7-spark4" style="left:${l}%;top:${t}%;width:${s}cqi;height:${s}cqi;opacity:${o}" viewBox="0 0 10 10"><path d="M5 0Q5 5 10 5Q5 5 5 10Q5 5 0 5Q5 5 5 0Z"/></svg>`;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The face of the pack. `title` is the word under KpopCards ("ALL IDOLS", the group of the day, "GOLDEN PACK"). */
export function faceHTML(title: string, extra = ''): string {
  return `<div class="v7-pf" ${extra}><i class="v7-ring"></i>${spark4(12, 22, 7, 0.9)}${spark4(80, 52, 5, 0.75)}${spark4(18, 74, 4, 0.6)}${spark4(76, 20, 3.5, 0.7)}`
    + `<span class="v7-word">Kpop<b>Cards</b></span><span class="v7-title">${esc(title)}</span><span class="v7-count">5 CARDS</span><i class="v7-crimp v7-t"></i><i class="v7-crimp v7-b"></i><i class="v7-holo"></i><i class="v7-spec"></i></div>`;
}

const cache = new Map<number, string>();
let back = '';
/** The real card, with the light layers the opening plays over it (the sweep, the Stage beams) and a Wished ribbon slot. */
export function cardHTML(card: SlimCard, wished = false): string {
  const key = card.n;
  let html = cache.get(key);
  if (!html) {
    html = renderToStaticMarkup(<CardFront card={card} />);
    const over = '<div class="v7-over"><i class="v7-beams"></i><i class="v7-sweep rich"></i></div>';
    const at = html.lastIndexOf('</div>');
    html = html.slice(0, at) + over + html.slice(at);
    cache.set(key, html);
  }
  if (!wished) return html;
  const at = html.lastIndexOf('</div>');
  return `${html.slice(0, at)}<span class="v7-ribbon">${UPGRADE_COPY.wished}</span>${html.slice(at)}`;
}
export function backHTML(): string {
  if (!back) back = renderToStaticMarkup(<CardBack />);
  return back;
}
export const clearCardCache = (): void => { cache.clear(); back = ''; };
