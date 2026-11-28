// SEO-2 A7-10 and P1-G2 (owner rule: no idol photo without a verified licence; rulebook 0 and 6.5): the picture a share image of a quiz may
// carry. The share sheet of the quiz page draws its 1080 x 1920 story card from its preview (components/ux-v1/share-sheet.tsx, story-image.ts)
// and attaches it to More apps, so the preview's picture is baked into a file that leaves the site. It is the photo of the quiz's group or
// series (P4RunQuiz.groupPhoto: on kpopquiz.org the credited Commons photo of groupPhotoUrl, else null), never the quiz's own cover (a
// creator's upload or a third-party host) and never General K-pop's fallback cover (another creator's upload). The page itself still shows
// the cover (DMCA process). Pure, no import, so the client run can use it.

/** The picture of a quiz's share image: its group's credited photo, else null (the card's plain gradient). */
export function quizSharePicture(quiz: { readonly groupPhoto: string | null }): string | null {
  return quiz.groupPhoto ?? null;
}
