// COMMUNITY-1, lane C (CMC). HubCommunityHome (S01, bunnyverse.org/community): both worlds, your spaces everywhere, the Bunnyverse Lounge
// (planned, built but closed until fans ask), featured posts of both worlds, events of both worlds, Rules and Request a space.
// Hub reads use the explicit multi-site scope of the RPCs (p_site null). Every card links to its canonical URL on its own site; a K-pop
// card is a passport jump to kpopquiz.org, an anime card stays on bunnyverse.org (same origin).

import { REGISTRY } from '@/lib/site/registry';
import Link from 'next/link';

import { UxPage } from '@/components/ux-v1/page';
import { cmAnon } from '@/lib/community/server/rpc';
import { readBoard, readRequests } from '@/lib/community/server/reads';
import { REQUEST_FLOOR_TEXT, requestShowsMeters } from '@/lib/community/floors';
import { REQUEST_GOAL } from '@/lib/community/request-goals';
import { spaceLabel } from '@/lib/community/space-label';
import { SITE_LABEL } from '@/lib/community/site';

import { copyFor, SPACES_ERROR } from '../copy';
import { EventCard, cancelInfo } from '../events/event-card';
import { SpaceCard } from '../home/space-card';
import { VoteButton } from '../requests/vote-button';
import { GoalMeter } from '../requests/goal-meter';
import { WorldSwitch } from '../home/world-switch';
import { BanNote } from '../home/ban-note';
import { YourSpaces } from '../home/your-spaces';
import { SpaceInitials, LoadError } from '../ui';
import { CmViewerProvider } from '../viewer';
import { PostCardView } from '../board/post-card';

import type { CmEventOut, CmSpaceView } from '@/lib/community/contract.types';

