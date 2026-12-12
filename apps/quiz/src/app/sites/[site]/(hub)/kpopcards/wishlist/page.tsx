// KpopCards: /kpopcards/wishlist, "Looking for": the cards a player wants and the shards to craft them (NET_CARDS_COLLECTOR). A 404 while the flag is off. Closed to search engines.
import { notFound } from 'next/navigation';

import { CollectorWishlistView } from '@/components/cards/collector-wishlist-view';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { robotsFor } from '@/lib/site/indexing';

import type { Metadata } from 'next';

// The flag is read per request: the page cannot be prerendered while it may be off.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Wishlist',
  description: 'KpopCards wishlist: the cards you are looking for and the shards to craft them.',
  robots: robotsFor(false),
};

export default function KpopCardsWishlistPage(): React.ReactElement {
  if (!upgradeFlags().collector) notFound();
  return <CollectorWishlistView />;
}
