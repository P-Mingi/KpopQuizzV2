// SEO-2 A7-10, P1-G2 and R2-01 (owner rule: no idol photo without a verified licence; rulebook 0, 6.5: images only official, CC-licensed with
// visible credit, or our own): the picture a share image of a quiz may carry. The share sheet of the quiz page draws its 1080 x 1920 story card
// from its preview (components/ux-v1/share-sheet.tsx, story-image.ts) and attaches it to More apps, and "Share your score" saves the story of
// components/quiz/ux-v1/story.ts, so the picture is baked into a file that leaves the site. On kpopquiz.org that picture would be the group's
// Wikimedia Commons photo (CC BY or CC BY-SA), and neither story draws a credit line: a CC BY photo needs its attribution on the file, and a card
// drawn over a CC BY-SA photo is an adaptation that must carry the licence. So on kpopquiz.org a share image carries no picture at all (the plain
// gradient, as the which-member story already is: components/personality/quiz.tsx). Never the quiz's own cover (a creator's upload or a
// third-party host) and never General K-pop's fallback cover (another creator's upload), on any site. The page itself still shows the cover (DMCA
// process) and the credited group photo (credited on /credits, CR-021). Another site keeps the photo of its series (P4RunQuiz.groupPhoto).
// No server import, so the client run can use it.

import { SITE_ID } from '@/lib/site/registry';

/** The picture of a quiz's share image: none on kpopquiz.org (R2-01), elsewhere the series' photo, else null (the card's plain gradient). */
export function quizSharePicture(quiz: { readonly groupPhoto: string | null }): string | null {
  if (SITE_ID === 'kpop') return null;
  return quiz.groupPhoto ?? null;
}
