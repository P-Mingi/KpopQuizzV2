// COMMUNITY-1, lane C (CMC). PostView (board S09, S10): flair, Featured badge, title, byline, the summary block first (the answer block),
// the body, the poll, the fan-post line, hearts and share, comments. Server component: the text is in the HTML (the cover of an
// anime spoiler post is CSS only). Held: "Waiting for a moderator. Only you can see it."

import Link from 'next/link';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { Icon } from '@/components/ux-v1/icon';
import { coverDraw, reviewLine } from '@/lib/community/covers';
import { gifProvider } from '@/lib/community/flags';
import { commentsLabel } from '@/lib/community/floors';
import { postPath } from '@/lib/community/slugs';
import { spaceLabel } from '@/lib/community/space-label';

import { avatarTone } from '../avatar-tone';
import { CoverTile } from '../board/post-card';
import { ProfileCard } from '../people/profile-card';
import { ReportButton } from '../people/report-button';
import { Banner, Crumbs } from '../ui';

import { CommentTree } from './comment-tree';
import { HeartButton } from './heart-button';
import { PollBlock } from './poll-block';
import { PostBody } from './post-body';
import { PostMenu, ShareButton } from './post-menu';
import { seriesFor } from './series-of';
import { SpoilerGate } from './spoiler-gate';

import type { CmCommentPage, CmPostFull, CmSpaceView } from '@/lib/community/contract.types';
import type { Series, SeriesMap } from './series-of';

export type { Series, SeriesMap } from './series-of';

interface Props {
  post: CmPostFull;
  space: Pick<CmSpaceView, 'id' | 'slug' | 'name' | 'kind' | 'fandom_name' | 'color' | 'text_color' | 'site_id' | 'rules_extra'>;
  /** The other open spaces of the site, for the staff menu "Move to another space". */
  moveTargets?: ReadonlyArray<{ id: number; name: string }>;
  comments: CmCommentPage | null;
  commentsFailed: boolean;
  nowMs: number;
  /** The series of an anime post with a spoiler line (from the space's group, or the Lounge post's series). */
  series: Series | null;
  /** The series of Lounge posts by group id (R-C-1). */
  seriesMap?: SeriesMap;
  /** Reads time: "12 min read". */
  readMinutes: number;
  url: string;
}

const fmtDay = (iso: string): string => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));
const fmtDate = (iso: string): string => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

/** The comment count: the number is for the eye, the words for a screen reader (a plain span with an aria-label is not read). */
export function CommentCountPill({ count }: { count: number }): React.ReactElement {
  return <span className="cm-pc-pill"><Icon name="msg" />{count >= 1 ? <span aria-hidden="true">{count.toLocaleString('en-GB')}</span> : null}<span className="cm-sr">{commentsLabel(count) ?? 'No comments yet'}</span></span>;
}

export function PostView({ post, space, comments, commentsFailed, nowMs, moveTargets, series: spaceSeries, seriesMap, readMinutes, url }: Props): React.ReactElement {
  const series = seriesFor(post, spaceSeries, seriesMap);
  const here = postPath(space.slug, post.id, post.slug);
  const a = post.author;
  const arcName = series?.arcs.find((x) => x.ord === post.spoiler_arc_ord)?.name ?? null;
  const gated = post.spoiler_arc_ord !== null;
  const draw = coverDraw(post.cover);
  const coverReview = draw.mode === 'generated' ? reviewLine(draw.review) : null;
  const body = (
    <>
      {post.summary ? <div className="cm-summary"><b>Summary</b>{post.summary}</div> : null}
      <PostBody doc={post.body} />
      {post.poll ? <PollBlock poll={post.poll} returnTo={here} /> : null}
    </>
  );
  return (
    <article className="cm-post" data-testid="post-view">
      <Crumbs items={[{ label: 'Community', href: '/community' }, { label: spaceLabel(space), href: `/community/${space.slug}` }, { label: 'Posts', href: `/community/${space.slug}/posts` }]} />
      {post.status === 'held' ? <Banner icon="clock"><p><b>Waiting for a moderator. Only you can see it.</b></p></Banner> : null}
      <div className="cm-row-wrap">
        <span className="cm-flair">{post.flair}</span>
        <span className="cm-flair cm-flair-plain">{spaceLabel(space)}</span>
        {post.featured ? <span className="cm-pill cm-pill-pink">Featured</span> : null}
        {post.locked ? <span className="cm-pill">Locked</span> : null}
      </div>
      <h1>{post.title}</h1>
      <div className="cm-byline">
        {a ? <UxAvatar name={a.name || a.handle} src={a.avatar} size={40} className={avatarTone(a.handle)} /> : null}
        <div>
          {a ? <ProfileCard author={a} spaceSlug={space.slug} spaceId={space.id}>@{a.handle}</ProfileCard> : <span className="cm-h3">{post.author_kind === 'system' ? 'Daily thread · Automatic' : 'Fan'}</span>}
          {a?.flair ? <> <span className="cm-flair cm-flair-staff">{a.flair}</span></> : null}
          <div className="cm-meta"><time dateTime={post.created_at}>{fmtDate(post.created_at)}</time><span>{readMinutes} min read</span>{post.edited_at ? <span>edited</span> : null}<Link href={`/community/${space.slug}`}>{spaceLabel(space)} {'·'} {post.flair}</Link></div>
        </div>
        <span className="cm-spacer" />
        <PostMenu postId={post.id} authorId={a?.id ?? null} spaceId={space.id} spaceSlug={space.slug} held={post.status === 'held'} url={url} pinned={post.pinned} locked={post.locked} featured={post.featured} authorHandle={a?.handle ?? null} space={space} {...(moveTargets ? { moveTargets } : {})} />
      </div>
      {coverReview ? <span className="cm-pc-rev" role="status"><Icon name="clock" />{coverReview}</span> : null}
      <CoverTile cover={post.cover} large />
      {gated ? (
        <SpoilerGate postId={post.id} seriesSlug={series?.slug ?? space.slug} groupId={series?.groupId ?? 0} arcOrd={post.spoiler_arc_ord as number} arcName={arcName} arcs={series?.arcs ?? []} returnTo={here}>{body}</SpoilerGate>
      ) : body}
      <p className="cm-fan-note">Fan post. Opinions are the author&apos;s.</p>
      <div className="cm-actions cm-pacts">
        <HeartButton type="post" id={post.id} count={post.heart_count} hearted={post.hearted} returnTo={here} compact />
        <CommentCountPill count={post.comment_count} />
        <ShareButton url={url} title={post.title} />
        <span className="cm-spacer" />
        <ReportButton iconOnly targetType="post" targetId={post.id} spaceId={space.id} {...(a ? { context: { name: a.name || a.handle, handle: a.handle, where: `in ${spaceLabel(space)} \u00b7 ${fmtDay(post.created_at)}` } } : {})} />
      </div>
      <CommentTree spaceId={space.id} gifProvider={gifProvider()} postId={post.id} initial={comments} locked={post.locked} returnTo={here} nowMs={nowMs} loadFailed={commentsFailed} spaceName={spaceLabel(space)} />
    </article>
  );
}
