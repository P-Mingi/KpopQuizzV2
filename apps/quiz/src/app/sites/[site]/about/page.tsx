// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/about/page.tsx, rows 24: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
// SEO-LAUNCH-1, lane C: one page file at the root of app/sites/[site] for both sites (not in the (anime) or (hub) group: one path cannot have two files, as /contact and /terms). It dispatches on
// SITE_ID: anime keeps its page below, hub renders components/hub/about/hub-about.tsx, any other build is a 404.
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { pr } from '@/components/pages/class';
import { HubAbout, hubAboutMetadata } from '@/components/hub/about/hub-about';

import { releasedStats } from '@/lib/anime/released-counts';
import { GUIDE_SERIES } from '@/lib/anime/release/pages';
import { Faq, Rows, Sec, Steps } from '@/components/pages/filled';
import { UxPage } from '@/components/ux-v1/page';
import { editorialHref } from '@/lib/network/links';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { FOUNDER } from '@/lib/seo/org';
import { siteAddress } from '@/lib/site/brand';
import { MAILBOX, SITE, SITE_ID } from '@/lib/site/registry';
import { atLeast, getPublicStatsOrNull } from '@/lib/stats/site-stats';
import type { PublicStats } from '@/lib/stats/site-stats';

import type { Metadata } from 'next';

const animeMetadata: Metadata = {
  title: { absolute: 'About OtakuQuiz' },
  description:
    'Who runs OtakuQuiz, how its anime quizzes are written and sourced, what the Team accounts are, how mistakes get corrected and how to contact us.',
  alternates: {
    canonical: '/about',
    languages: {
      en: '/about',
      'x-default': '/about',
    },
  },
  openGraph: {
    title: 'About OtakuQuiz',
    description: 'A free home for anime quizzes, mini-games, and leaderboards.',
    url: '/about',
    images: [DEFAULT_OG_IMAGE],
  },
};

// The mailbox of the network (the registry), as the contact, terms and privacy pages print it.
const CONTACT_EMAIL = MAILBOX;

// Owner, 2026-10-14: live counts (lib/stats/site-stats.ts), the same as every other page.
// This said "42k+" plays for 73,425, "500+" quizzes for 456, and "3k+ fans every week",
// which nothing measures (removed). Both counts are of released quizzes (lib/anime/released-counts.ts).
type ReleasedStats = Awaited<ReturnType<typeof releasedStats<PublicStats>>>;
function statsOf(s: ReleasedStats): Array<{ num: string; label: string }> {
  if (!s) return [];
  return [
    { num: atLeast(s.quizzes), label: 'Quizzes published' },
    ...(s.groupsWithQuizzes === null ? [] : [{ num: atLeast(s.groupsWithQuizzes), label: 'Series with quizzes' }]),
    { num: String(GUIDE_SERIES.length), label: 'Written series guides' },
  ];
}

const FEATURES = [
  {
    title: 'Four quiz types',
    desc: 'Classic multiple choice, Odd-one-out, True or False, and Guess from Clues.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="m9 10 2 2 4-4" />
      </svg>
    ),
  },
  {
    title: 'Mini-games',
    desc: 'This or That head-to-head matchups, and Name all characters against the clock.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="6" y1="11" x2="10" y2="11" /><line x1="8" y1="9" x2="8" y2="13" />
        <line x1="15" y1="12" x2="15.01" y2="12" /><line x1="18" y1="10" x2="18.01" y2="10" />
        <rect x="2" y="6" width="20" height="12" rx="2" />
      </svg>
    ),
  },
  {
    title: 'Leaderboards',
    desc: 'Score well to climb the weekly and all-time rankings against other fans.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" /><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      </svg>
    ),
  },
  {
    title: 'Create your own',
    desc: 'The team writes quizzes and players can too. Make yours in a couple of minutes.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
];

// ADSENSE: the dated sentence of the answer block; without the counts (a failed read) the block stands without it.
function countSentence(s: ReleasedStats): string {
  if (!s) return '';
  const day = new Date(s.asOf).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const series = s.groupsWithQuizzes === null ? '' : ` across ${atLeast(s.groupsWithQuizzes)} series`;
  return ` As of ${day} it has ${atLeast(s.quizzes)} published quizzes${series}.`;
}

