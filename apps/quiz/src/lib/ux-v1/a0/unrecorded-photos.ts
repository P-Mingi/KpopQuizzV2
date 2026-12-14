// SEO-2 A7-04 (owner rule: no idol photo without a verified licence; rulebook 0 and 6.5). The files of apps/quiz/public/idols (group photos and
// member photos) had no recorded source or licence (docs/o1/reports/SEO2/unverified-photos.md); the owner deleted the folder on 2026-12-07
// (SEO-2A answers point 3, option A). PHOTOS-BACK (owner, 2026-12-12) put the 33 group files back, drawn by groupPhotoUrl of ./group-photos.ts
// and by nothing else; the member photos stay out, so a path a database row names is still read as no picture here.
// Database rows may still name the paths until the owner's clean-up after the merge (docs/seo/OWNER-SEO-2.md): the rosters of the Name them
// all games (games.content.members[].photo_url, drawn by the hub's member tiles) and the options of a few seeded image quizzes
// (quizzes.questions, drawn by the player) test the path here and draw the monogram or the text, never a broken picture; idols.photo_url (the
// Verse member pages, admins only while VERSE_PUBLIC is off) is cleared by the launch SQL L43-seo2. No import, so a client island can use it.

/** The folder of the bundled photos whose source was not recorded, as the site serves it (the 33 group files only since 2026-12-12; rows may still name a member file). */
export const UNRECORDED_PHOTO_DIR = '/idols/';

/** True when `src` is a file of public/idols: a site path ("/idols/BTS.jpg", or under the anime base path, "/anime/idols/BTS.jpg"), encoded or not, or the same path on any host (fail closed). */
export function isUnrecordedPhoto(src: string | null | undefined): boolean {
  if (typeof src !== 'string' || src.trim() === '') return false;
  let path: string;
  try {
    path = new URL(src.trim(), 'http://local.invalid').pathname;
  } catch {
    return false;
  }
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // a malformed escape: test the raw path
  }
  const at = /^(?:\/anime)?\/idols\//i;
  return at.test(path) || at.test(decoded);
}

/** `src`, or null when it is a file of public/idols (the caller then draws its typographic fallback). */
export function recordedPhotoOrNull(src: string | null | undefined): string | null {
  if (typeof src !== 'string' || src === '') return null;
  return isUnrecordedPhoto(src) ? null : src;
}
