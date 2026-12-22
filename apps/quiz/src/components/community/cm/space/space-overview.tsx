// COMMUNITY-1, lane C (CMC). SpaceOverview (board S04, S03b): the owner's welcome, the pinned Meta post, the latest posts, the next
// event, the chat preview (only with NET_COMMUNITY_CHAT; a line, never message text: the page holds none), the moderators and a link
// to About. Every count goes through floors.ts; nothing is seeded.

import Link from 'next/link';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { UxButton } from '@/components/ux-v1/button';
import { postedTodayLine } from '@/lib/community/floors';
import { spaceLabel } from '@/lib/community/space-label';

import { EventCard } from '../events/event-card';
import { cancelInfo, eventRoomHref } from '../events/event-model';
import { PostCardView } from '../board/post-card';
import { WriteButton } from '../board/write-button';
import { pulseOf } from '../home/space-card';
import { LoadError } from '../ui';

import type { CmBoardPage, CmEventOut, CmSpaceView } from '@/lib/community/contract.types';
import type { Series, SeriesMap } from '../post/series-of';

interface Props {
  space: CmSpaceView;
  board: CmBoardPage | null;
  events: CmEventOut[] | null;
  chatOn: boolean;
  chatPath: string;
  nowMs: number;
  series: Series | null;
  seriesMap?: SeriesMap;
  /** The channels of the space (the room of an event card). */
  channels?: ReadonlyArray<{ id: number; slug: string }>;
}

const DAY_MS = 24 * 3600_000;

/**
 * The one event of the overview card (S33 crops 1, 4, 5, 6, S04): the live or next scheduled event first; when none, the latest event that ended in the last 24 hours
 * (it stays that long, with "Read the room") or a cancelled one that has not yet passed its end.
 */
export function overviewEvent(events: CmEventOut[], nowMs: number): CmEventOut | undefined {
  const byStart = (a: CmEventOut, b: CmEventOut): number => Date.parse(a.starts_at) - Date.parse(b.starts_at);
  const upcoming = events.filter((e) => e.status === 'scheduled' && Date.parse(e.ends_at) >= nowMs).sort(byStart)[0];
  if (upcoming) return upcoming;
  // 'done' is what the daily pass makes of a scheduled event once it is over: the same Ended card for 24 hours.
  const recent = events.filter((e) => ((e.status === 'scheduled' || e.status === 'done') && Date.parse(e.ends_at) < nowMs && nowMs - Date.parse(e.ends_at) <= DAY_MS) || (e.status === 'cancelled' && Date.parse(e.ends_at) >= nowMs));
  return recent.sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at))[0];
}

export function SpaceOverview({ space, board, events, chatOn, chatPath, nowMs, series, seriesMap, channels }: Props): React.ReactElement {
  const owner = space.staff.find((s) => s.role === 'Owner') ?? space.staff[0];
  const pinned = board?.posts.find((p) => p.pinned) ?? null;
  const latest = (board?.posts ?? []).filter((p) => !p.pinned).slice(0, 5);
  const next = overviewEvent(events ?? [], nowMs);
  const pulse = pulseOf(space, nowMs);
  const today = postedTodayLine(space.posted_today);
  const mods = space.staff.filter((s) => s.role !== 'Owner');
  return (
    <div className="cm-cols" data-testid="space-overview">
      <div>
        {space.welcome && owner ? (
          <div className="cm-welcome">
            <UxAvatar name={owner.author.name || owner.author.handle} src={owner.author.avatar} size={40} />
            <div>
              <div className="cm-meta"><strong>{owner.author.name || owner.author.handle}</strong><span>@{owner.author.handle}</span><span className="cm-flair cm-flair-staff">{owner.role}</span></div>
              <p style={{ margin: '6px 0 0' }}>{space.welcome}</p>
            </div>
          </div>
        ) : null}
        {pinned ? (
          <section className="cm-section" aria-label="Pinned">
            <p className="cm-meta" style={{ margin: 0 }}><span className="cm-pill">Pinned {'·'} {pinned.flair}</span></p>
            <ul className="cm-list"><PostCardView post={pinned} spaceSlug={space.slug} nowMs={nowMs} series={series} {...(seriesMap ? { seriesMap } : {})} /></ul>
          </section>
        ) : null}
        <section className="cm-section" aria-labelledby="cm-latest">
          <div className="cm-row"><h2 id="cm-latest" className="cm-h2" style={{ margin: 0 }}>Latest posts</h2><span className="cm-spacer" /><Link className="cm-link-btn" href={`/community/${space.slug}/posts`}>All posts</Link></div>
          {board === null ? <LoadError message="We could not load this. Try again." href={`/community/${space.slug}`} /> : latest.length === 0 ? (
            <div className="cm-empty"><b>{space.member_count < 10 ? 'New space. Be one of the first to post.' : 'No posts yet. Ask the first question.'}</b>{space.status === 'open' ? <WriteButton spaceSlug={space.slug} spaceName={spaceLabel(space)} /> : null}</div>
          ) : <ul className="cm-list">{latest.map((p) => <PostCardView key={p.id} post={p} spaceSlug={space.slug} nowMs={nowMs} series={series} {...(seriesMap ? { seriesMap } : {})} />)}</ul>}
        </section>
      </div>
      <aside className="cm-stack" aria-label="About this space">
        {next ? (
          <section aria-labelledby="cm-next"><h2 id="cm-next" className="cm-h3" style={{ marginBottom: 8 }}>Next event</h2><EventCard event={next} nowMs={nowMs} context="space" roomHref={chatOn ? eventRoomHref(next, space.slug, channels) : null} hostHandle={space.staff.find((s) => s.author.id === next.created_by)?.author.handle ?? null} cancelledByHandle={cancelInfo(next).by} cancelNote={cancelInfo(next).note} /></section>
        ) : null}
        {chatOn && space.chat_channel_id !== null && space.status === 'open' ? (
          <section className="cm-card" aria-labelledby="cm-chat">
            <h2 id="cm-chat" className="cm-h3">#general</h2>
            <div className="cm-meta">{pulse ? <span className={pulse.live ? 'cm-pill cm-pill-live' : undefined}>{pulse.text}</span> : null}{today ? <span>{today}</span> : null}</div>
            <div><UxButton href={chatPath} variant="ghost" size="sm" icon="msg">Open chat</UxButton></div>
          </section>
        ) : null}
        {mods.length > 0 ? (
          <section aria-labelledby="cm-mods">
            <h2 id="cm-mods" className="cm-h3" style={{ marginBottom: 8 }}>Moderators</h2>
            <ul className="cm-list">{mods.map((m) => <li key={m.author.id} className="cm-row" style={{ padding: '8px 0' }}><UxAvatar name={m.author.name || m.author.handle} src={m.author.avatar} size={28} /><Link href={`/u/${encodeURIComponent(m.author.handle)}`}>@{m.author.handle}</Link><span className="cm-flair cm-flair-staff">{m.role}</span></li>)}</ul>
          </section>
        ) : null}
        <Link className="cm-link-btn" href={`/community/${space.slug}/about`}>About this space</Link>
      </aside>
    </div>
  );
}
