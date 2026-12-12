// ADS-READY-1, part C: the pure part of the "Get the album" block (no React). Group pages of kpopquiz.org only; the anime and hub builds never read it.
// Off by default: NET_AFFILIATE (server) and NEXT_PUBLIC_NET_AFFILIATE (public twin) must both be on, and the data file must hold a link for the group.
import { ALBUM_LINKS, type AlbumLink } from '@/lib/affiliate/album-links';
import { flagOn, SITE_ID } from '@/lib/site/registry';

/** The one sentence beside every link (word for word, owner brief of 2026-12-07). */
export const AFFILIATE_DISCLOSURE = 'Affiliate link: we may earn a commission if you buy.';
/** The rel of every link: paid link, not followed, no opener. */
export const AFFILIATE_REL = 'sponsored nofollow noopener';
/** At most this many links in the one block of a page. */
export const MAX_ALBUM_LINKS = 3;

/** Both switches, kpopquiz.org only. Each variable is written out in full so Next inlines the public one. */
export function affiliateOn(): boolean {
  return SITE_ID === 'kpop' && flagOn(process.env.NET_AFFILIATE) && flagOn(process.env.NEXT_PUBLIC_NET_AFFILIATE);
}

/** A usable entry: a group, a title, a shop and an https address that parses. */
export function isAlbumLink(l: Partial<AlbumLink> | null | undefined): l is AlbumLink {
  if (!l || !l.group?.trim() || !l.title?.trim() || !l.shop?.trim() || !l.url) return false;
  try {
    return new URL(l.url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** The links of one group, valid ones only, in file order, at most MAX_ALBUM_LINKS. */
export function albumLinksFor(groupSlug: string, links: readonly AlbumLink[] = ALBUM_LINKS): AlbumLink[] {
  return links.filter((l) => isAlbumLink(l) && l.group === groupSlug).slice(0, MAX_ALBUM_LINKS);
}
