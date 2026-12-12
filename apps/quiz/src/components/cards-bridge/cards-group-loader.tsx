'use client';

// SEO-2 T-01: the island of a group page. It receives only the slug: the card list (codes, names, photos) is asked after hydration, and only
// for a signed-in fan, so neither the guest HTML nor the Flight payload of a hub carries a card code.
import { useEffect, useState } from 'react';

import { withBasePath } from '@/lib/site/base-path';

import { CardsGroupGrid } from './cards-group-grid';
import { useCardsMe } from './use-cards-me';

import type { GroupCard } from '@/lib/cards-bridge/group';

export function CardsGroupLoader({ slug }: { slug: string }): React.ReactElement {
  const me = useCardsMe(true);
  const [cards, setCards] = useState<GroupCard[] | null>(null);
  const signedIn = me?.signedIn === true;
  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    fetch(withBasePath(`/api/cards-bridge/group?slug=${encodeURIComponent(slug)}`), { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<{ cards?: GroupCard[] }>) : null))
      .then((j) => { if (live && j?.cards) setCards(j.cards); })
      .catch(() => { /* the grid simply stays hidden */ });
    return () => { live = false; };
  }, [signedIn, slug]);
  if (!cards || !me) return <></>;
  return <CardsGroupGrid cards={cards} me={me} />;
}
