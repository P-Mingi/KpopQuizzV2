// Group photos for the v11 UI (DESIGN-SPEC 16.8, 17.3), keyed by groups.slug. A group without a photo gets the typographic cover.
// SEO-2 A7-04 (owner rule: no idol photo without a verified licence; rulebook 0 and 6.5): a group photo is shown only when it is the group's
// Wikimedia Commons file, credited in group-photo-credits.ts and stored in Supabase Storage (owner request 2026-10-06; CARDS-AMEND-1 point 2).
// The site's own files of public/idols had no recorded source or licence: they are listed below for the owner's review
// (docs/o1/reports/SEO2/unverified-photos.md) and were never served by groupPhotoUrl; the owner deleted the folder on 2026-12-07 (SEO-2A answers
// point 3, option A). Those groups draw the typographic cover until a Commons photo is reviewed and credited.

import { GROUP_PHOTO_CREDITS } from './group-photo-credits';

/** The bundled file of public/idols each group had before SEO-2 A7-04 (source not recorded; folder deleted 2026-12-07). Listed for the owner's review, never returned as a photo. */
export const UNRECORDED_GROUP_PHOTO_FILES: Readonly<Record<string, string>> = {
  'g-i-dle': '(G)I-DLE.jpg',
  '2ne1': '2NE1.jpg',
  '2pm': '2PM.jpg',
  aespa: 'Aespa.jpg',
  ateez: 'ATEEZ.jpg',
  babymonster: 'BABYMONSTER.jpg',
  bigbang: 'BIGBANG.jpg',
  blackpink: 'BLACKPINK.jpg',
  boynextdoor: 'BOYNEXTDOOR.jpg',
  bts: 'BTS.jpg',
  enhypen: 'ENHYPEN.jpg',
  exo: 'EXO.jpg',
  fx: 'f(x).jpg',
  'girls-generation': "Girls' Generation.jpg",
  got7: 'GOT7.jpg',
  itzy: 'ITZY.jpg',
  ive: 'IVE.jpg',
  kep1er: 'Kep1er.jpg',
  'le-sserafim': 'LE SSERAFIM.jpg',
  mamamoo: 'MAMAMOO.jpg',
  'nct-127': 'NCT 127.jpg',
  'nct-dream': 'NCT Dream.jpg',
  newjeans: 'NewJeans.jpg',
  nmixx: 'NMIXX.jpg',
  'red-velvet': 'Red Velvet.jpg',
  riize: 'RIIZE.jpg',
  seventeen: 'SEVENTEEN.jpg',
  shinee: 'SHINee.jpg',
  'stray-kids': 'Stray Kids.jpg',
  treasure: 'TREASURE.jpg',
  twice: 'TWICE.jpg',
  txt: 'TXT.jpg',
  'wonder-girls': 'Wonder Girls.jpg',
};

/**
 * Run O1, lane O2: the series art of a build whose site is not kpop (a picture drawn from the slug, in place of a photo or
 * initials). The art is anime-only code, so no shared component imports it: a shared component reads it from this slot, empty
 * on kpop for every build and for ever (nothing on kpop sets it), and the anime-only components/anime/register-art.tsx fills it
 * (the anime layout imports it and mounts components/anime/art-registry.tsx, so the server and the client graphs both fill it
 * before the first component of the site renders). The kpop client graph and its chunks stay what they were before the art
 * (e2e/o1/O2/kpop-chunk-count.sh).
 */
export const SERIES_ART: {
  /** A square picture of a series for a row, a rail, a chip or a thumb (the monogram of its title on the colour of its slug). */
  avatar: ((slug: string, title: string) => React.ReactElement) | null;
  /** Dresses the element UxQuizCard drew for a quiz with the art of its series, when the card has no picture of its own. */
  dress: ((card: React.ReactElement, quiz: { group_slug: string; group_name: string; quiz_type: string }) => React.ReactElement) | null;
} = { avatar: null, dress: null };

/** Public URL of a group's photo, or null: the group's credited Commons photo in Supabase Storage (group-photo-credits.ts), else null
 *  (the typographic cover). Never a file of public/idols (SEO-2 A7-04: their source is not recorded). */
export function groupPhotoUrl(groupSlug: string | null | undefined): string | null {
  if (!groupSlug) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base && GROUP_PHOTO_CREDITS[groupSlug] ? `${base}/storage/v1/object/public/images/group-photos/${groupSlug}.jpg` : null;
}

/** The slugs whose bundled file of public/idols is not served (SEO-2 A7-04; for tests and the owner's list). */
export const UNRECORDED_GROUP_PHOTO_SLUGS: readonly string[] = Object.keys(UNRECORDED_GROUP_PHOTO_FILES);

// Crop variety so the same group photo never looks identical twice in one row
// (16.8): a stable hash of the title picks one of four focal points (prototype posFor).
const FOCAL = ['center 22%', '28% 30%', '72% 28%', 'center 38%'] as const;
export function photoFocal(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return FOCAL[h % FOCAL.length] ?? 'center 25%';
}
