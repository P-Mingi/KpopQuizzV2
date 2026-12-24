// COMMUNITY-1, lane C (CMC). The space routes: `/community/{space}` and its sub-paths (plan 3.2), one dispatcher shared by the kpop route, its
// anime twin and the hub (`/community/lounge`). rest = [] overview, ['posts'] board, ['p', '{id}-{slug}'] post, ['write'] editor,
// ['about']. `chat` and `mod` are separate routes (lanes B and D) and never reach this file. Server components, the public parts only.

import { notFound } from 'next/navigation';

import { UxPage } from '@/components/ux-v1/page';
import { jsonLdString } from '@/lib/seo/json-ld';
import { chatOn, gifProvider, gifsOn } from '@/lib/community/flags';
import { readArcs, readSeriesChoices, readSeriesMap } from '@/lib/community/server/series';
import { readBoard, readComments, readEvents, readOwnHeldPost, readPost, readSpace, readSpaces } from '@/lib/community/server/reads';
import { pageMetadata, postJsonLd, postMetadata } from '@/lib/community/seo/meta';
import { crossHref } from '@/lib/community/site';
import { spaceLabel } from '@/lib/community/space-label';
import { parsePostParam } from '@/lib/community/slugs';
import { SITE } from '@/lib/site/registry';

import { Board, FLAIRS_BY_KIND, parseBoardQuery } from '../board/board';
import { AnnouncementsScreen } from '../cm7/announcements-screen';
import { BoardScreen } from '../cm7/board-screen';
import { NewsScreen } from '../cm7/news-screen';
import { EditLoader } from '../editor/edit-loader';
import { PostEditor } from '../editor/post-editor';
import { PostView } from '../post/post-view';
import { SpaceAbout } from '../space/space-about';
import { SpaceOverview } from '../space/space-overview';
import { SpaceBanners, SpaceHeader, SpaceTabs } from '../space/space-parts';
import { Crumbs, LoadError } from '../ui';
import { CmViewerProvider } from '../viewer';

import type { Metadata } from 'next';
import type { CmSpaceView } from '@/lib/community/contract.types';
import type { SiteId } from '@/lib/site/types';
import type { Series, SeriesMap } from '../post/series-of';

export type SearchParams = Record<string, string | string[] | undefined>;
interface Args { site: SiteId; slug: string; rest: readonly string[]; searchParams: SearchParams }

const kindOf = (s: CmSpaceView, site: SiteId): keyof typeof FLAIRS_BY_KIND => (site === 'hub' ? 'hub_lounge' : s.kind === 'lounge' ? 'lounge' : site === 'anime' ? 'anime_series' : 'kpop_fandom');
const readMinutes = (words: number): number => Math.max(1, Math.round(words / 220));

/** The series of the Lounge posts of a page (R-C-1); empty outside the anime Lounge. */
async function loungeSeries(site: SiteId, posts: ReadonlyArray<{ series_group_id?: number | null; spoiler_arc_ord: number | null }>): Promise<SeriesMap> {
  return site === 'anime' ? readSeriesMap(posts) : {};
}

async function seriesOf(space: CmSpaceView, site: SiteId): Promise<Series | null> {
  if (site !== 'anime' || space.kind !== 'fandom' || space.group_id === null) return null;
  const arcs = await readArcs(space.group_id);
  return arcs ? { slug: space.slug, groupId: space.group_id, arcs } : null;
}

export async function spaceMetadata({ site, slug, rest, searchParams }: Args): Promise<Metadata> {
  void searchParams;
  const found = await readSpace(site, slug);
  if (!found) return { robots: { index: false, follow: false } };
  const { space } = found;
  const base = `/community/${slug}`;
  if (rest.length === 0) return pageMetadata({ title: space.name, description: space.tagline ?? `${space.name} on the community of ${SITE.brand.name}.`, path: base, type: 'space' });
  if (rest[0] === 'posts') return pageMetadata({ title: `${space.name} posts`, path: `${base}/posts`, type: 'board' });
  if (rest[0] === 'about') return pageMetadata({ title: `About ${space.name}`, path: `${base}/about`, type: 'about' });
  if (rest[0] === 'write') return pageMetadata({ title: `Write in ${space.name}`, path: `${base}/write`, type: 'write' });
  if (rest[0] === 'p' && rest[1]) {
    const p = parsePostParam(rest[1]);
    const post = p ? await readPost(p.id) : null;
    if (!post) return { robots: { index: false, follow: false } };
    return postMetadata(post, space);
  }
  return { robots: { index: false, follow: false } };
}

