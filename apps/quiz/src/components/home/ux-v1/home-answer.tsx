import Image from 'next/image';

import { withBasePath } from '@/lib/site/base-path';
import { releasedStats } from '@/lib/anime/released-counts';
import { animeHomeAnswer, kpopHomeAnswer } from '@/lib/seo/home-answer';
import { IS_KPOP } from '@/lib/site/genre';
import { SITE } from '@/lib/site/registry';
import { getPublicStatsOrNull } from '@/lib/stats/site-stats';
import { getHomeGroups } from '@/lib/ux-v1/p1/home-data';

/**
 * SEO-2B, A4-15 and A6-07 (kpopquiz.org), B4-04 (OtakuQuiz): the answer block of the home (lib/seo/home-answer.ts), a question heading and
 * a 40 to 60 word paragraph in the server HTML, given to UxHome as its `foot` (the foot of the page: the owner-locked hero does not move).
 * UX-2 H: `mascot` (kpopquiz.org) draws the mascot before the heading, in the card of the page. The numbers are the stats function's quizzes (the head's value) and the rail's directory count; a read that fails leaves them out.
 */
export async function HomeAnswer({ mascot = false }: { mascot?: boolean } = {}): Promise<React.ReactElement> {
  const [stats, groups] = await Promise.all([getPublicStatsOrNull().then(releasedStats), getHomeGroups().catch(() => null)]);
  const base = { brand: SITE.brand.name, quizzes: stats?.quizzes ?? null, topics: groups?.visibleGroups ?? null, asOf: stats?.asOf ?? null };
  // OtakuQuiz names two series of its rail (the famous series first) that have an indexable hub, never one it does not cover.
  const series = (groups?.groups ?? []).filter((g) => g.quizzes >= SITE.seo.minPublishedForIndexableHub).map((g) => g.name).slice(0, 2);
  const text = IS_KPOP ? kpopHomeAnswer(base) : animeHomeAnswer({ ...base, series });
  return (
    <section className="ux-sec ux-sec-lg p1-answer" aria-labelledby="p1-answer-h">
      <h2 id="p1-answer-h" className="ux-h2">{mascot ? <Image src={withBasePath('/mascot/mascot-default.png')} alt="" width={32} height={32} className="kqh-wm" /> : null}{`What is ${SITE.brand.name}?`}</h2>
      <p className="p1-answer-t">{text}</p>
    </section>
  );
}
