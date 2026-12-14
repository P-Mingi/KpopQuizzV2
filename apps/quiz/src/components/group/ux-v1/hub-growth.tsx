import Link from 'next/link';

import { UxButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { WaysTile, WaysTiles } from '@/components/ux-v1/ways-tile';
import { GROUP_GAMES_ID, groupGames, groupGamesAnswer, groupGamesTitle } from '@/lib/games/registry';
import {
  KPOP_GROWTH_WORDS,
  HUB_QUIZZES_ID,
  firstSignals,
  fansPickedTitle,
  hubTemplates,
  thinNudge,
  waysToPlay,
} from '@/lib/ux-v1/p3/growth';
import { getHubGrowth } from '@/lib/ux-v1/p3/growth-data';
import { leadWithFormats } from '@/lib/seo/games-lead';

import type { GrowthWords } from '@/lib/ux-v1/p3/growth';
import type { HubGrowthData } from '@/lib/ux-v1/p3/growth-data';

import { HubFansPickedLoader } from './loader';

interface HubGrowthProps {
  group: { id: number; slug: string; name: string; fandom_name: string | null };
  /** Published quizzes of the group (the hub's own fail-closed count). */
  published: number;
  /** Playable blindtest songs of the group (the hub's own read). */
  songs: number;
  /** The v11 quizzes list, exactly as the v11 hub renders it (null on an empty hub). */
  children: React.ReactNode;
  /** Run O1: the words of another site (HubSlots.growthWords). Absent: today's kpop words, the tree as it was. */
  words?: GrowthWords;
  /** SEO-2B, A6-15 option A, the audit's default pending the owner's choice (lib/seo/games-lead.ts GAMES_FIRST): the "{Group} games" section comes
   *  first, its formats first. Absent: the tree as it was. */
  gamesLead?: boolean;
  /** SEO-2B, A6-09 (GAMES_LEAD without GAMES_FIRST): the section keeps its place and opens with its formats. Absent: the tree as it was. */
  gamesFormatsFirst?: boolean;
  /** UX-1 Q9: the reads below, already made by hub.tsx for its play row (the same call, same arguments). Absent: read here, as before. */
  data?: HubGrowthData;
}

/**
 * The v12 additions of the group hub (SYSTEM.md 5.4, prototype hubGrowth()), in
 * the prototype's order: "Be the first" or the thin hub nudge, Ways to play, the
 * v11 quizzes list (passed through untouched), then "<Fandom> picked", then the
 * "<Group> games" list (SEO Mission 2: every game of the group, linked from /kpop-games).
 *
 * Mounted by hub.tsx only when isUxV12(), in the slot of the v11 quizzes list, so
 * the v11-only tree keeps its exact shape (and its useId values). Server
 * component: every block is in the HTML. Additions only: the H1, intro, FAQ,
 * JSON-LD and every v11 link are hub.tsx's and do not pass through here.
 */
export async function HubGrowth({ group: g, published, songs, children, words = KPOP_GROWTH_WORDS, gamesLead = false, gamesFormatsFirst = false, data }: HubGrowthProps): Promise<React.ReactElement> {
  const d = data ?? await getHubGrowth(g, published, songs);
  const tiles = waysToPlay(d.ways, words);
  const nudge = thinNudge({ slug: g.slug, name: g.name, fandom: g.fandom_name, quizzes: published, plays: d.recentPlays });
  const empty = published <= 0;
  const templates = empty ? hubTemplates(g.slug, words) : [];
  const picked = d.fansPicked;
  // SEO Mission 2 (owner, 2026-10-15): every game of the group, uncapped, the target of the
  // "K-pop games by group" grid of /kpop-games (/<slug>-quiz#games). Two games or more.
  // Run O1: /kpop-games and its per-group list are kpop pages; a site that passes its own words gets none.
  const all = words === KPOP_GROWTH_WORDS ? groupGames(d.ways) : [];
  const games = gamesLead || gamesFormatsFirst ? leadWithFormats(all) : all;

  const gamesSection = games.length >= 2 ? (
    <section className="ux-sec kg-hub" id={GROUP_GAMES_ID} aria-labelledby="kg-hub-h">
      <SectionHeader id="kg-hub-h" title={groupGamesTitle(g.name)} icon="play" />
      <p>{groupGamesAnswer(g.name, games)}</p>
      <ul className="kg-hub-list">
        {games.map((x) => (
          <li key={x.key}>
            <Link href={x.href} prefetch={false}>{x.title}</Link>
            <span>{x.line}</span>
          </li>
        ))}
      </ul>
      <p>Every game for every group: <Link href="/kpop-games" prefetch={false}>K-pop games</Link>.</p>
    </section>
  ) : null;

  const firstEl = empty ? (
    <section className="g8-fcreate" aria-labelledby="g8-first-h" data-testid="hub-first">
      <div>
        <span className="ux-kicker"><Icon name="pen" />Fans create</span>
        <h2 id="g8-first-h">No {g.name} quiz yet. Be the first.</h2>
        <p>The first {g.name} quiz opens this page for every fan who searches for one.</p>
        <ul>
          {firstSignals({ name: g.name, songs, btPlays: d.btPlays }, words).map((s) => (
            <li key={s.text}><Icon name={s.icon} /><span>{s.text}</span></li>
          ))}
        </ul>
        <div className="g8-fcreate-a">
          <UxButton href={`/create?group=${g.slug}`} size="lg" icon="plus">Create the first {g.name} quiz</UxButton>
        </div>
      </div>
      <div className="g8-tpls">
        <p className="g8-tpls-h">Start from a template</p>
        {templates.map((t) => (
          <Link key={t.type} href={t.href} className="g8-tpl" prefetch={false}>
            <span className="g8-tpl-ic"><Icon name={t.icon} /></span>
            <span><b>{t.title}</b><small>{t.sub}</small></span>
          </Link>
        ))}
      </div>
    </section>
  ) : null;
  const nudgeEl = nudge ? (
    <section className="g8-nudge" aria-label={`Make the next ${g.name} quiz`} data-testid="hub-nudge">
      <Icon name="pen" className="g8-nudge-ic" />
      <div className="g8-nudge-t">
        <b>{nudge.title}</b>
        <p>{nudge.body}</p>
      </div>
      <UxButton href={nudge.href}>Create a quiz</UxButton>
    </section>
  ) : null;
  const waysEl = tiles.length > 0 ? (
    <section className="ux-sec g8-ways" aria-labelledby="g8-ways-h" data-testid="hub-ways">
      <SectionHeader id="g8-ways-h" title="Ways to play" icon="play" />
      <WaysTiles>
        {tiles.map((t) => (
          <WaysTile key={t.key} href={t.href} icon={t.icon} title={t.title} isNew={t.isNew} foot={t.foot}>{t.body}</WaysTile>
        ))}
      </WaysTiles>
    </section>
  ) : null;
  const quizzesEl = children ? (
    <div id={HUB_QUIZZES_ID} className="g8-qs">
      {children}
      {d.firstCreator ? (
        <p className="p3-note g8-firstby">
          The first {g.name} quiz was made by <Link href={d.firstCreator.href} prefetch={false}>{d.firstCreator.username}</Link>.
        </p>
      ) : null}
    </div>
  ) : null;
  const pickedEl = picked ? (
    <HubFansPickedLoader
      groupSlug={g.slug}
      groupName={g.name}
      title={fansPickedTitle(g.fandom_name)}
      votes={picked.votes}
      hasMovement={picked.hasMovement}
      songs={picked.songs.map((s) => ({ id: s.id, rank: s.rank, title: s.title, year: s.year, votes: s.votes, movement: s.movement, isNew: s.isNew }))}
    />
  ) : null;

  // A lead hub puts its games first; every other hub keeps the order (and the tree) it had, the games section last.
  return gamesLead
    ? <>{gamesSection}{firstEl}{nudgeEl}{waysEl}{quizzesEl}{pickedEl}</>
    : <>{firstEl}{nudgeEl}{waysEl}{quizzesEl}{pickedEl}{gamesSection}</>;
}
