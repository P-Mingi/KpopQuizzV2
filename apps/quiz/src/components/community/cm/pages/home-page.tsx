// COMMUNITY-1, lane C (CMC). CommunityHome of kpopquiz.org (S02) and OtakuQuiz (S03): the shared page body, imported by the kpop route and
// its anime twin (rule 18, props and the site's copy only). Server component, ISR (revalidate = 30 on the route): the public parts only;
// "Your spaces" and every Join state come from the viewer island. Each block fails on its own: a failed read says so, never "empty".
// kpop keeps the daily debate panel and the labelled Team strip of today's page (S02); the anime page has no war strip or Team strip.

import Link from 'next/link';

import { DebatePanel } from '@/components/community/ux-v1/debate-panel';
import { P8ViewerProvider } from '@/components/community/ux-v1/viewer';
import { UxPage } from '@/components/ux-v1/page';
import { UxButton } from '@/components/ux-v1/button';
import { safeFetch } from '@/lib/error-handling';
import { crossHref } from '@/lib/community/site';
import { spaceLabelOf } from '@/lib/community/space-label';
import { readBoard, readEvents, readRequests, readSpaces } from '@/lib/community/server/reads';
import { getTodayDebate } from '@/lib/ux-v1/p8/rail';
import { utcDate } from '@/lib/ux-v1/p8/format';

import { EventCard, cancelInfo, eventRoomHref } from '../events/event-card';
import { copyFor, SPACES_ERROR } from '../copy';
import { SpaceCard } from '../home/space-card';
import { BanNote } from '../home/ban-note';
import { YourSpaces } from '../home/your-spaces';
import { PostCardView } from '../board/post-card';
import { RequestRow } from '../requests/request-row';
import { LoadError } from '../ui';
import { CmViewerProvider } from '../viewer';

import type { CmPostCard, CmSpaceView } from '@/lib/community/contract.types';
import type { SiteId } from '@/lib/site/types';

type Site = Extract<SiteId, 'kpop' | 'anime'>;

async function featuredOf(spaces: CmSpaceView[]): Promise<Array<{ post: CmPostCard; space: CmSpaceView }>> {
  const open = spaces.filter((s) => s.status === 'open' || s.status === 'resting').slice(0, 8);
  const boards = await Promise.all(open.map(async (s) => ({ s, b: await readBoard({ space: s.id, sort: 'new', window: 'week', flair: null, q: null, cursor: null }) })));
  return boards
    .flatMap(({ s, b }) => (b?.posts ?? []).filter((p) => p.featured && p.status === 'visible').map((post) => ({ post, space: s })))
    .sort((a, b) => Date.parse(b.post.created_at) - Date.parse(a.post.created_at))
    .slice(0, 3);
}