export async function HubCommunityHome(): Promise<React.ReactElement> {
  const nowMs = Date.now();
  const copy = copyFor('hub');
  let spaces: CmSpaceView[] | null = null;
  let events: CmEventOut[] | null = null;
  try { spaces = (await cmAnon().call('cm_list_spaces', { p_site: null })).spaces; } catch { spaces = null; }
  try { events = (await cmAnon().call('cm_list_events', { p_site: null })).events; } catch { events = null; }
  const requests = await readRequests('hub');
  const shown = (spaces ?? []).filter((s) => s.site_id !== 'hub' && (s.status === 'open' || s.status === 'resting'));
  const loungeRow = (requests?.rows ?? []).find((r) => r.target === 'lounge') ?? null;
  const hubLounge = (spaces ?? []).find((s) => s.site_id === 'hub' && s.kind === 'lounge') ?? null;
  const worlds = [['kpop', `K-pop on ${REGISTRY.kpop.domain}`], ['anime', `Anime on ${REGISTRY.anime.brand.name}`]] as const;
  const boards = await Promise.all(shown.slice(0, 8).map(async (s) => ({ s, b: await readBoard({ space: s.id, sort: 'new', window: 'week', flair: null, q: null, cursor: null }) })));
  const featured = boards.flatMap(({ s, b }) => (b?.posts ?? []).filter((p) => p.featured && p.status === 'visible').map((post) => ({ post, s }))).sort((a, b) => Date.parse(b.post.created_at) - Date.parse(a.post.created_at)).slice(0, 3);
  const upcoming = (events ?? []).filter((e) => e.status === 'scheduled').slice(0, 2);

  return (
    <UxPage width="wide" className="cm-page">
      <CmViewerProvider>
        <header>
          <h1 className="cm-h1">Community</h1>
          <p className="cm-lead">{copy.lead}</p>
        </header>
        <BanNote spaceId={null} />
        <YourSpaces site="hub" loungeName={copy.loungeName} loungePath="/community/lounge" labels={Object.fromEntries((spaces ?? []).map((x) => [x.id, spaceLabel(x)]))} />
        <WorldSwitch>
          <div className="cm-grid-2" style={{ marginTop: 24 }}>
            {worlds.map(([w, label]) => (
              <section key={w} data-world={w} aria-labelledby={`cm-w-${w}`}>
                <h2 id={`cm-w-${w}`} className="cm-h2">{label}</h2>
                {spaces === null ? <LoadError message={SPACES_ERROR} href="/community" /> : (
                  <div className="cm-stack">{shown.filter((s) => s.site_id === w).map((s) => <SpaceCard key={s.id} space={s} site="hub" nowMs={nowMs} showJoin={false} />)}</div>
                )}
              </section>
            ))}
          </div>
        </WorldSwitch>

        {hubLounge || loungeRow ? (
          <section className="cm-section" aria-labelledby="cm-lounge">
            <div className="cm-card">
              <div className="cm-card-head">
                <SpaceInitials space={{ name: 'Bunnyverse Lounge', kind: 'lounge', color: null, text_color: null }} />
                <div><h2 id="cm-lounge" className="cm-h3">Bunnyverse Lounge</h2><div className="cm-meta">{copy.loungeTagline}</div></div>
                <span className="cm-spacer" />
                {hubLounge?.status === 'open' ? <Link className="ux-btn ux-btn-primary ux-btn-sm" href="/community/lounge">Open the Lounge</Link> : <span className="cm-pill">Planned</span>}
              </div>
              {loungeRow && hubLounge?.status !== 'open' ? (
                <>
                  {requestShowsMeters(loungeRow.votes) ? <GoalMeter label={`${loungeRow.votes} of ${REQUEST_GOAL.hub} fans asked`} n={loungeRow.votes} of={REQUEST_GOAL.hub} /> : <p className="cm-small cm-muted" style={{ margin: 0 }}>{REQUEST_FLOOR_TEXT}</p>}
                  <div><VoteButton target="lounge" name="the Bunnyverse Lounge" voted={loungeRow.viewer_voted} /></div>
                </>
              ) : null}
            </div>
          </section>
        ) : null}

        <section className="cm-section" aria-labelledby="cm-feat">
          <h2 id="cm-feat" className="cm-h2">Featured posts from both worlds</h2>
          {featured.length === 0 ? <div className="cm-empty"><b>No featured posts yet.</b><p>Staff feature the best posts of each space here.</p></div> : (
            <ul className="cm-list">{featured.map(({ post, s }) => (
              <li key={post.id}><span className="cm-meta" style={{ padding: '8px 0 0', display: 'flex' }}><span className="cm-pill">{SITE_LABEL[s.site_id].on}</span><span>{spaceLabel(s)}</span></span>
                <ul className="cm-list"><PostCardView post={post} spaceSlug={s.slug} nowMs={nowMs} series={null} sites={{ from: 'hub', to: s.site_id }} /></ul></li>
            ))}</ul>
          )}
        </section>

        {upcoming.length > 0 ? (
          <section className="cm-section" aria-labelledby="cm-ev"><h2 id="cm-ev" className="cm-h2">Coming up</h2>
            <div className="cm-stack">{upcoming.map((e) => <EventCard key={e.id} event={e} nowMs={nowMs} context="hub" siteOn={SITE_LABEL[(spaces ?? []).find((s) => s.id === e.space_id)?.site_id ?? 'hub'].on} hostHandle={(spaces ?? []).find((s) => s.id === e.space_id)?.staff.find((x) => x.author.id === e.created_by)?.author.handle ?? null} cancelledByHandle={(spaces ?? []).find((s) => s.id === e.space_id)?.staff.find((x) => x.author.id === cancelInfo(e).by)?.author.handle ?? null} cancelNote={cancelInfo(e).note} />)}</div></section>
        ) : null}

        <div className="cm-row-wrap" style={{ marginTop: 32 }}>
          <Link className="cm-link-btn" href="/community/rules">Rules</Link>
          <Link className="cm-link-btn" href="/community/requests">Request a space</Link>
        </div>
      </CmViewerProvider>
    </UxPage>
  );
}
