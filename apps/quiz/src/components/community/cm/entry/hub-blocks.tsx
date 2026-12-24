// COMMUNITY-1, lane C (CMC). On a group hub (/{group}-quiz) and an anime series page (board S35 crop 3, plan 3.3 and 10): the "Fan space" card
// (name, real member count from 10, "Open") or the request card with the real votes (the plan's sentence under 5), and the "From the fans"
// block: the group's featured posts, at most 3, server-rendered (the contextual inbound links a new indexable page type needs).
// Server component; the caller renders it only with NET_COMMUNITY on, so with it off the hub is today's.

import { CmLink } from '@/components/community/cm/doc-link';

import { REQUEST_FLOOR_TEXT, requestShowsMeters } from '@/lib/community/floors';
import { communityEntry } from '@/lib/community/server/entry';
import { readBoard, readSpace } from '@/lib/community/server/reads';
import { postPath } from '@/lib/community/slugs';

import { VoteButton } from '../requests/vote-button';
import { SpaceInitials } from '../ui';
import { CmViewerProvider } from '../viewer';

import type { SiteId } from '@/lib/site/types';

/** "a BLACKPINK space", "an ATEEZ space" (board S35 crops 3 and 7). */
export function askArticle(name: string): string {
  return /^(?!one\b|uni|use|eu)[aeiou]/i.test(name.trim()) ? 'an' : 'a';
}

export async function CommunityHubBlocks({ site, groupSlug, groupName }: { site: SiteId; groupSlug: string; groupName: string }): Promise<React.ReactElement | null> {
  const entry = await communityEntry(site, groupSlug, groupName);
  if (!entry) return null;
  const own = !entry.space.lounge;
  const fans = own ? await featuredFans(site, groupSlug) : [];
  return (
    <>
      <section className="p3-side-sec" aria-labelledby="cm-hub-space" data-testid="hub-fan-space">
        <h2 className="ux-h2" id="cm-hub-space" style={{ fontSize: 17 }}>{own ? 'Fan space' : `${groupName} fans`}</h2>
        {own ? (
          <CmLink className="cm-card" href={`/community/${entry.space.slug}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <SpaceInitials space={{ name: entry.space.name, kind: 'fandom', color: null, text_color: null }} size={40} />
            <span className="cm-h3">{entry.space.label}<span className="cm-muted" style={{ fontWeight: 400 }}> {'·'} {entry.space.members} {'·'} Open</span></span>
          </CmLink>
        ) : entry.request ? (
          <CmViewerProvider>
            <div className="cm-card">
              <span className="cm-h3">Ask for {askArticle(groupName)} {groupName} space</span>
              <span className="cm-small cm-muted">{requestShowsMeters(entry.request.votes) ? `${entry.request.votes} of ${entry.request.goal} fans asked` : REQUEST_FLOOR_TEXT}</span>
              <div><VoteButton target={entry.request.target} name={groupName} voted={false} /></div>
            </div>
          </CmViewerProvider>
        ) : (
          <CmLink className="cm-card" href={`/community/${entry.space.slug}`}><span className="cm-h3">Talk about {groupName} in the {entry.space.label}</span></CmLink>
        )}
      </section>
      {fans.length > 0 ? (
        <section className="p3-side-sec" aria-labelledby="cm-hub-fans" data-testid="from-the-fans">
          <h2 className="ux-h2" id="cm-hub-fans" style={{ fontSize: 17 }}>From the fans</h2>
          <ul className="cm-list">
            {fans.map((p) => <li key={p.id} style={{ padding: '10px 0' }}><CmLink href={p.href}>{p.title}</CmLink>{p.by ? <span className="cm-small cm-muted"> {'·'} @{p.by}</span> : null}</li>)}
          </ul>
        </section>
      ) : null}
    </>
  );
}

async function featuredFans(site: SiteId, slug: string): Promise<Array<{ id: number; title: string; href: string; by: string | null }>> {
  const found = await readSpace(site, slug);
  if (!found) return [];
  const board = await readBoard({ space: found.space.id, sort: 'new', window: 'week', flair: null, q: null, cursor: null });
  return (board?.posts ?? []).filter((p) => p.featured && p.status === 'visible').slice(0, 3).map((p) => ({ id: p.id, title: p.title, href: postPath(slug, p.id, p.slug), by: p.author?.handle ?? null }));
}
