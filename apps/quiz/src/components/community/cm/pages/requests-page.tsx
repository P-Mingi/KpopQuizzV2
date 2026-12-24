// COMMUNITY-1, lane C (CMC). RequestBoard (S23): "Ask for a fan space". Real numbers from `cm_request_board`, the floors applied (under 5 votes
// the plan's sentence), max 3 active votes per site, "I would help moderate" stored with the vote, a resting space shows its reopen goal.
// Hub: the Bunnyverse Lounge row only. OtakuQuiz: series rows (orange, anime thresholds). Guest rows are readable, Vote asks to sign in.

import Link from 'next/link';

import { UxPage } from '@/components/ux-v1/page';
import { readRequests } from '@/lib/community/server/reads';
import { VOTES_PER_FAN } from '@/lib/community/request-goals';

import { RequestSpaceForm } from '../cm7/request-form';
import { copyFor } from '../copy';
import { RequestList } from '../requests/request-list';
import { Crumbs, LoadError } from '../ui';
import { CmViewerProvider } from '../viewer';

import type { SiteId } from '@/lib/site/types';

export async function RequestsPage({ site }: { site: SiteId }): Promise<React.ReactElement> {
  const copy = copyFor(site);
  const data = await readRequests(site);
  const rows = (data?.rows ?? []).filter((r) => (site === 'hub' ? r.target === 'lounge' : r.status !== 'open')).sort((a, b) => b.votes - a.votes);
  return (
    <UxPage width="text" className="cm-page">
      <CmViewerProvider>
        <Crumbs items={[{ label: 'Community', href: '/community' }, { label: 'Requests' }]} />
        <h1 className="cm-h1">{copy.requestsTitle}</h1>
        <p className="cm-lead">{copy.requestsSub}</p>
        {site !== 'hub' ? <div style={{ marginTop: 24 }}><RequestSpaceForm /></div> : null}
        <div className="cm-section" style={{ marginTop: 24 }}>
          {data === null ? <LoadError message="We could not load the requests. Try again." href="/community/requests" /> : rows.length === 0 ? (
            <div className="cm-empty"><b>Nothing to vote for right now.</b><p>Every open space is already in the list on the community home.</p></div>
          ) : (
            <>
              {data.votes_left !== null ? (
                <p className="cm-small cm-muted" role="status" data-testid="votes-left">
                  {data.votes_left === 0 ? `You have 0 votes left. Withdraw one of your ${VOTES_PER_FAN} votes to vote for another space.` : `You have ${data.votes_left} ${data.votes_left === 1 ? 'vote' : 'votes'} left${site === 'anime' ? ' on OtakuQuiz' : ''}.`}
                </p>
              ) : <p className="cm-small cm-muted" role="status" data-testid="votes-left">Sign in to vote for a space.</p>}
              <RequestList rows={rows} site={site} votesLeft={data.votes_left} searchable={site !== 'hub'} listedLine={site === 'anime' ? 'Every series is listed. Votes started at zero.' : 'Every K-pop group is listed. Votes started at zero.'} />
            </>
          )}
        </div>
        <section className="cm-section" aria-labelledby="cm-how">
          <h2 id="cm-how" className="cm-h3">How a space opens</h2>
          <ul>
            <li><b>Votes.</b> {site === 'anime' ? '20 fans ask in 60 days, 7 of them active in the last 14 days.' : '30 fans ask in 60 days, 10 of them active in the last 14 days.'}</li>
            <li><b>Plays.</b> {site === 'anime' ? '300 quiz plays of the series in 90 days.' : '1,000 quiz plays of the group in 90 days.'}</li>
            <li><b>Moderators.</b> 2 trained volunteers, 18 or older, besides the owner.</li>
            <li><b>Room for one more.</b> A new space opens only when the open ones are busy.</li>
          </ul>
          <p className="cm-small"><Link href="/community/apply">Help moderate</Link></p>
        </section>
      </CmViewerProvider>
    </UxPage>
  );
}
