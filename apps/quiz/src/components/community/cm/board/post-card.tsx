// COMMUNITY-1, lane C (CMC), V2 look from CM-5. PostCard (board S05, prototype "postCard"): the author line, the flair tag, the title, the cover (a photo only once a moderator
// approved it, else the generated cover), the excerpt and a row of hearts and comments from 1 (never a zero). Pinned, Featured and Locked badges stay. A held post is a dashed
// card with "Waiting for a moderator. Only you can see it." (its author only: the RPC returns it to nobody else). An anime post with a spoiler line is covered like on its page.
// The author alone sees "Your photo is being reviewed" while the photo waits (the line never says why a photo was refused).

import Link from 'next/link';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { Icon } from '@/components/ux-v1/icon';
import { coverDraw, reviewLine } from '@/lib/community/covers';
import { agoShort, commentsLabel } from '@/lib/community/floors';
import { postPath } from '@/lib/community/slugs';
import { crossHref } from '@/lib/community/site';

import { ReportButton } from '../people/report-button';
import { HeartButton } from '../post/heart-button';
import { ShareButton } from '../post/post-menu';
import { avatarTone } from '../avatar-tone';
import { seriesFor } from '../post/series-of';
import { SpoilerGate } from '../post/spoiler-gate';

import type { CmPostCard } from '@/lib/community/contract.types';
import type { Series, SeriesMap } from '../post/series-of';
import type { SiteId } from '@/lib/site/types';

/** The cover of a card or of the reading page. A photo only when approved; the generated cover otherwise (never an empty frame for a post that has a cover choice). */
export function CoverTile({ cover, large }: { cover: CmPostCard['cover']; large?: boolean }): React.ReactElement | null {
  const draw = coverDraw(cover);
  if (draw.mode === 'none') return null;
  if (draw.mode === 'photo') {
    // eslint-disable-next-line @next/next/no-img-element -- the approved photo at its public storage address, already re-encoded at 1600 px
    return <img className={large ? 'cm-cover-img cm-cover-lg' : 'cm-cover-img'} src={draw.url} alt="" loading="lazy" data-testid="post-cover-photo" />;
  }
  return <div className={large ? 'cm-gencv cm-cover-lg' : 'cm-gencv'} aria-hidden="true" data-testid="post-cover"><span className="cm-gencv-mark"><Icon name="heart" /></span></div>;
}

/** Where a sign-in sheet returns to from a card's Heart or Report: a path of the site the fan is on. A card of the other world (the hub lists both) returns to the community home of this site, never to the other site's path. */
export function cardReturnTo(path: string, sites?: { from: SiteId; to: SiteId }): string {
  return sites && sites.from !== sites.to ? '/community' : path;
}

export function PostCardView({ post, spaceSlug, nowMs, series: spaceSeries, seriesMap, sites, spaceName }: { post: CmPostCard; spaceSlug: string; nowMs: number; series: Series | null; seriesMap?: SeriesMap; /** The site the page is on and the site of the post, when they differ (the hub lists posts of both worlds): the link then leaves the site. */ sites?: { from: SiteId; to: SiteId }; /** "STAY space": the "in ..." of the author line. */ spaceName?: string }): React.ReactElement {
  const series = seriesFor(post, spaceSeries, seriesMap);
  const path = postPath(spaceSlug, post.id, post.slug);
  const href = sites ? crossHref(sites.from, sites.to, path) : path;
  // A sign-in sheet returns to a page of the site the fan is on: for a card of the other world (the hub lists both) that is the community home of this site, never the other site's path.
  const returnTo = cardReturnTo(path, sites);
  const comments = commentsLabel(post.comment_count);
  const arcName = series?.arcs.find((a) => a.ord === post.spoiler_arc_ord)?.name ?? null;
  const excerpt = post.excerpt ? <p className="cm-excerpt cm-pc-ex">{post.excerpt}</p> : null;
  const draw = coverDraw(post.cover);
  const review = draw.mode === 'generated' ? reviewLine(draw.review) : null;
  const a = post.author;
  return (
    <li>
      <article className={['cm-pc', post.held_for_viewer ? 'cm-card-held' : ''].filter(Boolean).join(' ')} data-testid="post-card" data-held={post.held_for_viewer}>
        <div className="cm-pc-hd">
          {a ? <UxAvatar name={a.name || a.handle} src={a.avatar} size={28} className={avatarTone(a.handle)} /> : null}
          {a ? <b>@{a.handle}</b> : null}
          <span suppressHydrationWarning>{spaceName ? `in ${spaceName} \u00b7 ` : ''}{agoShort(Date.parse(post.created_at), nowMs)}</span>
        </div>
        <div className="cm-pc-tags">
          {post.pinned ? <span className="cm-pill">Pinned</span> : null}
          <span className={post.flair === 'Meta' ? 'cm-flair cm-flair-staff' : 'cm-flair'}>{post.flair}</span>
          {post.featured ? <span className="cm-pill cm-pill-pink">Featured</span> : null}
          {post.locked ? <span className="cm-pill">Locked</span> : null}
          {post.author_kind === 'system' ? <span className="cm-pill">Daily thread {'·'} Automatic</span> : null}
        </div>
        <h3 className="cm-pc-title"><Link href={href} className="cm-post-title">{post.title}</Link></h3>
        {post.held_for_viewer ? <p className="cm-small cm-muted cm-pc-note">Waiting for a moderator. Only you can see it.</p> : null}
        {review ? <span className="cm-pc-rev" role="status"><Icon name="clock" />{review}</span> : null}
        <CoverTile cover={post.cover} />
        {post.spoiler_arc_ord !== null ? (
          <SpoilerGate postId={post.id} seriesSlug={series?.slug ?? spaceSlug} groupId={series?.groupId ?? 0} arcOrd={post.spoiler_arc_ord} arcName={arcName} arcs={series?.arcs ?? []} returnTo={path} compact>{excerpt}</SpoilerGate>
        ) : excerpt}
        <div className="cm-pc-acts cm-pacts">
          <HeartButton type="post" id={post.id} count={post.heart_count} hearted={post.hearted} returnTo={returnTo} compact />
          <Link className="cm-pc-pill" href={href} aria-label={comments ?? 'Comments'}><Icon name="msg" />{post.comment_count >= 1 ? post.comment_count.toLocaleString('en-GB') : null}</Link>
          <ShareButton url={href} title={post.title} />
          <span className="cm-spacer" />
          <ReportButton iconOnly targetType="post" targetId={post.id} spaceId={post.space_id} {...(a ? { context: { name: a.name || a.handle, handle: a.handle, ...(spaceName ? { where: `in ${spaceName}` } : {}) } } : {})} />
        </div>
      </article>
    </li>
  );
}