export async function CommunityHomePage({ site, team }: { site: Site; team?: React.ReactNode }): Promise<React.ReactElement> {
  const copy = copyFor(site);
  const nowMs = Date.now();
  const [spaces, events, requests, hubSpaces, debate] = await Promise.all([
    readSpaces(site),
    readEvents({ site }),
    readRequests(site),
    readSpaces('hub'),
    site === 'kpop' ? safeFetch(getTodayDebate(utcDate(nowMs)), null, '[cm] today debate') : Promise.resolve(null),
  ]);
  const visible = (spaces ?? []).filter((s) => s.status === 'open' || s.status === 'resting');
  const lounge = visible.find((s) => s.kind === 'lounge') ?? null;
  const featured = spaces ? await featuredOf(spaces) : [];
  const daily = lounge ? (await readBoard({ space: lounge.id, sort: 'new', window: 'week', flair: 'Daily thread', q: null, cursor: null }))?.posts.find((p) => p.flair === 'Daily thread' && p.author_kind === 'system') ?? null : null;
  const askRows = (requests?.rows ?? []).filter((r) => r.status === 'none' || r.status === 'planned' || r.status === 'resting').sort((a, b) => b.votes - a.votes).slice(0, 3);
  const hubLounge = (hubSpaces ?? []).find((s) => s.kind === 'lounge' && s.status === 'open') ?? null;
  const onlyLounge = visible.length > 0 && visible.every((s) => s.kind === 'lounge');
  const loungePath = '/community/lounge';

  return (
    <UxPage width="wide" className="p8-page cm-page">
      <P8ViewerProvider>
        <CmViewerProvider>
          <header>
            <h1 className="cm-h1">Community</h1>
            <p className="cm-lead">{copy.lead}</p>
            <div className="cm-row-wrap" style={{ marginTop: 12 }}>
              <Link className="cm-link-btn" href="/community/rules">Rules</Link>
              <Link className="cm-link-btn" href="/community/requests">{copy.askForSpace}</Link>
            </div>
          </header>
          <div className="cm-cols" style={{ marginTop: 8 }}>
            <div>
              <BanNote spaceId={null} />
              <YourSpaces site={site} loungeName={copy.loungeName} loungePath={loungePath} labels={Object.fromEntries((spaces ?? []).map((x) => [x.id, spaceLabelOf(x)]))} />
              <section className="cm-section" id="cm-open" aria-labelledby="cm-open-h">
                <h2 id="cm-open-h" className="cm-h2">Open spaces</h2>
                {spaces === null ? <LoadError message={SPACES_ERROR} href="/community" /> : visible.length === 0 ? <p className="cm-muted">No space is open yet. Ask for the first one below.</p> : (
                  <div className="cm-grid-2">{visible.map((s) => <SpaceCard key={s.id} space={s} site={site} nowMs={nowMs} />)}</div>
                )}
                {site === 'anime' && onlyLounge ? <p className="cm-small cm-muted" style={{ marginTop: 12 }}>Only the Anime Lounge is open for now. Series spaces open when fans ask.</p> : null}
              </section>

              {debate || daily ? (
                <section className="cm-section" aria-labelledby="cm-today">
                  <h2 id="cm-today" className="cm-h2">Today</h2>
                  <div className="cm-stack">
                    {debate ? <DebatePanel debate={debate} /> : null}
                    {daily && lounge ? (
                      <Link className="cm-card" href={`/community/${lounge.slug}/p/${daily.id}-${daily.slug}`}>
                        <span className="cm-meta"><span className="cm-pill">Daily thread {'·'} Automatic</span></span>
                        <span className="cm-h3">{daily.title}</span>
                        <span className="cm-meta">{lounge.name}{daily.comment_count > 0 ? ` · ${daily.comment_count} comments` : ''}{' · tag your answers as spoilers'}</span>
                      </Link>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section className="cm-section" aria-labelledby="cm-featured">
                <h2 id="cm-featured" className="cm-h2">Featured posts</h2>
                {spaces === null ? <LoadError message="We could not load this. Try again." href="/community" /> : featured.length === 0 ? (
                  <div className="cm-empty"><b>No featured posts yet.</b><p>Staff feature the best posts of each space here.</p></div>
                ) : (
                  <ul className="cm-list">{featured.map(({ post, space }) => <PostCardView key={post.id} post={post} spaceSlug={space.slug} nowMs={nowMs} series={null} />)}</ul>
                )}
              </section>

              <section className="cm-section" aria-labelledby="cm-events">
                <h2 id="cm-events" className="cm-h2">Events</h2>
                {events === null ? <LoadError message="We could not load this. Try again." href="/community" /> : events.filter((e) => e.status !== 'done').length === 0 ? (
                  <p className="cm-muted">{site === 'anime' ? 'Episode night: not scheduled. Moderators post it here when one is planned.' : 'No event is scheduled. Moderators post them here.'}</p>
                ) : (
                  <div className="cm-stack">{events.filter((e) => e.status !== 'done').slice(0, 3).map((e) => <EventCard key={e.id} event={e} nowMs={nowMs} context="home" roomHref={eventRoomHref(e, spaces?.find((s) => s.id === e.space_id)?.slug ?? '')} spaceName={spaceLabelOf(spaces?.find((s) => s.id === e.space_id))} hostHandle={(spaces ?? []).find((s) => s.id === e.space_id)?.staff.find((x) => x.author.id === e.created_by)?.author.handle ?? null} cancelledByHandle={(spaces ?? []).find((s) => s.id === e.space_id)?.staff.find((x) => x.author.id === cancelInfo(e).by)?.author.handle ?? null} cancelNote={cancelInfo(e).note} />)}</div>
                )}
              </section>

              {hubLounge ? (
                <section className="cm-section"><Link className="cm-card" href={crossHref(site, 'hub', '/community/lounge')}><span className="cm-h3">Bunnyverse Lounge: one room for every fandom on the network</span></Link></section>
              ) : null}
            </div>
            <aside className="cm-stack" aria-label="More">
              {askRows.length > 0 ? (
                <section aria-labelledby="cm-ask">
                  <h2 id="cm-ask" className="cm-h3" style={{ marginBottom: 8 }}>{site === 'anime' ? 'Ask for a series space' : 'Ask for the next space'}</h2>
                  {askRows.map((r) => <RequestRow key={r.target} row={r} site={site} />)}
                  <Link className="cm-link-btn" href="/community/requests">{copy.seeRequests}</Link>
                </section>
              ) : <UxButton href="/community/requests" variant="ghost" size="sm">{copy.askForSpace}</UxButton>}
              {team}
            </aside>
          </div>
        </CmViewerProvider>
      </P8ViewerProvider>
    </UxPage>
  );
}
