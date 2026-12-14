// COMMUNITY-1, lane C (CMC). SpaceCard (S01, S02, S03): tile, name, fandom name, member count above the floor of 10 ("New space"
// below), the pulse line ("Live now", or "Last message 3 h ago"), a resting card greyed with "Read the posts". Server component; the
// Join button is the client island. Every number goes through lib/community/floors.ts.

import Link from 'next/link';

import { memberLabel, postedTodayLine, pulseLabel } from '@/lib/community/floors';
import { crossHref } from '@/lib/community/site';
import { spaceLabel } from '@/lib/community/space-label';

import { JoinButton } from './join-button';
import { JumpLink } from './jump-link';
import { SpaceInitials } from '../ui';

import type { CmSpaceView } from '@/lib/community/contract.types';
import type { SiteId } from '@/lib/site/types';

/** "Live now" needs 2 different writers in 10 minutes: `recent_writers_10m` of the space row (R-C-4). A row without it (an older fixture) falls back to
 *  the closest honest reading: a message in the last 10 minutes and two posters today. */
export function pulseOf(space: Pick<CmSpaceView, 'posted_today' | 'last_message_at'> & { recent_writers_10m?: number }, nowMs: number): { live: boolean; text: string } | null {
  const recent = space.last_message_at !== null && nowMs - Date.parse(space.last_message_at) <= 10 * 60_000;
  return pulseLabel({ recentWriters: typeof space.recent_writers_10m === 'number' ? space.recent_writers_10m : recent && space.posted_today >= 2 ? 2 : 0, lastMessageAt: space.last_message_at, nowMs });
}

export function SpaceCard({ space, site, nowMs, showJoin = true, landing }: { space: CmSpaceView; site: SiteId; nowMs: number; showJoin?: boolean; landing?: string }): React.ReactElement {
  const resting = space.status === 'resting';
  // The hub opening a K-pop space is a jump to another origin (the passport screen of S01); anime is the same origin, no jump.
  const jump = site === 'hub' && space.site_id === 'kpop';
  const href = crossHref(site, space.site_id, `/community/${space.slug}`);
  const pulse = resting ? null : pulseOf(space, nowMs);
  const today = resting ? null : postedTodayLine(space.posted_today);
  const members = memberLabel(space.member_count);
  const title = space.kind === 'lounge' ? space.name : space.name;
  return (
    <div className={['cm-card', resting ? 'cm-card-rest' : ''].filter(Boolean).join(' ')} data-testid="space-card" data-space={space.slug}>
      <div className="cm-card-head">
        <SpaceInitials space={space} />
        <div style={{ minWidth: 0 }}>
          <div className="cm-h3">{jump ? <JumpLink href={href} style={{ color: 'inherit', textDecoration: 'none' }}>{title}</JumpLink> : <Link href={href} style={{ color: 'inherit', textDecoration: 'none' }}>{title}</Link>}</div>
          <div className="cm-meta">{space.kind === 'lounge' ? (space.tagline ?? null) : space.fandom_name}</div>
        </div>
        <span className="cm-spacer" />
        {resting ? <span className="cm-pill">Resting</span> : space.status === 'planned' ? <span className="cm-pill">Planned</span> : null}
      </div>
      {resting ? (
        <>
          <p className="cm-small" style={{ margin: 0 }}>Read only. Nothing was deleted. It reopens when fans ask again.</p>
          <div className="cm-row-wrap">
            <Link className="ux-btn ux-btn-ghost ux-btn-sm" href={href}>Read the posts</Link>
          </div>
        </>
      ) : (
        <>
          <div className="cm-meta">
            <span>{members}</span>
            {pulse ? <span className={pulse.live ? 'cm-pill cm-pill-live' : undefined}>{pulse.text}</span> : null}
            {today ? <span>{today}</span> : null}
          </div>
          {space.status === 'open' && showJoin ? (
            <div className="cm-row-wrap">
              <JoinButton spaceId={space.id} slug={space.slug} name={spaceLabel(space)} {...(landing ? { landing } : {})} inviteOnly={false} compact />
              <Link href={href} className="ux-btn ux-btn-quiet ux-btn-sm">Open</Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
