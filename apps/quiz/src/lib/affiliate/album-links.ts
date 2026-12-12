// ADS-READY-1, part C (2026-12-07): the "Get the album" links of the group pages of kpopquiz.org. EMPTY BY DEFAULT: with no entry nothing is rendered.
// The owner fills this file once he has his own affiliate account (he creates it himself; no agent does). One entry is one link; a group page shows the
// entries of its group (at most MAX_ALBUM_LINKS) in ONE block under the quiz list, and only with NET_AFFILIATE and NEXT_PUBLIC_NET_AFFILIATE on.
//   group: the slug of the group page (groups.slug, "twice" for /twice-quiz)
//   title: the album, as the shop calls it (visible text of the link; no lyrics, no logo)
//   shop:  the name of the shop (visible text, "on <shop>")
//   url:   the full affiliate link, https only
// An entry that does not pass isAlbumLink (no https, no group, no title) is skipped, so a typo never renders a broken link.

export interface AlbumLink {
  readonly group: string;
  readonly title: string;
  readonly shop: string;
  readonly url: string;
}

export const ALBUM_LINKS: readonly AlbumLink[] = [];
