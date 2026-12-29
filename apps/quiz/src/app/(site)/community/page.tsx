import { notFound } from 'next/navigation';

import { EditorProvider } from '@/components/community/ux-v1/editor';
import { Composer, CommunityFeed } from '@/components/community/ux-v1/feed';
import { DebatePanel } from '@/components/community/ux-v1/debate-panel';
import { CommunityLiveProvider } from '@/components/community/ux-v1/live';
import { BadgePanel, HappeningPanel, MobileRail } from '@/components/community/ux-v1/rail';
import { P8ViewerProvider } from '@/components/community/ux-v1/viewer';
import { WarStrip } from '@/components/community/ux-v1/war-strip';
import { UxPage } from '@/components/ux-v1/page';
import { loadCardsPulls } from '@/lib/cards-bridge/pulls';
import { getEditorialLive } from '@/lib/editorial/live';
import { safeFetch } from '@/lib/error-handling';
import { endAtUtcMidnight } from '@/lib/isr/page-revalidate';
import { UX_V1 } from '@/lib/ux-v1';
import { getP8Features, NO_FEATURES } from '@/lib/ux-v1/p8/features';
import { feedSources, getP8Groups, mergeFeed } from '@/lib/ux-v1/p8/feed';
import { utcDate } from '@/lib/ux-v1/p8/format';
import { getBadgeWatch, getHappening, getPulse, getTodayDebate, getWarEntries } from '@/lib/ux-v1/p8/rail';
import { communityPostsOn, verseScope } from '@/lib/ux-v1/p8/verse-gate';

import type { FeedPost } from '@/lib/ux-v1/p8/types';
import type { Metadata } from 'next';

// /community (DESIGN-SPEC 12.1 / 13 / 16.7 / 17.7; prototype view #community).
// Flag OFF: the middleware does not know this route and 301s it to / exactly like
// today (lib/route-allowlist UX_V1_ROUTES); notFound() here is only a backstop.
// Flag ON: a NEW public URL, so noindex (follow) and out of the sitemap until the
// owner decides (its posts duplicate /verse content). All data is real and read
// only (lib/ux-v1/p8); each source fails closed on its own (safeFetch).
// Verse gates (lib/ux-v1/p8/verse-gate, the rules of lib/verse/visibility): threads and
// blogs only from live spaces and only while the Verse is public; the Blogs tab and the
// Thread / Blog editor modes follow; Verse-world badges hide while the Verse is hidden.

// COUTS-1: 10 minutes, and never past 00:00 UTC (the daily debate). It had no revalidate of its own and took the shortest one underneath, 60 s:
// one page written every minute. A new post refreshes it at once (lib/ux-v1/p8/refresh.ts), the browser reads what is live (CommunityLiveProvider).
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  if (!UX_V1) return {};
  return {
    title: 'Community',
    description: 'Threads, blogs, debates and score challenges from every K-pop fandom, the daily debate and what fans are playing right now on kpopquiz.org.',
    alternates: { canonical: '/community' },
    robots: { index: false, follow: true },
  };
}

/** Every read of the page (server time taken here, once per request). */
async function loadCommunity() {
  const now = Date.now();
  await endAtUtcMidnight(revalidate, now);
  const [features, groups] = await Promise.all([
    safeFetch(getP8Features(), NO_FEATURES, '[p8] features'),
    safeFetch(getP8Groups(), [], '[p8] groups'),
  ]);
  // No groups read = no live space known = no Verse content (fail closed).
  const verse = verseScope(groups);
  // v12 editorial threads and blogs: false (and no read) unless the flag is on and the SQL is applied.
  const src = feedSources(features, verse, now, await getEditorialLive());
  const [threads, blogs, debates, fanDebates, challenges, editorial, today, happening, pulse, badges, war, pulls] = await Promise.all([
    // The posts are the page: give a slow database 8s before falling back (the
    // timed-out read still fills its cache for the next visit).
    safeFetch<FeedPost[] | null>(src.threads, null, '[p8] threads', 8000),
    safeFetch<FeedPost[] | null>(src.blogs, null, '[p8] blogs', 8000),
    safeFetch<FeedPost[] | null>(src.debates, null, '[p8] debates', 8000),
    safeFetch<FeedPost[] | null>(src.fanDebates, null, '[p8] fan debates', 8000),
    safeFetch<FeedPost[] | null>(src.challenges, null, '[p8] challenges', 8000),
    safeFetch<FeedPost[]>(src.editorial, [], '[g9] editorial posts', 8000),
    safeFetch(getTodayDebate(utcDate(now)), null, '[p8] today debate'),
    safeFetch(getHappening(5, now), [], '[p8] happening'),
    safeFetch(getPulse(utcDate(now), features, verse.groupIds), { posts: 0, votesToday: 0, newQuizzesWeek: 0 }, '[p8] pulse'),
    safeFetch(getBadgeWatch(3, utcDate(now), verse.open), [], '[p8] badges'),
    safeFetch(getWarEntries(), [], '[p8] war'),
    // Bunnyverse Cards (NET_CARDS_BRIDGES, off by default): the live feed of Holo and above pulls. Null while off: no read, the rail is today's.
    loadCardsPulls(now),
  ]);
  const posts = mergeFeed([threads ?? [], blogs ?? [], debates ?? [], fanDebates ?? [], challenges ?? [], editorial], now);
  // Every always-on source failed (DB blip): say so, never "no posts yet".
  const loadFailed = threads === null && blogs === null && debates === null;
  // Every group and General K-pop (never the hidden quarantine row): community posts go anywhere (v12).
  const editorGroups = groups.filter((g) => !g.slug.startsWith('zzz-')).map((g) => ({ id: g.id, name: g.name, slug: g.slug }));
  return { features, verse, posts, loadFailed, editorGroups, today, happening, pulse, badges, war, pulls };
}

export default async function CommunityPage(): Promise<React.ReactElement> {
  if (!UX_V1) notFound();
  const { features, verse, posts, loadFailed, editorGroups, today, happening, pulse, badges, war, pulls } = await loadCommunity();

  const mtop = (
    <>
      {war.length ? <div className="p8-mtop" style={{ marginTop: 8 }}><WarStrip entries={war} /></div> : null}
      {today ? <div className="p8-mtop" style={{ marginTop: 24 }}><DebatePanel debate={today} variant="mobile" /></div> : null}
    </>
  );

  return (
    <UxPage width="wide" className="p8-page">
      <CommunityLiveProvider>
      <P8ViewerProvider>
        <EditorProvider groups={editorGroups} features={features} verse={verse} community={communityPostsOn()}>
          <div className="p8-cgrid">
            <div className="p8-main">
              <header className="ux-ph">
                <h1>Community</h1>
                <p>Threads, blogs, debates and score challenges from every fandom.</p>
              </header>
              <Composer />
              <CommunityFeed posts={posts} loadFailed={loadFailed} blogs={verse.open || posts.some((x) => x.editorialId !== undefined && x.kind === 'blog')} mtop={mtop} mrail={<MobileRail rows={happening} pulse={pulse} badges={badges} />} />
            </div>
            <aside className="p8-rail" aria-label="Community activity">
              {today ? <DebatePanel debate={today} /> : null}
              <HappeningPanel rows={happening} pulse={pulse} />
              {pulls}
              <BadgePanel rows={badges} />
            </aside>
          </div>
        </EditorProvider>
      </P8ViewerProvider>
      </CommunityLiveProvider>
    </UxPage>
  );
}
