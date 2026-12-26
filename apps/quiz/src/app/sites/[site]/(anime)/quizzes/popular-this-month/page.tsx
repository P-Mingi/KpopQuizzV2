// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/quizzes/popular-this-month/page.tsx, rows 31d: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
import { PopularPage, popularMeta } from '@/components/quiz/popular-page';

// S2 #3: most played in the last 30 days. ISR 1 h.
// COUTS-1: one hour, written here: the page already was made again each hour, because the count it reads was kept for one hour.
export const revalidate = 3600;
export const metadata = popularMeta('month');

export default function PopularThisMonthPage(): React.ReactElement {
  return <PopularPage window="month" />;
}
