'use client';

// KpopCards CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR, C2#9): the star on an owned panorama and the sheet of a MISSING panorama. A tap on a missing
// panorama opens the sheet with the parts the player holds lit and the others dimmed: "2 of 3 parts. Missing: part 3/3, Holo." The star is the same
// favorite star as a card's; a starred panorama can be picked in the "Favorites" filter of the binder.
import Link from 'next/link';
import { createContext, useContext } from 'react';

import { kcPath } from '@/lib/cards/kc-paths';
import { RARITY_LABEL } from '@/lib/cards/rules';
import { panoMissingLine } from '@/lib/cards/ui-model-collector';

import { CardFront, Gem, STAR_ICON } from './card-art';
import { useCards } from './cards-provider';

import '@/styles/cards/cards-collector.css';

import type { SlimPano } from '@/lib/cards/ui-types';

/** The panoramas the player starred and the way to change it (the binder provides it under NET_CARDS_COLLECTOR; absent elsewhere: no star is drawn). */
export const PanoStarContext = createContext<{ starred: ReadonlySet<number>; toggle: (p: number) => void } | null>(null);

export function PanoStarButton({ pano }: { pano: Pick<SlimPano, 'p' | 'name' | 'rarity'> }): React.ReactElement | null {
  const ctx = useContext(PanoStarContext);
  if (!ctx) return null;
  const on = ctx.starred.has(pano.p);
  return (
    <button
      type="button" className="star pano-star" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${pano.name} panorama, ${RARITY_LABEL[pano.rarity]}${on ? ' from favorites' : ' to favorites'}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); ctx.toggle(pano.p); }}
    >
      {STAR_ICON}
    </button>
  );
}

/** What the large view of a panorama the player does not hold shows: the parts, the ones held lit and the others dimmed, and the line that says what is missing. */
export function PanoMissingBody({ pano }: { pano: SlimPano }): React.ReactElement {
  const { byN, owned } = useCards();
  const ed = RARITY_LABEL[pano.rarity];
  return (
    <div className="kcu-col pano-missing">
      <div className="tags"><span className="tag"><Gem r={pano.rarity} className={`gem gc-${pano.rarity}`} />{ed}</span><span className="tag num">{pano.num}</span><span className="tag">{pano.parts} cards</span></div>
      <p className="d-sub" id="pano-missing-line">{panoMissingLine(pano, owned)}</p>
      <ul className="pano-parts" aria-label="The cards of this photo">
        {pano.cards.map((n, k) => {
          const c = byN.get(n);
          if (!c) return null;
          const have = owned.has(n);
          return (
            <li key={n} className={have ? 'held' : 'lack'}>
              <Link href={kcPath.card(c.num)} aria-label={`Part ${k + 1} of ${pano.parts}, ${c.num}, ${have ? 'you have it' : 'missing'}`}><CardFront card={c} missing={!have} /></Link>
              <span>Part {k + 1}/{pano.parts} {'·'} {have ? 'You have it' : 'Missing'}</span>
            </li>
          );
        })}
      </ul>
      <p className="d-sub">Hold every card of this photo and the panorama is yours.</p>
    </div>
  );
}
