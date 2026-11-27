'use client';

// Bunnyverse Cards, lane B, bridge 2: the grid of a group page. The server markup is what a guest sees (every card as a back); after hydration a
// signed-in fan gets the cards they own in colour and the rest as backs. The count follows.
// SEO-2 T-01: the server markup is empty. The list of bare card codes (BV1-0508 and the rest) was the guest HTML of every hub; it now exists only for a signed-in fan, after hydration.
import { groupCardsCount } from '@/lib/cards-bridge/copy';
import { partLabel, partWord } from '@/lib/cards/ui-model';

import { useCardsMe } from './use-cards-me';

import type { GroupCard } from '@/lib/cards-bridge/group';
import type { BridgeMe } from '@/lib/cards-bridge/me';

export function CardsGroupGrid({ cards, me: given }: { cards: readonly GroupCard[]; me?: BridgeMe | null }): React.ReactElement {
  // With a `me` from the loader the island makes no second request.
  const own = useCardsMe(true, given === undefined);
  const me = given === undefined ? own : given;
  const owned = me?.signedIn && me.owned ? new Set(me.owned) : null;
  const have = owned ? cards.filter((c) => owned.has(c.n)).length : null;
  if (!me?.signedIn) return <></>;
  return (
    <>
      <p data-testid="cards-group-count">{groupCardsCount(have, cards.length)}</p>
      <ul className="cb-grid">
        {cards.map((c) => {
          const mine = owned?.has(c.n) ?? false;
          return mine && c.photoUrl ? (
            <li key={c.n} className="cb-card" data-owned="1" title={`${c.name} ${c.num}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.part && c.css ? (
                // Lot 2: a half from the whole source photo: a box twice the tile wide, offset to its side. Lot 7: a photo in 3 cards, a box three tiles wide.
                <span className="cb-pair" data-part={c.part} style={{ left: c.part === 1 ? 0 : `-${(c.part - 1) * 100}%`, ...(c.parts === 3 ? { width: '300%' } : {}) }}>
                  <img src={c.photoUrl} alt={`${c.name}, card ${c.num}, ${partWord(c)}`} loading="lazy" width={168} height={130} style={{ objectPosition: `${c.focalX}% ${c.focalY}%` }} />
                </span>
              ) : (
                <img src={c.photoUrl} alt={`${c.name}, card ${c.num}${c.part ? `, ${partWord(c)}` : ''}`} loading="lazy" width={84} height={130} style={{ objectPosition: `${c.focalX}% ${c.focalY}%` }} />
              )}
            </li>
          ) : (
            <li key={c.n} className="cb-card is-missing" data-owned="0"><span>{c.num}{c.part ? ` · ${partLabel(c)}` : ''}</span></li>
          );
        })}
      </ul>
    </>
  );
}