async function AnimeAboutPage(): Promise<React.ReactElement> {
  // ADSENSE: a Team quiz still waiting for its release is in no list, so it is not counted here either.
  const stats = await releasedStats(await getPublicStatsOrNull());
  const STATS = statsOf(stats);
  return (
    <UxPage width="text" className={pr('wrap')}>
      <h1 className="ux-h1">About OtakuQuiz</h1>
      <p className={pr('lead')}>
        {`OtakuQuiz is a free site for anime quizzes, run by ${FOUNDER.name}, its founder. The OtakuQuiz Team and players write the quizzes, `
          + `each signed by its author. Where an answer has an explanation, its source is linked. `
          + `It is not affiliated with any studio or publisher.${countSentence(stats)}`}
      </p>

      {STATS.length > 0 ? (
        <div className={pr('stats')}>
          {STATS.map((s) => <div key={s.label}><b>{s.num}</b><span>{s.label}</span></div>)}
        </div>
      ) : null}

      {/* Owner, 2026-10-14 (SEO Mission 1, trust): who runs the site, how the quizzes are made, where facts come from, and how
          to reach us. The owner chose to appear by his first name and role only. */}
      <Sec title="Who runs it">
        <Rows items={[
          { title: `${FOUNDER.name}, founder`, body: `OtakuQuiz (${siteAddress(SITE)}) is an independent fan site. It is not affiliated with any studio, publisher or rights holder of the series it features.`, href: editorialHref('hub', '/legal'), label: 'Legal notice' },
          { title: 'The Team desks', body: 'Team quizzes are signed OtakuQuiz Team followed by a desk name, such as Shonen action or Sports. A desk is a label for a group of series, not a person, and it never posts in community spaces as a player.', href: '/quizzes', label: 'See who wrote each quiz' },
          { title: 'Players', body: 'Anyone with a free account can write a quiz. It carries their username, so you always know whose questions you are answering.', href: '/create', label: 'Write one' },
        ]} />
      </Sec>

      <Sec title="From a question to your score">
        <Steps four items={[
          { title: 'A quiz is written', body: 'Its author picks the series, the type and the questions, and signs it.' },
          { title: 'Answers can be explained', body: 'An explanation sits under the answers, with a link to the page it comes from.' },
          { title: 'Spoilers stay covered', body: 'On a series page you say how far you have got, and you see what is safe for you.' },
          { title: 'Numbers come from play', body: 'Play counts, scores and averages are recorded results. We never estimate them.' },
        ]} />
      </Sec>

      <Sec title="Sources we use">
        <ul className={pr('chips')}>
          {['Official series sites', 'Verified accounts', 'Wikidata', 'MusicBrainz', 'Wikipedia'].map((x) => <li key={x} className="ux-chip">{x}</li>)}
        </ul>
        <p className={pr('note')}>
          Fan wikis are not sources. The full rules, and the log of corrections with their dates, are in the{' '}
          <Link href="/editorial-policy" className="ux-lnk">editorial policy</Link>.
        </p>
      </Sec>

      <Sec title="Found an error?">
        <Steps items={[
          { title: 'Report it', body: `Use Report this quiz on the quiz page, or write to ${CONTACT_EMAIL}.` },
          { title: 'Repeated reports hide a quiz', body: 'When 5 different signed-in accounts report a quiz, it is hidden until it is reviewed.' },
          { title: 'A fix is logged', body: 'A corrected mistake is written down in the editorial policy with its date.' },
        ]} />
      </Sec>

      <Sec title="Questions">
        <Faq items={[
          { q: 'Do I have to pay or sign up to play?', a: 'No. Playing is free and needs no account. A free account saves your scores and lets you create quizzes.' },
          { q: 'Can I play without a timer?', a: 'Yes. Quizzes give 15 seconds per question, and each quiz page has a button to play without it.' },
          { q: 'How do I send a press question?', a: <>Write to <a href={`mailto:${CONTACT_EMAIL}`} className="ux-lnk">{CONTACT_EMAIL}</a>. One mailbox serves every site of the network.</> },
        ]} />
      </Sec>

      {/* Features */}
      <h2 className="mt-9 mb-3 text-sm font-bold uppercase tracking-wide text-[var(--text-tertiary)] anime-c1-quiet">
        What you can do
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className="flex gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4"
          >
            <span className="shrink-0 grid place-items-center w-9 h-9 rounded-lg bg-[var(--accent-bg)] text-[var(--accent)] anime-c1-link">
              {f.icon}
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{f.title}</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">{f.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* CTA */}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/quizzes" className="btn-primary">Browse quizzes</Link>
        <Link href="/create" className="btn-outline anime-c1-link">Create a quiz</Link>
      </div>

      {/* Cross-link to the FAQ (the /stats page is a kpop page: not on this site) */}
      <p className="mt-8 text-center text-[13px] text-[var(--text-tertiary)] anime-c1-quiet">
        Got a question?{' '}
        <Link href="/faq" className="font-medium text-[var(--accent)] anime-c1-link hover:underline">
          Read the FAQ
        </Link>
        .
      </p>
    </UxPage>
  );
}

export function generateMetadata(): Metadata {
  if (SITE_ID === 'hub') return hubAboutMetadata();
  if (SITE_ID !== 'anime') notFound();
  return animeMetadata;
}

export default async function AboutPage(): Promise<React.ReactElement> {
  if (SITE_ID === 'hub') return <HubAbout />;
  if (SITE_ID !== 'anime') notFound();
  return AnimeAboutPage();
}
