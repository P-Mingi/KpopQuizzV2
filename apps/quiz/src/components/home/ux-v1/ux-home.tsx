import { IntentLink } from '@/components/ux-v1/intent-link';

import { ActivityTicker } from '@/components/home/activity-ticker';
import { Icon } from '@/components/ux-v1/icon';
import { UxPage } from '@/components/ux-v1/page';
import { UxQuizCard, UxQuizGrid } from '@/components/ux-v1/quiz-card';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { GENERATIONS_HUB_PATH } from '@/lib/generations/generations';
import { SERIES_ART } from '@/lib/ux-v1/a0/group-photos';
import { getHomeBand, getHomeCommunity, getHomeGroups, getHomeLists, getHomeQotd } from '@/lib/ux-v1/p1/home-data';
import { IS_KPOP, titleCase } from '@/lib/site/genre';
import { SITE } from '@/lib/site/registry';
import { loadAnimeDailyHome } from '@/lib/ux-v1/p1/anime-daily-home';
import { loadCardsHome } from '@/lib/cards-bridge/home';
import { isKoreanCourseOn } from '@/lib/learn/korean/flag';
import { loadKpopdleHome, loadKpopdleToday } from '@/lib/ux-v1/p1/kpopdle-home';
import { RenderHealth, settleRender } from '@/lib/ux-v1/p1/render-health';

import { CommunityRows } from './community-rows';
import { GroupsRail } from './groups-rail';
import { KpopHomeHeader } from './home-header-kpop';
import { BlindtestBand, ContinuePlaying, GroupCorner, HomeHeader } from './islands';
import { HomeGroups } from './home-groups';
import { QotdRow } from './qotd-row';
import { TodayBlock, todayGames } from './today-block';
import { todayHeadScript } from './today-head-script';
import { BestRows, NewRows } from './quiz-rows';

// The index of the site's topics: the groups of kpop, the series of anime (the registry vocabulary names them).
const TOPICS_HREF = IS_KPOP ? '/groups' : '/series';

/**
 * UX v11.2 home (P1), rendered by app/(site)/page.tsx when NEXT_PUBLIC_UX_V1 is on.
 * Order (17.11 + 16.7): live ticker, centred header, quiz of the day, continue,
 * groups, trending, all time best | new, blindtest of the day band, community.
 * Server component, static/ISR: every read is public and cached, user state lives
 * in client islands (header greeting, continue, band played state). Each read is
 * fail-soft (safeFetch): a failing read hides its section (min-gate), never the page,
 * and such a render is never kept in the page cache (render-health.ts, C3-003).
 */
