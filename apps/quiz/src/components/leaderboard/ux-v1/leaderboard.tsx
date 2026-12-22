import { UxPage } from '@/components/ux-v1/page';
import { safeFetch } from '@/lib/error-handling';
import { SITE } from '@/lib/site/registry';
import {
  creatorViews, readCreators, readFeeds, readFresh, readPlayers, readQotd, readToday, readWarBoard,
} from '@/lib/ux-v1/p9/data';
import { leaderboardHead } from '@/lib/ux-v1/p9/format';

import { AroundCommunity } from './around';
import { LbTabs, RankedPane } from './islands';
import { CreatorsPane, PlayersPane, WarPane } from './panes';
import { HowPoints } from './points';

import type { CreatorsBoards, PersonRow, WarRow } from '@/lib/ux-v1/p9/data';

// UX v11 /leaderboard (P9; prototype #leaderboard, DESIGN-SPEC 13.5, 16.7, 17.1,
// 17.3): tabs Fandom war / Players / Ranked / Creators, frameless podium, rows with
// the change since last week, your row pinned, How points work. Server component,
// static/ISR (the route keeps revalidate = 300); the per-viewer bits are islands.
//
// SEO lock (brief P9 + COMMON rule 6): title, meta and canonical stay on the route. UX-1 glossary (prototype C,
// owner-accepted SEO deviation): on kpopquiz.org the H1 is "K-pop fandom leaderboard", the phrase of the title already
// live, the intro "See who leads: fandoms, players and creators." and the first tab "Fandoms" (anchor #fandoms, the old
// #fandom-war kept on the same board, lib/ux-v1/p9/format.ts leaderboardHead); the other sites keep "Community" and
// "Fandom war", their owners' words. Every link of the live page is served here too (the boards + "Around the community").

const NO_FEEDS = { happening: [], comments: [], badges: [] };

const HEAD = leaderboardHead(SITE.id === 'kpop');

export async function LeaderboardV11(): Promise<React.ReactElement> {
  const [war, players, creators, today, qotd, feeds, fresh] = await Promise.all([
    // null = the read failed or timed out: the pane says so instead of showing an empty board.
    safeFetch<WarRow[] | null>(readWarBoard(), null, '[ux-leaderboard] war'),
    safeFetch<PersonRow[] | null>(readPlayers(), null, '[ux-leaderboard] players'),
    safeFetch<CreatorsBoards | null>(readCreators(), null, '[ux-leaderboard] creators'),
    safeFetch(readToday(), null, '[ux-leaderboard] today'),
    safeFetch(readQotd(), null, '[ux-leaderboard] qotd'),
    safeFetch(readFeeds(), NO_FEEDS, '[ux-leaderboard] feeds'),
    safeFetch(readFresh(), [], '[ux-leaderboard] fresh'),
  ]);
  const views = creators ? creatorViews(creators) : [];

  return (
    <UxPage width="text" className="p9-lb">
      <header className="ux-ph">
        <h1>{HEAD.h1}</h1>
        <p>{HEAD.intro}</p>
      </header>

      <LbTabs
        panes={[
          {
            id: 'war', label: HEAD.tab, icon: 'flag', hash: HEAD.hash, ...(HEAD.alias ? { alias: HEAD.alias } : {}),
            content: <WarPane rows={war} anchor={HEAD.hash} heading={HEAD.heading} headingShown={HEAD.headingShown} {...(HEAD.alias ? { alias: HEAD.alias } : {})} />,
          },
          { id: 'players', label: 'Players', icon: 'user', hash: 'players', content: <PlayersPane rows={players} /> },
          {
            id: 'ranked',
            label: 'Ranked',
            icon: 'trophy',
            hash: 'ranked',
            content: <div className="p9-board"><h2 className="ux-sr">Ranked, season ladder</h2><RankedPane /></div>,
          },
          { id: 'creators', label: 'Creators', icon: 'pen', hash: 'creators', content: <CreatorsPane boards={creators} views={views} /> },
        ]}
      />

      <HowPoints creatorViews={views} />

      <AroundCommunity data={{ today, qotd, ...feeds, fresh }} />
    </UxPage>
  );
}
