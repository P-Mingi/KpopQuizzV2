// COMMUNITY-1, lane C (CMC). PostCard (board S05): flair, title, excerpt, @author, time, hearts and comments from 1 (never a zero),
// and the badges Pinned, Featured, Locked. A held post is a dashed card with "Waiting for a moderator. Only you can see it."
// (its author only: the RPC returns it to nobody else). An anime post with a spoiler line is covered like on its page (S10 crop 6).

import Link from 'next/link';

import { agoShort, commentsLabel, heartsLabel } from '@/lib/community/floors';
import { postPath } from '@/lib/community/slugs';
import { crossHref } from '@/lib/community/site';

import { seriesFor } from '../post/series-of';
import { SpoilerGate } from '../post/spoiler-gate';

import type { CmPostCard } from '@/lib/community/contract.types';
import type { Series, SeriesMap } from '../post/series-of';
import type { SiteId } from '@/lib/site/types';

export function PostCardView({ post, spaceSlug, nowMs, series: spaceSeries, seriesMap, sites }: { post: CmPostCard; spaceSlug: string; nowMs: number; series: Series | null; seriesMap?: SeriesMap; /** The site the page is on and the site of the post, when they differ (the hub lists posts of both worlds): the link then leaves the site. */ sites?: { from: SiteId; to: SiteId } }): React.ReactElement {
  const series = seriesFor(post, spaceSeries, seriesMap);
  const path = postPath(spaceSlug, post.id, post.slug);
  const href = sites ? crossHref(sites.from, sites.to, path) : path;
  const hearts = heartsLabel(post.heart_count);
  const comments = commentsLabel(post.comment_count);
  const arcName = series?.arcs.find((a) => a.ord === post.spoiler_arc_ord)?.name ?? null;
  const excerpt = post.excerpt ? <p className="cm-excerpt">{post.excerpt}</p> : null;
  return (
    <li>
      <Link href={href} className={['cm-post-row', post.held_for_viewer ? 'cm-card-held' : ''].filter(Boolean).join(' ')} data-testid="post-card" data-held={post.held_for_viewer}>
        <div className="cm-row-wrap">
          {post.pinned ? <span className="cm-pill">Pinned</span> : null}
          <span className={post.flair === 'Meta' ? 'cm-flair cm-flair-staff' : 'cm-flair'}>{post.flair}</span>
          {post.featured ? <span className="cm-pill cm-pill-pink">Featured</span> : null}
          {post.locked ? <span className="cm-pill">Locked</span> : null}
          {post.author_kind === 'system' ? <span className="cm-pill">Daily thread {'·'} Automatic</span> : null}
        </div>
        <span className="cm-post-title">{post.title}</span>
        {post.held_for_viewer ? <p className="cm-small cm-muted" style={{ margin: 0 }}>Waiting for a moderator. Only you can see it.</p> : null}
        {post.spoiler_arc_ord !== null ? (
          <SpoilerGate postId={post.id} seriesSlug={series?.slug ?? spaceSlug} groupId={series?.groupId ?? 0} arcOrd={post.spoiler_arc_ord} arcName={arcName} arcs={series?.arcs ?? []} returnTo={path} compact>{excerpt}</SpoilerGate>
        ) : excerpt}
        <div className="cm-meta">
          {post.author ? <span>@{post.author.handle}</span> : null}
          <span suppressHydrationWarning>{agoShort(Date.parse(post.created_at), nowMs)}</span>
          {hearts ? <span className="cm-count">{hearts}</span> : null}
          {comments ? <span className="cm-count">{comments}</span> : null}
        </div>
      </Link>
    </li>
  );
}
