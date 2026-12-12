// Bunnyverse Cards, lane B, bridge 2: "BLACKPINK cards", loaded only by lib/cards-bridge/group.ts with NET_CARDS_BRIDGES on. Server component: the
// catalog is public, so the page stays cacheable; the fan's own colour arrives in the grid island.
import { groupCardsSentence, groupCardsTitle, groupCollectionLink } from '@/lib/cards-bridge/copy';
import { readGroupCards, readGroupCollection } from '@/lib/cards-bridge/group';
import { BINDER_PATH, cardsHref, CREDITS_PATH } from '@/lib/cards-bridge/links';

import { CardsGroupLoader } from './cards-group-loader';
import { CARDS_BRIDGE_CSS } from './styles';

export async function cardsGroup(name: string, slug: string): Promise<React.ReactElement | null> {
  // SEO-2 T-02: the binder section is read at the same time as the catalog (it was a second round trip after it).
  const [cards, section] = await Promise.all([readGroupCards(slug), readGroupCollection(slug).catch(() => null)]);
  if (cards.length === 0) return null;
  return (
    // SEO-2 T-01: promo text of a sister site: never the source of a snippet of the hub (data-nosnippet).
    <section className="cb-group" aria-labelledby="cb-group-h" data-testid="cards-group" data-nosnippet>
      <style dangerouslySetInnerHTML={{ __html: CARDS_BRIDGE_CSS }} />
      <h2 id="cb-group-h">{groupCardsTitle(name)}</h2>
      <p>{groupCardsSentence(name)}</p>
      {/* The grid of card codes is an island for signed-in fans that gets only the slug: a guest and a crawler get the sentence above, and neither the HTML nor the Flight payload holds a card code (SEO-2 T-01). */}
      <CardsGroupLoader slug={slug} />
      <div className="cb-links">
        {section ? <a className="ux-lnk" href={cardsHref(`${BINDER_PATH}/${section}`)} rel="nofollow">{groupCollectionLink(name)}</a> : null}
        <a className="ux-lnk" href={cardsHref(BINDER_PATH)}>Open your binder on Bunnyverse</a>
        <a className="ux-lnk" href={cardsHref(CREDITS_PATH)}>Photo credits</a>
      </div>
    </section>
  );
}
