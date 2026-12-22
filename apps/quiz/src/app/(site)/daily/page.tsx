import Link from 'next/link';
import { redirect } from 'next/navigation';

import { TodayBlock, TodayChangeNote } from '@/components/daily/today-block';
import { todayRows } from '@/components/daily/today-rows';
import { UxPage } from '@/components/ux-v1/page';
import { parseFrom } from '@/lib/analytics';
import { DAILY_HUB_DESCRIPTION, DAILY_HUB_H1, DAILY_HUB_NAME, DAILY_HUB_TITLE, dailyHubAnswer, dailyHubOn, todayQuizStatus } from '@/lib/daily-hub';
import { addDays } from '@/lib/daily-rest';
import { getQuizOfDate, getQuizOfTheDay } from '@/lib/db/queries/quizzes';
import { dleGame } from '@/lib/dle/games';
import { safeFetch } from '@/lib/error-handling';
import { formatDay } from '@/lib/format';
import { DAILY_SONGS } from '@/lib/games/registry';
import { editorialHref } from '@/lib/network/links';
import { hubGameOpen } from '@/lib/passerelles/open';
import { joinSiteUrl } from '@/lib/site/base-path';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { SITE } from '@/lib/site/registry';
import { getHomeQotd } from '@/lib/ux-v1/p1/home-data';
import { jsonLdScript } from '@/lib/verse/jsonld';

import type { Metadata } from 'next';

import '@/styles/kpop/proto-c.css';

// Audit 01 P2-9: the daily hub. DAILY_HUB off (default): /daily redirects to today's quiz as it always did (the redirect itself now
// lives at /daily/play, and the `from` of the link is forwarded). On: the page "Today" of prototype C (UX-1 T7): the eyebrow, the H1, the
// answer block, the Today block (its played states and countdown are a client island), the change note and the last 7 quizzes of the day.
// Dynamic by nature (the redirect), never cached with a stale day.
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
    // The same read as the home (getQuizOfTheDay, then the replay pick), with the real mean time of a run.
    safeFetch(getHomeQotd(), null, '[daily] getHomeQotd'),
    Promise.all(days.map((d) => safeFetch(getQuizOfDate(d), null, '[daily] getQuizOfDate'))),
  ]);
  const last7 = past.map((p, i) => (p ? { date: days[i]!, ...p } : null)).filter((x): x is { date: string; slug: string; title: string } => x !== null && x.slug !== qotd?.slug);
  const kpopdle = hubGameOpen('kpopdle-idol') ? editorialHref('hub', dleGame('kpopdle-idol').path) : null;
  const songs = SITE.features.dailyBlindTest ? DAILY_SONGS : null;
  const rows = todayRows({
    quiz: qotd ? { slug: qotd.slug, title: qotd.title, status: todayQuizStatus(qotd.time, qotd.questionCount) } : null,
    blindTest: songs !== null,
    kpopdleHref: kpopdle,
  });

  return (
    // UX-1 T7: prototype C's /daily, under .kq-c (styles/kpop/proto-c.css). The text column (720) on a computer: the prototype draws the phone only.
    <UxPage width="text" className="daily-hub kq-c kqc-daily">
      {/* One BreadcrumbList (the page served two, "https://kpopquiz.org" and "https://kpopquiz.org/"): the visible trail, with the same labels. */}
      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: joinSiteUrl(SITE.url, '/') },
          { '@type': 'ListItem', position: 2, name: DAILY_HUB_NAME },
        ],
      })}
      <nav className="ux-crumb kqc-crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{DAILY_HUB_NAME}</span>
      </nav>
      <header className="ux-ph">
        <p className="kqc-eyebrow">{DAILY_HUB_NAME}</p>
        <h1>{DAILY_HUB_H1}</h1>
        <p className="kqc-ans">{dailyHubAnswer({ date, questions: qotd?.questionCount ?? null, songs, kpopdle: kpopdle !== null })}</p>
      </header>

      <TodayBlock rows={rows} />
      <TodayChangeNote />

      {last7.length >= 3 ? (
        <section aria-labelledby="dh-past">
          <h2 id="dh-past" className="kqc-seclab">Daily quizzes of the last 7 days</h2>
          <table className="kqc-mini-tbl">
            <thead><tr><th scope="col">Day</th><th scope="col">Quiz</th></tr></thead>
            <tbody>
              {last7.map((p) => (
                <tr key={p.date}>
                  <td><time dateTime={p.date}>{formatDay(p.date)}</time></td>
                  <td><Link href={`/q/${p.slug}`}>{p.title}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <p className="kqc-utc kqc-daily-more"><Link href="/kpop-games">K-pop games</Link> · <Link href="/quizzes">All K-pop quizzes</Link></p>
    </UxPage>
  );
}
