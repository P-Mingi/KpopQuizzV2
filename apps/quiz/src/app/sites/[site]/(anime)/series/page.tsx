// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/groups/page.tsx, rows 2: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
// Lot (e) part 2 (E1a): the list is the anime site's own (lib/anime/directory.ts, every read through forSite), no longer
// the kpop groups.
import Link from 'next/link';

import { alphaKey } from '@/lib/db/queries/group-directory';
import { getSeriesDirectory } from '@/lib/anime/directory';
import { CUT_SERIES_HUBS, GUIDE_SERIES, isClicked } from '@/lib/anime/release/pages';
import { AnimeSeriesFaq, AnimeSeriesStart, readFirstQuizzes } from '@/components/anime/series-index-more';
import { ManhwaTag } from '@/components/anime/manhwa-tag';
import { SeriesArt } from '@/components/anime/series-art';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { safeFetch } from '@/lib/error-handling';
import { formatCount } from '@/lib/utils';
import { UX_V1 } from '@/lib/ux-v1';
import { GroupsIndexV11 } from '@/components/group/ux-v1/groups-index';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { SITE_ID } from '@/lib/site/registry';
import { showPlays } from '@/lib/anime/plays';

import type { Metadata } from 'next';
import type { SeriesDirectoryRow } from '@/lib/anime/directory';

export const revalidate = 3600;

// The root layout already appends the site name to the title, so the suffix must NOT be repeated
// here (it renders doubled otherwise, and check:metadata-dupes catches it).
export const metadata: Metadata = {
  title: 'All anime Series',
  description:
    'Every anime series with quizzes on OtakuQuiz, listed A to Z. Browse the full list and jump straight to a series to play.',
  alternates: { canonical: '/series' },
  openGraph: {
    title: 'All anime Series | OtakuQuiz',
    description: 'Browse every anime series with quizzes, A to Z.',
    url: '/series',
    siteName: 'OtakuQuiz',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
};

function SeriesRow({ row }: { row: SeriesDirectoryRow }): React.ReactElement {
  const { group, quizzes } = row;
  return (
    <li className="gdir-item">
      <Link href={`/${group.slug}-quiz`} className="gdir-card">
        <span className="anime-o2-art-row" aria-hidden="true"><SeriesArt slug={group.slug} title={group.name} size="avatar" /></span>
        <span className="gdir-text">
          <span className="gdir-name">{group.name}</span>
          <span className="gdir-meta anime-c1-quiet anime-o2-art-meta">
            <ManhwaTag type={row.seriesType} />
            {quizzes > 0 ? <>{quizzes} {quizzes === 1 ? 'quiz' : 'quizzes'}</> : null}
            {group.total_plays > 0 && showPlays(group.total_plays) && <>{quizzes > 0 ? ' · ' : ''}{formatCount(group.total_plays)} plays</>}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default async function SeriesDirectoryPage(): Promise<React.ReactElement> {
  // UX v11 index: its loader reads the kpop group list, so it stays kpop's (this page is only ever served by the anime
  // build: the (anime) layout answers 404 elsewhere). The anime list is the one below.
  if (UX_V1 && SITE_ID === 'kpop') return GroupsIndexV11();

  const all = await safeFetch(
    getSeriesDirectory(),
    [] as SeriesDirectoryRow[],
    '[series-directory] getSeriesDirectory',
  );
  // ADSENSE-2 A3: a series with no released quiz is not listed (its page stays, noindex), unless it has Google clicks.
  const rows = CUT_SERIES_HUBS ? all.filter((r) => r.quizzes > 0 || isClicked(`/${r.group.slug}-quiz`)) : all;

  // A to Z. Letters with no series simply do not appear.
  const letters = new Map<string, SeriesDirectoryRow[]>();
  for (const row of rows) {
    const k = alphaKey(row.group.name);
    letters.set(k, [...(letters.get(k) ?? []), row]);
  }
  const letterKeys = [...letters.keys()].sort((a, b) =>
    a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b),
  );
  const firsts = await readFirstQuizzes();
  const guides = rows.filter((r) => r.quizzes > 0 && GUIDE_SERIES.includes(r.group.slug)).length;

  return (
    <div className="gdir">
      <div className="anime-c1-crumbs"><Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'All series' }]} /></div>

      <header className="gdir-head">
        <h1 className="gdir-title">All anime series</h1>
        <p className="gdir-intro">
          {`${rows.every((r) => r.quizzes > 0) ? 'Every series here has at least one quiz. ' : ''}Pick one you know, or start from a quiz that needs no story knowledge.${guides > 0 ? ` ${guides} series have a written guide that tells the premise, where to begin with the anime or the manga, and how far to be before each quiz.` : ''}`}
        </p>
      </header>

      {rows.length === 0 ? (
        // Fail-soft: say the list could not load rather than render an empty page that
        // reads as "this site has no series".
        <p className="gdir-empty">The series list could not be loaded right now.</p>
      ) : (
        <>
          <AnimeSeriesStart rows={firsts} />
          <h2 className="ux-h2" style={{ margin: '32px 0 12px' }}>{`${rows.length} series, A to Z`}</h2>
          <nav className="gdir-jump" aria-label="Jump to letter">
            {letterKeys.map(l => (
              <a key={l} href={`#letter-${l === '#' ? 'other' : l}`} className="gdir-jump-link">
                {l}
              </a>
            ))}
          </nav>

          {letterKeys.map(l => (
            <section key={l} className="gdir-letter-block" aria-labelledby={`letter-${l === '#' ? 'other' : l}`}>
              <h2 id={`letter-${l === '#' ? 'other' : l}`} className="gdir-letter">{l}</h2>
              <ul className="gdir-grid">
                {letters.get(l)!.map(row => <SeriesRow key={row.group.id} row={row} />)}
              </ul>
            </section>
          ))}
          <AnimeSeriesFaq />
        </>
      )}
    </div>
  );
}
