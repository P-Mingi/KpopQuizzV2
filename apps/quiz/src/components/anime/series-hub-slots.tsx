import { SpoilerShieldIsland } from '@/components/spoilers/spoiler-shield';
import { t, VOCAB_VARS } from '@/lib/anime/copy';
import { kindEyebrow, kindName } from '@/lib/anime/manhwa';
import { guideFor } from '@/lib/anime/guides';
import { GUIDES_PUBLISHED_DATE } from '@/lib/anime/guides/published';
import { guideView, keptText } from '@/lib/anime/guides/view';
import { SERIES_TRIVIA_MIN, groupQuizzesByArc, hubEyebrow, hubIntro, openingRows, quizLevels, safeUrl, seriesFaqs, seriesShortTitle, shieldArcs, splitCharacters, storyMap, uniqueFacts, withPortraits, HUB_FACT_LIMIT } from '@/lib/anime/series-model';

import { seriesDailyGame } from '@/lib/passerelles/series';

import { CharacterTiles } from './character-tiles';
import { OpeningsTable } from './openings-table';
import { SeriesGuide } from './series-guide';
import { SeriesFactList } from './series-fact-list';
import { SeriesDailyCard } from './series-daily-card';
import { SeriesFacts } from './series-facts';
import { StoryMap } from './story-map';
import { TitleCard } from './title-card';

import { UxButton } from '@/components/ux-v1/button';
import { UxRow } from '@/components/ux-v1/panel';

import type { HubSlots } from '@/components/group/ux-v1/hub-slots';
import type { GrowthWords } from '@/lib/ux-v1/p3/growth';
import type { TriviaVariant } from '@/app/(site)/[slug]/group-trivia-page';
import type { RelatedSeries, SeriesHub } from '@/lib/anime/series';
import type { OwnerPicture } from '@/lib/anime/entity-images-rules';
import type { QuizCardData } from '@/lib/db/types';
import type { Group } from '@/lib/db/types';

/** A quiz title is longer than a button: it wraps instead of leaving a phone screen. */
const WRAP: React.CSSProperties = { whiteSpace: 'normal', height: 'auto', minHeight: 48, paddingTop: 10, paddingBottom: 10, maxWidth: '100%', textAlign: 'center' };

/** The site the slots are for: its origin and brand name (the page passes SITE.url and SITE.brand.name). */
export interface SlotSite { readonly origin: string; readonly brand: string }

/** The words of the growth blocks of the hub (ways to play, "be the first"), from the vocabulary of the anime site. */
const growthWords = (): GrowthWords => {
  const song = String(VOCAB_VARS.song);
  return { member: String(VOCAB_VARS.member), members: String(VOCAB_VARS.memberPlural), song, songs: `${song}s` };
};

const labels = (): HubSlots['labels'] => ({
  faq: t('hub.faq'),
  community: t('hub.community'),
  communityAll: t('hub.communityAll'),
  related: t('hub.related'),
});

/**
 * The anime blocks of a series hub as the slots of GroupHubV11 (rule 18: one hub component, the anime page fills its
 * slots). A1 header facts in the hero, A7 title card in its photo column, A5 shield and A2 story map above the quizzes,
 * A2 quizzes by arc through `grouping`, A3 characters, A4 openings and the facts first in the lower band, and the
 * series' own FAQ. The HTML is built for the spoiler-free view; the islands refine it from the reader's progress.
 */
