// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/daily/route.ts, row 13. OtakuQuiz has no blind test (owner, 2026-10-26) and the openings
// quiz page does not render yet, so the Opening of the day goes to the series index: no redirect to a 404.
// BV2-b (2026-12-14, AdSense "low value content"): the redirect is permanent (308), so search engines drop this URL for /series instead of
// keeping an indexable temporary redirect. It is one URL to its closest page, and it is in no sitemap (rulebook 9.4 and 9.6).
import { permanentRedirect } from 'next/navigation';

export default function OpeningOfTheDay(): never {
  permanentRedirect('/series');
}
