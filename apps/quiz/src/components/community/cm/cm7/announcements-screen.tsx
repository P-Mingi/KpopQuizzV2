// CM-7: Announcements (prototype scrAnn). Posts of the team, newest first, the pinned one on top. Each shows its real hearts and comments; "Comments closed" only when the post is locked.
// Nothing here is an example: no post means the empty line, and the screen never invents a date, a count or a closing time.

import Link from 'next/link';

import { itemCount } from '@/lib/community/floors';

import { HeartButton } from '../post/heart-button';

import { Ic } from './icons';
import { ScreenHead } from './screen-head';

import '@/styles/community/spaces.css';
import '@/styles/community/cm7.css';

import type { CmPostCard } from '@/lib/community/contract.types';

const dayLabel = (iso: string): string => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));

export function AnnouncementsScreen({ slug, posts }: { slug: string; posts: CmPostCard[] | null }): React.ReactElement {
  const list = (posts ?? []).filter((p) => p.status === 'visible').sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.created_at) - Date.parse(a.created_at));
  return (
    <div className="cms-root cm7" data-testid="announcements">
      <ScreenHead title="Announcements" sub="Only the team posts here" icon="mega" />
      <main className="cm7-main">
        <div className="cm7-callout"><Ic name="lock" size="s" /><span><b>Only the team can post.</b> You can react, and comment on a post while its comments are open.</span></div>
        {posts === null ? (
          <div className="cms-card cm7-ask"><b>We could not load the announcements.</b><p>Nothing was lost. Reload the page in a moment.</p></div>
        ) : list.length === 0 ? (
          <div className="cms-card cm7-ask"><b>No announcements yet.</b><p>When the team posts, it shows here first.</p></div>
        ) : (
          <div className="cm7-anns">
            {list.map((p) => {
              const n = itemCount(p.comment_count);
              return (
                <article className="cm7-post" key={p.id}>
                  <div className="ph1">
                    <span className="cm7-team" aria-hidden="true">T</span><b>Team</b><span>{dayLabel(p.created_at)}</span>
                    {p.pinned ? <span className="cm7-tag">Pinned</span> : null}
                  </div>
                  <h3><Link href={`/community/${slug}/p/${p.id}-${p.slug}`}>{p.title}</Link></h3>
                  {p.excerpt ? <p>{p.excerpt}</p> : null}
                  <div className="cm7-acts">
                    <HeartButton type="post" id={p.id} count={p.heart_count} hearted={p.hearted} returnTo={`/community/${slug}`} label="Love" className="cm7-act" />
                    {p.locked
                      ? <span className="cm7-lock cm7-pad"><Ic name="lock" size="xs" />Comments closed</span>
                      : <Link className="cm7-act cm7-cm" href={`/community/${slug}/p/${p.id}-${p.slug}`}><Ic name="reply" size="xs" />{n === null ? 'Comments' : `${n} comments`}</Link>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