export function buildSeriesSlots(hub: SeriesHub, related: readonly RelatedSeries[], site: SlotSite, portraits: Readonly<Record<string, OwnerPicture>> = {}, daily: QuizCardData | null = null): HubSlots {
  const { group, series } = hub;
  const published = hub.quizzes.length;
  const facts = uniqueFacts(hub.trivia);
  const split = splitCharacters(hub.characters, hub.oshiCounts);
  // The owner's portraits go on the characters a reader may see; a locked character never gets one (its name is not in the page either).
  const characters = { open: withPortraits(split.open, portraits), lockedCount: split.lockedCount };
  const dailyGame = seriesDailyGame(group.slug);
  const shield = <SpoilerShieldIsland seriesSlug={group.slug} groupId={group.id} arcs={shieldArcs(hub.arcs)} />;
  const storyMapEl = <StoryMap nodes={storyMap(hub.arcs, hub.quizzes)} />;
  // SEO-2B, B4-03: a series whose official title carries a subtitle opens its H1 with the short title its head uses (rulebook 2.1, one primary phrase), and
  // the H1 tail keeps the full title once; a series with no short title keeps the default H1 of the hub (no slot, the tree as before).
  const short = seriesShortTitle(series);
  const h1 = short !== series.title_en.trim() ? { h1: { main: `${short} Quiz`, tail: `Test How Well You Know ${group.name}` } } : {};
  // Lot C: a series with a written guide opens with the guide's first paragraph and the buttons of its live quizzes, and the guide leads the lower band.
  const guide = guideFor(group.slug);
  const view = guide ? guideView(guide, new Set(hub.quizzes.map((q) => q.slug))) : null;
  // The series' own curated text moves under the guide's title; it follows the same rule as the guide for a quiz that is not live.
  const hidden = guide ? guide.quizzes.filter((q) => !view!.actions.some((a) => q.url.endsWith(`/${a.slug}`))).map((q) => q.title) : [];
  const ownIntro = view && group.seo_intro?.trim() ? keptText(group.seo_intro.trim(), hidden) : null;
  const guided = guide && view ? {
    intro: view.answer.text,
    introSources: view.answer.sources,
    published: GUIDES_PUBLISHED_DATE,
    ...(view.actions.length > 0 ? {
      actions: (
        <>
          {view.actions.map((a, i) => (
            <UxButton key={a.slug} href={`/q/${a.slug}`} size="lg" icon="play" variant={i === 0 ? 'primary' : 'ghost'} style={WRAP}>{a.title}</UxButton>
          ))}
        </>
      ),
    } : {}),
  } : null;
  // ADSENSE-2: a series nobody has posted about offers real next steps in place of an empty community block.
  const first = hub.quizzes[0];
  const more = first ? (
    <section aria-labelledby="anime-more-h">
      <h2 id="anime-more-h" className="ux-h2">{t('hub.more')}</h2>
      <div className="ux-rows">
        <UxRow href={`/q/${first.slug}`} prefetch={false} title={first.title} sub={t('hub.moreFirst')} />
        {view ? <UxRow href={`/${group.slug}-quiz#guide-h`} prefetch={false} title={t('hub.moreGuideTitle', { name: group.name })} sub={t('hub.moreGuide')} /> : null}
        {daily && daily.slug !== first.slug ? <UxRow href={`/q/${daily.slug}`} prefetch={false} title={daily.title} sub={t('hub.moreDaily')} /> : null}
      </div>
    </section>
  ) : null;
  return {
    ...(more ? { emptyCommunity: more } : {}),
    origin: site.origin,
    brand: site.brand,
    crumb: { href: '/series', label: t('hub.crumbSeries') },
    eyebrow: kindEyebrow(series.type, hubEyebrow(published)),
    ...h1,
    intro: hubIntro(group.name, published, group.seo_intro),
    ...guided,
    startLabel: t('hub.start'),
    heroArt: <TitleCard title={group.name} slug={group.slug} />,
    heroFacts: <SeriesFacts series={series} sources={hub.sources} name={group.name} />,
    blindtest: null,
    triviaAvailable: facts.length >= SERIES_TRIVIA_MIN,
    // P5 (CR-025), links 11 and 12: with the hub's dailyGuess on, the card of the series' daily game comes first; off, the same two children as ever.
    beforeQuizzes: dailyGame ? (
      <>
        <SeriesDailyCard game={dailyGame} />
        {shield}
        {storyMapEl}
      </>
    ) : (
      <>
        {shield}
        {storyMapEl}
      </>
    ),
    grouping: {
      seriesSlug: group.slug,
      groupId: group.id,
      sections: groupQuizzesByArc(hub.quizzes, hub.arcs),
      levels: quizLevels(hub.quizzes, hub.arcs),
      labels: { heading: t('hub.quizzesByArc'), safe: t('spoiler.safeForYou'), covers: t('spoiler.covers', { arc: '{arc}' }) },
    },
    main: (
      <>
        {view ? <SeriesGuide view={view} intro={ownIntro} author={`${site.brand} Team`} published={GUIDES_PUBLISHED_DATE} /> : null}
        <CharacterTiles seriesSlug={group.slug} groupId={group.id} name={group.name} open={characters.open} lockedCount={characters.lockedCount} />
        <OpeningsTable name={group.name} rows={openingRows(hub.themes)} />
        <SeriesFactList name={group.name} facts={facts.slice(0, HUB_FACT_LIMIT)} total={facts.length} triviaHref={facts.length >= SERIES_TRIVIA_MIN ? `/${group.slug}-trivia` : null} />
      </>
    ),
    faqs: seriesFaqs(hub, site.brand),
    related: related.map((r) => ({ ...r, name: kindName(r.type, r.name), art: <TitleCard title={r.name} slug={r.slug} variant="mono" /> })),
    growthWords: growthWords(),
    labels: labels(),
  };
}

/** The slots of /anime-mix-quiz: the hub of the whole catalog, no series blocks (A1 to A4 are for a series). */
export function buildMixSlots(group: Group, site: SlotSite): HubSlots {
  return {
    origin: site.origin,
    brand: site.brand,
    crumb: { href: '/series', label: t('hub.crumbSeries') },
    eyebrow: hubEyebrow(group.quiz_count),
    h1: { main: t('mix.h1'), tail: t('mix.tail') },
    intro: t('mix.lede', { brand: site.brand }),
    startLabel: t('hub.start'),
    heroArt: <TitleCard title={group.name} slug={group.slug} />,
    blindtest: null,
    triviaAvailable: false,
    faqs: [],
    related: [],
    growthWords: growthWords(),
    labels: labels(),
  };
}

/** The differences of the trivia page for a series (GroupTriviaPage `variant`): its stored, sourced facts and its words. */
export function buildTriviaVariant(hub: SeriesHub, site: SlotSite): TriviaVariant {
  const name = hub.group.name;
  const facts = uniqueFacts(hub.trivia);
  return {
    facts: facts.map((f) => ({ fact: f.fact, category: f.category, sourceQuizTitle: '', sourceQuizSlug: '', sourceLabel: f.source, sourceUrl: safeUrl(f.source_url) })),
    origin: site.origin,
    brand: site.brand,
    h1: t('trivia.h1', { name }),
    subline: t('trivia.subline', { name, count: facts.length }),
    crumbQuiz: t('trivia.crumbQuiz', { name }),
    crumbTrivia: t('trivia.crumbTrivia', { name }),
    categoryTitles: {
      history: t('trivia.cat.history'),
      members: t('trivia.cat.members'),
      music: t('trivia.cat.music'),
      achievements: t('trivia.cat.achievements'),
      fun: t('trivia.cat.fun'),
    },
    ctaText: t('trivia.cta', { name }),
    ctaLink: t('trivia.play', { name }),
    sourcesTitle: t('trivia.sourcesTitle'),
    logo: <TitleCard title={name} slug={hub.group.slug} />,
    aboutType: 'TVSeries',
  };
}
