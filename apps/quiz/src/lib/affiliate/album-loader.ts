// ADS-READY-1, part C: the one thing the group hub imports for the "Get the album" block. With the switches off, or the data file empty for the group,
// nothing else is loaded and the function answers null: the hub renders exactly the tree it renders without this file (byte-identical HTML).
import { affiliateOn, albumLinksFor } from '@/lib/affiliate/affiliate';
import { ALBUM_LINKS, type AlbumLink } from '@/lib/affiliate/album-links';

/** The block of one group, ready to place in the page, or null. `links` is for tests only. Any failure reads as no block, never as a failed page. */
export async function loadAlbumBlock(groupSlug: string, links: readonly AlbumLink[] = ALBUM_LINKS): Promise<React.ReactElement | null> {
  if (!affiliateOn()) return null;
  const mine = albumLinksFor(groupSlug, links);
  if (mine.length === 0) return null;
  try {
    const { AlbumBlock } = await import('@/components/group/ux-v1/album-block');
    return AlbumBlock({ links: mine });
  } catch (err) {
    console.error('[group-hub] album block hidden:', (err as Error)?.message ?? err);
    return null;
  }
}
