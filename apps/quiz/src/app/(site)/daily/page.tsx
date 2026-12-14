import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Icon } from '@/components/ux-v1/icon';
import { UxPage } from '@/components/ux-v1/page';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { parseFrom } from '@/lib/analytics';
import { DAILY_HUB_DESCRIPTION, DAILY_HUB_H1, DAILY_HUB_TITLE, dailyHubAnswer, dailyHubOn } from '@/lib/daily-hub';
import { addDays } from '@/lib/daily-rest';
import { getQuizOfDate, getQuizOfTheDay } from '@/lib/db/queries/quizzes';
import { safeFetch } from '@/lib/error-handling';
import { formatDay } from '@/lib/format';
import { quizEndBridge } from '@/lib/passerelles/quiz-end';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { jsonLdString } from '@/lib/seo/json-ld';
import { SITE } from '@/lib/site/registry';

import { DailyHubStatus } from './daily-hub-status';

import type { Metadata } from 'next';

// Audit 01 P2-9: the daily hub. DAILY_HUB off (default): /daily redirects to today's quiz as it always did (the redirect itself now
// lives at /daily/play, and the `from` of the link is forwarded). On: a page with the three dailies, their played states (a client island),
// the streak, the countdown and the last 7 quizzes of the day. Dynamic by nature (the redirect), never cached with a stale day.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  if (!dailyHubOn()) return {};
  return {
    title: DAILY_HUB_TITLE,
    description: DAILY_HUB_DESCRIPTION,
    alternates: { canonical: '/daily' },
    openGraph: { title: `${DAILY_HUB_TITLE} | ${SITE.brand.name}`, description: DAILY_HUB_DESCRIPTION, url: `${SITE.url}/daily`, siteName: SITE.brand.name, type: 'website', images: [DEFAULT_OG_IMAGE] },
  };
}

export default async function DailyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<React.ReactElement> {
  const sp = await searchParams;
  if (!dailyHubOn()) {
    const qotd = await safeFetch(getQuizOfTheDay(), null, '[daily] getQuizOfTheDay');
    const from = parseFrom(`?from=${typeof sp['from'] === 'string' ? sp['from'] : ''}`);
    redirect(qotd ? `/q/${qotd.slug}?daily=quiz${from === 'direct' ? '' : `&from=${from}`}` : '/quizzes');
  }

  const date = new Date().toISOString().slice(0, 10);
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, -(i + 1)));
  const [qotd, past] = await Promise.all([
    safeFetch(getQuizOfTheDay(), null, '[daily] getQuizOfTheDay'),
    Promise.all(days.map((d) => safeFetch(getQuizOfDate(d), null, '[daily] getQuizOfDate'))),
  ]);
  const last7 = past.map((p, i) => (p ? { date: days[i]!, ...p } : null)).filter((x): x is { date: string; slug: string; title: string } => x !== null && x.slug !== qotd?.slug);
  const bridge = quizEndBridge();

  return (
    // KQ-FIX-1 P9: dressed with the ux-v1 kit only (ux-page ux-wrap, SectionHeader, ux-row); the words, the title and the meta are unchanged.
    <UxPage width="wide" className="daily-hub">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE.url },
          { '@type': 'ListItem', position: 2, name: 'Daily', item: `${SITE.url}/daily` },
        ],
      }) }} />
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Daily' }]} />
      <header className="ux-ph">
        <h1>{DAILY_HUB_H1}</h1>
        <p>{dailyHubAnswer({ date, questions: qotd?.question_count ?? null })}</p>
        <DailyHubStatus />
      </header>

      <section className="ux-sec" aria-labelledby="dh-games">
        <SectionHeader id="dh-games" icon="cal" title="Today's daily games" />
        <ul className="ux-rows">
          {qotd ? <li><Link className="ux-row" href="/daily/play?from=hub"><span className="ux-row-grow"><span className="ux-rt">Daily quiz: {qotd.title}</span></span><Icon name="right" /></Link></li> : null}
          {SITE.features.dailyBlindTest ? <li><Link className="ux-row" href="/blindtest?daily=true&from=hub"><span className="ux-row-grow"><span className="ux-rt">Daily blindtest</span></span><Icon name="right" /></Link></li> : null}
          {bridge?.kind === 'kpopdle' ? <li><a className="ux-row" href={bridge.href}><span className="ux-row-grow"><span className="ux-rt">Kpopdle</span></span><Icon name="right" /></a></li> : null}
        </ul>
      </section>

      {last7.length >= 3 ? (
        <section className="ux-sec" aria-labelledby="dh-past">
          <SectionHeader id="dh-past" icon="clock" title="Daily quizzes of the last 7 days" sub="Play one you missed. It does not count for your streak." />
          <ul className="ux-rows">
            {last7.map((p) => (
              <li key={p.date}>
                <Link className="ux-row" href={`/q/${p.slug}`}>
                  <span className="ux-row-grow"><span className="ux-rt">{p.title}</span></span>
                  <span className="ux-row-end"><time dateTime={p.date}>{formatDay(p.date)}</time> (UTC)</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="ux-sec"><Link href="/kpop-games">K-pop games</Link> · <Link href="/quizzes">All K-pop quizzes</Link></p>
    </UxPage>
  );
}
