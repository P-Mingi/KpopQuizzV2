// Hub, Hot right now (owner decision 2026-10-30): the picture of a quiz that has no cover of its own, as its own site shows it.
// - A K-pop quiz: its group's photo, the one kpopquiz.org shows on that group's pages and on its quiz cards (groupPhotoUrl of
//   lib/ux-v1/a0/group-photos.ts, the same field: the group's credited Commons photo in Supabase Storage, never a file of public/idols,
//   SEO-2 A7-04). No credit is printed beside it (CR-021). kpopquiz.org's /credits lists these photos since SEO-2A; the hub's /credits does
//   not yet (an open point of SEO-2A for the owner, requests/SEO2.md R2-08).
// - An anime quiz: its series' photo as OtakuQuiz shows it (seriesPhotoOf of lib/anime/series-images.ts, the function its series art reads:
//   the owner's upload first, else the bundled free photo, else none). CR-021 (owner decision of 2026-11-02): no credit is printed on any page,
//   whatever the licence (CC BY and CC BY-SA photos are listed on /credits), so a photo is shown whether or not its licence asks for a credit.
// Else null: the row shows the initials of the group on the colour of its site, as before.

import { seriesPhotoOf } from '@/lib/anime/series-images';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';

import type { HomeSite } from './home-types';

/**
 * The photo of the group (K-pop) or the series (anime) of a quiz, or null. For an anime series the owner's pictures must be primed first
 * (primeOwnerSeriesPictures of lib/anime/entity-images-read.ts, as the OtakuQuiz layout does), else only the bundled photo is known.
 */
export function groupPhotoOf(site: HomeSite, groupSlug: string | null | undefined): string | null {
  if (!groupSlug) return null;
  if (site === 'kpop') return groupPhotoUrl(groupSlug);
  return seriesPhotoOf(groupSlug)?.file ?? null;
}
