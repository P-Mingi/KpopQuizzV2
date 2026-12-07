// The picture of a General K-pop quiz that has no cover of its own. General K-pop is the catch-all category (a real group row, not a fandom:
// lib/ux-v1/p3/model.ts CATCH_ALL_SLUG) and has no group photo. From 2026-11-04 its cards showed the cover a creator uploaded for another quiz
// ("K-pop company quiz - match the group to the label"), the owner's choice then; its licence was never recorded (SEO-2A review R1-G6).
// Owner, 2026-12-07 (SEO-2A answers, point 1): "Retire". The upload is no longer named anywhere in the code: generalKpopFallbackCover answers
// null for every group, so a General K-pop quiz with no cover draws the typographic cover (the group name over a type glyph), like any group
// without a photo. Its readers keep the call and work with null (components/ux-v1/quiz-card.tsx, lib/quiz/quiz-picture.ts for the quiz page,
// lib/ux-v1/p1/home-surprise.ts for Surprise me): a fallback picture comes back here only with a recorded licence (rulebook 0 and 6.5).
// A tiny module on purpose: the card is imported by client lists and must not pull the group model with it.

/** The slug of the General K-pop category group (the same value as CATCH_ALL_SLUG of lib/ux-v1/p3/model.ts, which a test pins). */
export const GENERAL_KPOP_GROUP_SLUG = 'general-kpop';

/** The fallback cover of a quiz of this group: null for every group since the owner's "Retire" of 2026-12-07 (the typographic cover shows). */
export function generalKpopFallbackCover(_groupSlug: string | null | undefined): string | null {
  return null;
}