export async function UxHome({ head, afterHeader, afterTrending, foot }: {
  head?: React.ReactNode;
  /** SEO-2B (A4-15, A6-07, B4-04): the answer block of the home, at its foot (before the generations link on kpop). Absent: the tree as it was. */
  foot?: React.ReactNode;
  /** A block right under the header, before the quiz of the day: the OtakuQuiz home passes its Surprise me there (TWINS row 1, A8),
   *  the kpopquiz.org home its own (CR-015). */
  afterHeader?: React.ReactNode;
  /** UX-2 F (kpopquiz.org): the Surprise me block, under Trending (a button in its header from 1100 px, "Not sure?" under the rail on a phone). Kpop only. */
  afterTrending?: React.ReactNode;
}): Promise<React.ReactElement> {
  const now = new Date();
  const health = new RenderHealth();
  // SEO-2 T-02: the Kpopdle module (readDay, then the icons) starts with the health reads, not after them. loadKpopdleHome catches its own errors, so a failed health read leaves no unhandled rejection.
  // UX-2 B: on kpopquiz.org the Kpopdle module is the Today block's idol card (its view, not the old card element); the old card stays what OtakuQuiz-era code expects.
  const kpopdlePromise = IS_KPOP ? Promise.resolve(null) : loadKpopdleHome();
  const idolPromise = IS_KPOP ? loadKpopdleToday() : Promise.resolve(null);
  const [qotd, groups, community, band] = await Promise.all([
    health.read('qotd', getHomeQotd(now), null),
    health.read('groups', getHomeGroups(), { groups: [], visibleGroups: 0 }),
    health.read('community', getHomeCommunity(now), { rows: [], verse: null }),
    health.read('band', getHomeBand(now), { date: now.toISOString().slice(0, 10), fans: 0 }),
  ]);
  const lists = await health.read('lists', getHomeLists(qotd ? [qotd.id] : []), { trending: [], best: [], fresh: [] });
  // A render that lost a read is not cached: at runtime it throws (the cached page
  // stays), at build it is kept for 30 s only.
  await settleRender(health);
  // Not a health.read: a Kpopdle that is down hides its module, it never costs the home its cache (CR-018).
  // P5 (CR-025), link 10: on the OtakuQuiz build the same place holds the Daily games module instead (the two loaders are closed on the other site, so each build gets at most one).
  // Owner, 2026-11-23: "Put the daily game and daily quiz side by side". On kpopquiz.org the Kpopdle card sits next to the quiz of the day (p1-today:
  // two columns from 761px, the owner's "same row"; on a phone the quiz of the day is the header chip); the OtakuQuiz Daily games module keeps its place under Continue playing.
  const kpopdle = await kpopdlePromise;
  const idol = await idolPromise;
  const animeDaily = kpopdle || IS_KPOP ? null : await loadAnimeDailyHome();
  const games = todayGames({ qotd, song: SITE.features.dailyBlindTest, kpopdle: idol });
  // Bunnyverse Cards (lane B, NET_CARDS_BRIDGES, off by default): the KpopCards banner rides in the quiz-of-the-day slot, right under it, with a
  // gap above it (owner, 2026-11-23: the banner touched the quiz of the day). Null while off: the row is today's.
  const cardsHome = await loadCardsHome();
  const qotdOnly = qotd ? <QotdRow qotd={qotd} /> : null;
  const today = qotdOnly && kpopdle ? <div className="p1-today">{qotdOnly}{kpopdle}</div> : (qotdOnly ?? kpopdle);
  // UX-2 B: on kpopquiz.org Today is the new block and the KpopCards banner moves down to the foot of the page (a row of its own).
  // The Korean course (kpopquiz.org only, its switch on): one line under Today, one under Continue playing. Off: the tree as it was.
  // The env is read as a literal so that, with the switch off, the build takes neither the course rows nor their CSS.
  const course = (process.env.NEXT_PUBLIC_KOREAN_COURSE === '1' || process.env.NEXT_PUBLIC_KOREAN_COURSE === 'true') && isKoreanCourseOn()
    ? await import('@/components/learn-korean/home-rows')
    : null;
  const corner = IS_KPOP ? <div className="kqh-c-slot"><GroupCorner /></div> : null;
  const qotdRow = IS_KPOP
    ? <TodayBlock qotd={qotd} song={SITE.features.dailyBlindTest} kpopdle={idol} games={games} {...(course ? { below: <course.CourseHomeRow /> } : {})} />
    : cardsHome ? <>{today}<div className="p1-cards">{cardsHome}</div></> : today;

  // The generations hub link of the kpop foot (SEO Mission 2, part C), built once so the answer block can sit right before it.
  const generationsNote = (
    <p className="p1-note p1-gen">
      <IntentLink className="ux-lnk" href={GENERATIONS_HUB_PATH}>Explore K-pop generations<Icon name={IS_KPOP ? 'right' : 'arrow'} size="sm" /></IntentLink>{IS_KPOP ? null : ' Which era each group belongs to, with sources.'}
    </p>
  );

  return (
    <UxPage width="wide" className={IS_KPOP ? 'p1-home kqh-home' : 'p1-home'}>
      {head}
      {IS_KPOP ? <script dangerouslySetInnerHTML={{ __html: todayHeadScript(games) }} /> : null}
      {/* UX-2 section A (kpopquiz.org): the live ticker (HE11) leaves the home, and the header is the new one (home-header-kpop.tsx). OtakuQuiz keeps both as they were. */}
      {IS_KPOP ? (
        <KpopHomeHeader games={games} />
      ) : (
        <>
          {/* Live ticker: the live component, imported as is (its two endpoints). The
              slot keeps its height so the page does not jump when it fills in. */}
          <div className="p1-ticker"><ActivityTicker /></div>
          <HomeHeader {...(qotd ? { daily: { slug: qotd.slug, title: qotd.title } } : {})} />
        </>
      )}

      {/* The quiz of the day. With an afterHeader block, the two share this one place of the tree (a fragment). */}
      {/* Owner, 2026-11-09: Surprise me first, then the quiz of the day, on both sites (the kpop-first order of audit 01 P0-2 is
          undone; on a phone the header's "Today's quiz" chip keeps Play above the fold). The block sits right under the header,
          the place its negative top margin is made for: after the quiz of the day that margin slid it under the card. */}
      {afterHeader ? <>{afterHeader}{qotdRow}</> : qotdRow}

      {/* Every run saved on this device shows here (C2-004), even when its quiz is
          also in a list below: it is the fan's own run, with its resume link. */}
      {/* With the OtakuQuiz Daily games module the two share this one place of the tree, as afterHeader above, so the page data of a home without it keeps its bytes. */}
      {animeDaily ? <><ContinuePlaying />{animeDaily}</> : <ContinuePlaying />}

      {/* UX-2 D (kpopquiz.org): "Your {Group} corner", only for a fan who remembered a group on this device. The slot is empty on the server (state 1: Googlebot sees no corner);
          html[data-kq-group], set by the head script before the first paint, reserves its height so nothing moves when it fills in. */}
      {/* The course line of Continue playing shares this place of the tree: off, no child is added. */}
      {course ? <><course.CourseContinueSlot />{corner}</> : corner}

      {IS_KPOP ? <HomeGroups groups={groups.groups} visibleGroups={groups.visibleGroups} /> : groups.groups.length > 0 ? (
        <section className="ux-sec ux-sec-lg" aria-labelledby="p1-groups-h">
          <SectionHeader
            id="p1-groups-h"
            icon="users"
            title={titleCase(SITE.vocabulary.topicPlural)}
            action={groups.visibleGroups > 0 ? { href: TOPICS_HREF, label: `All ${groups.visibleGroups} ${SITE.vocabulary.topicPlural}` } : { href: TOPICS_HREF, label: `All ${SITE.vocabulary.topicPlural}` }}
          />
          <GroupsRail groups={groups.groups} />
        </section>
      ) : null}

      {lists.trending.length > 0 ? (
        <section className={IS_KPOP ? 'ux-sec ux-sec-lg p1-trend-sec kqh-trend' : 'ux-sec ux-sec-lg p1-trend-sec'} aria-labelledby="p1-trend-h">
          {IS_KPOP ? (
            <div className="kqh-th">
              <h2 id="p1-trend-h"><Icon name="flame" className="ux-si" />Trending this week</h2>
              <IntentLink className="kqh-tall" href="/quizzes/popular-this-week">See all</IntentLink>
            </div>
          ) : <SectionHeader id="p1-trend-h" icon="flame" title="Trending this week" action={{ href: '/quizzes/popular-this-week', label: 'See all' }} />}
          {/* Six cards as the live home (four in view at 1440 as the prototype, the
              rest in the same scrolling row, like the groups rail). v12: eight, in two
              rows of four (styles/ux-v12/home.css). On the anime build (the SERIES_ART slot is
              filled there only) anime-o2-trend gives the series art the 4:3 cover of the kpop
              card (the O2 sheet of the anime site, owner 2026-10-29); kpop renders what it did. */}
          <div className={SERIES_ART.dress ? 'p1-trend anime-o2-trend' : 'p1-trend'}>
            <UxQuizGrid>
              {lists.trending.map((q, i) => (IS_KPOP ? <UxQuizCard key={q.id} quiz={q} rank={i + 1} groupTag /> : <UxQuizCard key={q.id} quiz={q} newFrom={7} />))}
            </UxQuizGrid>
          </div>
          {IS_KPOP && afterTrending ? <div className="kqh-tsur">{afterTrending}</div> : null}
        </section>
      ) : null}

      {/* UX-2 section "All time best" (kpopquiz.org): its own section after Trending, the same card (UxQuizCard) on the same rail, no rank, six on a phone,
          the first four from 1100 px. New quizzes stays where it was (its own two-column row comes with section G). OtakuQuiz keeps the two-column row. */}
      {IS_KPOP ? (
        <>
          {lists.best.length > 0 ? (
            <section className="ux-sec ux-sec-lg p1-trend-sec kqh-trend kqh-best" aria-labelledby="p1-best-h">
              <div className="kqh-th">
                <h2 id="p1-best-h"><Icon name="trophy" className="ux-si" />All time best</h2>
                <IntentLink className="kqh-tall" href="/most-liked">Most liked</IntentLink>
              </div>
              <div className="p1-trend">
                <UxQuizGrid>
                  {lists.best.map((q) => <UxQuizCard key={q.id} quiz={q} groupTag />)}
                </UxQuizGrid>
              </div>
            </section>
          ) : null}
          {/* UX-2 section G: New quizzes on the left, the community and the KpopCards row on the right (two equal columns from 1100 px, one list after the other below). */}
          <section className="ux-sec ux-sec-lg p1-two kqh-two" aria-label="New quizzes and the community">
            {lists.fresh.length > 0 ? (
              <div>
                <SectionHeader id="p1-new-h" icon="star" title="New quizzes" action={{ href: '/new', label: 'See all new' }} />
                <NewRows quizzes={lists.fresh} now={now} />
              </div>
            ) : null}
            {/* Always rendered: besides the rows it carries the Discord row. */}
            <div>
              <SectionHeader id="p1-comm-h" icon="msg" title="From the community" action={{ href: '/community', label: 'Open community' }} />
              <CommunityRows rows={community.rows} verse={community.verse} kpopList />
              {cardsHome ? <div className="kqh-cards">{cardsHome}</div> : null}
            </div>
          </section>
        </>
      ) : lists.best.length > 0 || lists.fresh.length > 0 ? (
        <section className="ux-sec ux-sec-lg p1-two" aria-label="All time best and new quizzes">
          {lists.best.length > 0 ? (
            <div>
              <SectionHeader id="p1-best-h" icon="trophy" title="All time best" action={{ href: '/most-liked', label: 'Most liked' }} />
              <BestRows quizzes={lists.best} />
            </div>
          ) : null}
          {lists.fresh.length > 0 ? (
            <div>
              <SectionHeader id="p1-new-h" icon="star" title="New quizzes" action={{ href: '/new', label: 'See all new' }} />
              <NewRows quizzes={lists.fresh} now={now} />
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Run C1: the daily blindtest band (songs, /blindtest/leaderboard) is a kpop feature; anime has no daily blindtest. */}
      {/* UX-2 B (kpop): the band is folded into the song test card of Today. */}
      {SITE.features.dailyBlindTest && !IS_KPOP ? <BlindtestBand fans={band.fans} date={band.date} /> : null}

      {/* Always rendered: besides the rows it carries the live home's Discord links. */}
      {IS_KPOP ? null : (
        <section className="ux-sec ux-sec-lg" aria-labelledby="p1-comm-h">
          <SectionHeader id="p1-comm-h" icon="msg" title="From the community" action={{ href: '/community', label: 'See all' }} />
          <CommunityRows rows={community.rows} verse={community.verse} />
        </section>
      )}

      {/* SEO Mission 2, part C: the generations hub, linked with its cluster anchor "K-pop generations" (Run O1: a kpop page, so
          kpop only). Owner, 2026-11-09: no longer a muted note under the groups, a real link at the foot of the home, right before the
          footer, in the link colour of "All N groups" (ux-lnk). Always rendered, like the community section above it. */}
      {/* UX-2 H (kpopquiz.org): the answer block and the generations link are one card (P2). */}
      {IS_KPOP ? <div className="kqh-what">{foot}{generationsNote}</div> : (foot ?? null)}
    </UxPage>
  );
}
