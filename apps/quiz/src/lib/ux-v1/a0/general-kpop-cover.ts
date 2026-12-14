// The picture of a General K-pop quiz that has no cover of its own. General K-pop is the catch-all category (a real group row, not a fandom:
// lib/ux-v1/p3/model.ts CATCH_ALL_SLUG) and has no group photo. From 2026-11-04 its cards showed the cover a creator uploaded for another quiz
// ("K-pop company quiz - match the group to the label"), the owner's choice then; its licence was never recorded (SEO-2A review R1-G6).
// Owner, 2026-12-07 (SEO-2A answers, point 1): "Retire". PHOTOS-BACK (owner, 2026-12-12: "The pictures of kpopquiz.org disappeared, fix it
// now"): it is back, for the cards, the quiz page and Surprise me (components/ux-v1/quiz-card.tsx, lib/quiz/quiz-picture.ts,
// lib/ux-v1/p1/home-surprise.ts). Its licence is still not recorded: a picture of our own is to replace it. No metadata, no structured data and
// no share image reads it.
// A tiny module on purpose: the card is imported by client lists and must not pull the group model with it.

/** The slug of the General K-pop category group (the same value as CATCH_ALL_SLUG of lib/ux-v1/p3/model.ts, which a test pins). */
export const GENERAL_KPOP_GROUP_SLUG = 'general-kpop';

/** The cover shown for a General K-pop quiz with no cover of its own. A Supabase Storage URL, on a host next/image accepts (next.config.ts). */
export const GENERAL_KPOP_FALLBACK_COVER =
  'https://rdkgouofytwfdpbxbzio.supabase.co/storage/v1/object/public/quiz-images/quiz-images/2026/05/230d8943-2746-4839-b04a-0181541fad1b.jpg';

/** The fallback cover for a quiz of this group, or null: only General K-pop has one. The caller asks only when the quiz shows no cover. */
export function generalKpopFallbackCover(groupSlug: string | null | undefined): string | null {
  return groupSlug === GENERAL_KPOP_GROUP_SLUG ? GENERAL_KPOP_FALLBACK_COVER : null;
}