export async function SpacePage({ site, slug, rest, searchParams }: Args): Promise<React.ReactElement> {
  const found = await readSpace(site, slug);
  if (found === null) notFound();
  if (found === undefined) return <UxPage width="wide" className="cm-page"><LoadError message="We could not load this space. Try again." href={`/community/${slug}`} /></UxPage>;
  const { space } = found;
  const nowMs = Date.now();
  const base = `/community/${slug}`;
  const chat = chatOn() && space.chat_channel_id !== null && space.status !== 'planned';
  const chatPath = `${base}/chat/general`;
  const loungePath = site === 'hub' || space.kind === 'lounge' ? null : '/community/lounge';
  const series = await seriesOf(space, site);
  const crumbs = [{ label: 'Community', href: '/community' }, { label: spaceLabel(space) }];
  const head = (tab: 'overview' | 'posts' | 'about'): React.ReactElement => (
    <>
      <Crumbs items={tab === 'overview' ? crumbs : [{ label: 'Community', href: '/community' }, { label: spaceLabel(space), href: base }, { label: tab === 'posts' ? 'Posts' : 'About' }]} />
      <SpaceHeader space={space} chatLanding={chat ? chatPath : undefined} />
      <SpaceBanners space={space} loungePath={loungePath} />
      <SpaceTabs slug={slug} current={tab} chat={chat} chatPath={chatPath} />
    </>
  );

  // CM-7: the three system spaces have their own screens (News, Announcements, Today's board). Only on a space that is open; any other slug, and every other path, is the page it was.
  if (rest.length === 0 && space.status === 'open' && (slug === 'news' || slug === 'announcements' || slug === 'today')) {
    const shell = (inner: React.ReactElement): React.ReactElement => <UxPage width="wide" className="cm-page"><CmViewerProvider><Crumbs items={crumbs} />{inner}</CmViewerProvider></UxPage>;
    if (slug === 'news') return shell(<NewsScreen spaceId={space.id} />);
    if (slug === 'announcements') {
      const page = await readBoard({ space: space.id, sort: 'new', window: 'week', flair: null, q: null, cursor: null });
      return shell(<AnnouncementsScreen slug={slug} posts={page?.posts ?? null} />);
    }
    return shell(<BoardScreen channelId={chat ? space.chat_channel_id : null} chatPath={chat ? chatPath : null} />);
  }
  if (rest.length === 0) {
    const [board, events] = await Promise.all([readBoard({ space: space.id, sort: 'new', window: 'week', flair: null, q: null, cursor: null }), readEvents({ space: space.id })]);
    const seriesMap = await loungeSeries(site, board?.posts ?? []);
    return <UxPage width="wide" className="cm-page"><CmViewerProvider>{head('overview')}<SpaceOverview space={space} board={board} events={events} chatOn={chat} chatPath={chatPath} nowMs={nowMs} series={series} seriesMap={seriesMap} channels={found.channels} /></CmViewerProvider></UxPage>;
  }
  if (rest.length === 1 && rest[0] === 'posts') {
    const q = parseBoardQuery(searchParams);
    const page = await readBoard({ space: space.id, sort: q.sort, window: q.window, flair: q.flair, q: q.q, cursor: q.cursor });
    const seriesMap = await loungeSeries(site, page?.posts ?? []);
    return <UxPage width="wide" className="cm-page"><CmViewerProvider>{head('posts')}<Board base={`${base}/posts`} query={q} page={page} flairs={FLAIRS_BY_KIND[kindOf(space, site)]} spaceSlug={slug} spaceName={spaceLabel(space)} nowMs={nowMs} series={series} seriesMap={seriesMap} readOnly={space.status !== 'open'} /></CmViewerProvider></UxPage>;
  }
  if (rest.length === 1 && rest[0] === 'about') {
    return <UxPage width="wide" className="cm-page"><CmViewerProvider>{head('about')}<SpaceAbout space={space} /></CmViewerProvider></UxPage>;
  }
  if (rest.length === 1 && rest[0] === 'write') {
    const sp = searchParams;
    const edit = typeof sp.edit === 'string' && /^\d{1,12}$/.test(sp.edit) ? Number(sp.edit) : null;
    const prompt = typeof sp.prompt === 'string' && sp.prompt.length <= 120 ? sp.prompt : null;
    const arcs = series?.arcs ?? [];
    const flairs = FLAIRS_BY_KIND[kindOf(space, site)];
    const isLounge = site === 'anime' && space.kind === 'lounge';
    // The Space select of S11: this space and the Lounge of the site (the page lists the ones the fan belongs to).
    const siteLounge = ((await readSpaces(site)) ?? []).find((x) => x.kind === 'lounge' && x.status === 'open' && x.id !== space.id) ?? null;
    const seriesChoices = isLounge || (site === 'anime' && siteLounge) ? (await readSeriesChoices()) ?? [] : [];
    const editorSpaces = [
      { id: space.id, slug: space.slug, name: spaceLabel(space), flairs, anime: site === 'anime' && series !== null, lounge: isLounge && seriesChoices.length > 0 },
      ...(siteLounge ? [{ id: siteLounge.id, slug: siteLounge.slug, name: spaceLabel(siteLounge), flairs: FLAIRS_BY_KIND[kindOf(siteLounge, site)], anime: false, lounge: site === 'anime' && seriesChoices.length > 0 }] : []),
    ];
    const props = { spaces: editorSpaces, initialSpaceId: space.id, prompt, arcs, seriesChoices, photos: [], groupName: space.fandom_name ?? space.name, gifsOn: gifsOn(), gifProvider: gifProvider() };
    return (
      <UxPage width="wide" className="cm-page"><CmViewerProvider>
        <Crumbs items={[{ label: 'Community', href: '/community' }, { label: spaceLabel(space), href: base }, { label: edit ? 'Edit' : 'Write' }]} />
        {space.status !== 'open' ? <LoadError message="This space is resting. Everything stays readable." href={base} /> : edit ? <EditLoader postId={edit} editorProps={props} /> : <PostEditor {...props} />}
      </CmViewerProvider></UxPage>
    );
  }
  if (rest.length === 2 && rest[0] === 'p') {
    const p = parsePostParam(rest[1]!);
    if (!p) notFound();
    let post = await readPost(p.id);
    // A held post is visible to its author only: the anon read has nothing, so right after a post is held (the route adds ?held=1 to the link) it is
    // read once more with the session of the fan. Anything else that the anon read cannot see is a 404.
    if (post === null && searchParams.held === '1') post = await readOwnHeldPost(p.id);
    if (post === undefined) return <UxPage width="text" className="cm-page"><LoadError message="We could not load this. Try again." href={`${base}/p/${rest[1]}`} /></UxPage>;
    if (post === null || post.space_id !== space.id) notFound();
    // A deleted or removed post is a real 404 with noindex (rule 9.3: no 200 page that says "gone"); the segment's not-found keeps the S09 wording.
    if (post.status === 'deleted' || (post.status === 'hidden' && !post.title)) notFound();
    const comments = post.status === 'visible' || post.status === 'held' ? await readComments(post.id, 'top') : null;
    const arcs = series ?? null;
    const seriesMap = await loungeSeries(site, [post]);
    const moveTargets = ((await readSpaces(site)) ?? []).filter((x) => x.status === 'open' && x.id !== space.id).map((x) => ({ id: x.id, name: spaceLabel(x) }));
    const origin = SITE.url.replace(/\/+$/, '');
    const ld = postJsonLd(post, space, origin);
    const url = crossHref(site, site, `${base}/p/${post.id}-${post.slug}`);
    return (
      <UxPage width="text" className="cm-page"><CmViewerProvider>
        {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} /> : null}
        <PostView post={post} space={space} comments={comments} commentsFailed={comments === null && post.status === 'visible'} nowMs={nowMs} series={arcs} seriesMap={seriesMap} moveTargets={moveTargets} readMinutes={readMinutes(post.word_count)} url={`${origin}${url}`} />
      </CmViewerProvider></UxPage>
    );
  }
  notFound();
}
