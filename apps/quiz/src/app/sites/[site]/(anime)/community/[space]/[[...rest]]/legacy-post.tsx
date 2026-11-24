// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/[space]/[[...rest]]/legacy-post.tsx, rows 23b: copied by scripts/o1/twins-codemod.mjs; kpop modules imported, not copied.
import { notFound } from 'next/navigation';

import { PostView } from '@/components/community/ux-v1/post-view';
import { P8ViewerProvider } from '@/components/community/ux-v1/viewer';
import { UxPage } from '@/components/ux-v1/page';
import { getEditorialLive } from '@/lib/editorial/live';
import { safeFetch } from '@/lib/error-handling';
import { UX_V1 } from '@/lib/ux-v1';
import { getP8Features, NO_FEATURES } from '@/lib/ux-v1/p8/features';
import { feedSources, getP8Groups, mergeFeed } from '@/lib/ux-v1/p8/feed';
import { excerpt } from '@/lib/ux-v1/p8/format';
import { getPost } from '@/lib/ux-v1/p8/post';
import { isPostKind } from '@/lib/ux-v1/p8/types';
import { verseScope } from '@/lib/ux-v1/p8/verse-gate';

import type { FeedPost } from '@/lib/ux-v1/p8/types';
import type { Metadata } from 'next';

// /community/<thread|blog|debate|challenge>/<id> (DESIGN-SPEC 13.4, 16.7 Post;
// prototype #postview). Flag OFF: unknown to the middleware (301 to / like today),
// notFound() backstop. Flag ON: new URLs, noindex + out of the sitemap until the owner
// decides (threads and blogs duplicate their /verse pages). Real rows only; a post
// that is hidden, unpublished or whose store is not live is a 404, and so is a thread
// or blog the Verse gates do not allow (hidden Verse, parked space: lib/ux-v1/p8/verse-gate).

interface Params { kind: string; id: string }

async function load(p: Params): Promise<{ post: Awaited<ReturnType<typeof getPost>>; likes: boolean; features: Awaited<ReturnType<typeof getP8Features>> }> {
  if (!isPostKind(p.kind)) return { post: null, likes: false, features: NO_FEATURES };
  const features = await safeFetch(getP8Features(), NO_FEATURES, '[p8] features');
  const post = await getPost(p.kind, p.id, features);
  return { post, likes: features.likes, features };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  if (!UX_V1) return {};
  const p = await params;
  const { post } = await load(p).catch(() => ({ post: null }));
  if (!post) return { robots: { index: false, follow: false } };
  const desc = post.excerpt || excerpt(post.paragraphs.join(' '), 155) || `A ${post.kind} in the OtakuQuiz community${post.group ? ` about ${post.group.name}` : ''}.`;
  return {
    title: post.title,
    description: desc,
    alternates: { canonical: post.href },
    robots: { index: false, follow: true },
  };
}

/** Three other posts for "More from the community" (same group first). */
async function loadMore(features: Awaited<ReturnType<typeof getP8Features>>, post: FeedPost): Promise<FeedPost[]> {
  const now = Date.now();
  const src = feedSources(features, verseScope(await safeFetch(getP8Groups(), [], '[p8] more series')), now, await getEditorialLive());
  const lists = await Promise.all([
    safeFetch(src.threads, [], '[p8] more threads'),
    safeFetch(src.blogs, [], '[p8] more blogs'),
    safeFetch(src.debates, [], '[p8] more debates'),
    safeFetch(src.fanDebates, [], '[p8] more fan debates'),
    safeFetch(src.challenges, [], '[p8] more challenges'),
    safeFetch(src.editorial, [], '[g9] more editorial posts'),
  ]);
  return pickMore(mergeFeed(lists, now), post);
}

function pickMore(all: FeedPost[], post: FeedPost): FeedPost[] {
  const others = all.filter((p) => !(p.kind === post.kind && p.key === post.key));
  const same = others.filter((p) => post.group && p.group?.id === post.group.id);
  const rest = others.filter((p) => !same.includes(p));
  return [...same, ...rest].slice(0, 3);
}

export default async function CommunityPostPage({ params }: { params: Promise<Params> }): Promise<React.ReactElement> {
  if (!UX_V1) notFound();
  const p = await params;
  const { post, likes, features } = await load(p);
  if (!post) notFound();
  const more = await loadMore(features, post);

  return (
    <UxPage width="text" className="p8-page p8-post-page">
      <P8ViewerProvider>
        <PostView post={post} more={more} likesLive={likes} />
      </P8ViewerProvider>
    </UxPage>
  );
}
