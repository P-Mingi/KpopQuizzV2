import Link from 'next/link';

import { TeamTag } from '@/components/ux-v1/team';
import { getEditorialLive } from '@/lib/editorial/live';
import { safeFetch } from '@/lib/error-handling';
import { getP8Features, NO_FEATURES } from '@/lib/ux-v1/p8/features';
import { feedSources, getP8Groups } from '@/lib/ux-v1/p8/feed';
import { verseScope } from '@/lib/ux-v1/p8/verse-gate';

import type { FeedPost } from '@/lib/ux-v1/p8/types';

// The labelled "From the Team" strip of the community home (board S02): up to 3 editorial posts, each with its Team tag. The nine Team
// accounts appear nowhere else in a space (they never join, like, reply, vote or react); this strip is the only place they show.
export async function TeamStrip(): Promise<React.ReactElement | null> {
  const [features, groups] = await Promise.all([safeFetch(getP8Features(), NO_FEATURES, '[cm] features'), safeFetch(getP8Groups(), [], '[cm] groups')]);
  const src = feedSources(features, verseScope(groups), Date.now(), await getEditorialLive());
  const posts = await safeFetch<FeedPost[]>(src.editorial, [], '[cm] team posts', 8000);
  if (posts.length === 0) return null;
  return (
    <section aria-labelledby="cm-team">
      <h2 id="cm-team" className="cm-h3" style={{ marginBottom: 8 }}>From the Team</h2>
      <ul className="cm-list">
        {posts.slice(0, 3).map((p) => <li key={p.key} style={{ padding: '10px 0' }}><TeamTag /> <Link href={p.href}>{p.title}</Link></li>)}
      </ul>
    </section>
  );
}
