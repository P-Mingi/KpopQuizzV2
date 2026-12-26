// KpopCards CARDS-UPGRADE-1, lane B: the markup strings of the v7 opening (cardHTML and backHTML). The pack is drawn by Pack3D (pack-3d.tsx).
// The cards are the REAL card art (card-art.tsx, server-safe, no hook): rendered to a string once and cloned into the engine's nodes, so the opening
// shows the same card as the binder.
import { renderToStaticMarkup } from 'react-dom/server';

import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';

import { CardBack, CardFront } from './card-art';
import { Design3Provider } from './card-design3-ctx';

import type { SlimCard } from '@/lib/cards/ui-types';

const cache = new Map<number, string>();
let back = '';
// CARDS-DESIGN-3: a static render has no provider above it, so the opening says once whether the cards are drawn in the new face (NET_CARDS_DESIGN3). Off: nothing changes.
let design3 = false;
export function setCardHtmlDesign3(on: boolean): void {
  if (on === design3) return;
  design3 = on;
  cache.clear();
  back = '';
}
/** The real card, with the light layers the opening plays over it (the sweep, the Stage beams) and a Wished ribbon slot. */
export function cardHTML(card: SlimCard, wished = false): string {
  const key = card.n;
  let html = cache.get(key);
  if (!html) {
    html = renderToStaticMarkup(design3 ? <Design3Provider value><CardFront card={card} /></Design3Provider> : <CardFront card={card} />);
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
  if (!back) back = renderToStaticMarkup(design3 ? <Design3Provider value><CardBack /></Design3Provider> : <CardBack />);
  return back;
}
export const clearCardCache = (): void => { cache.clear(); back = ''; };
