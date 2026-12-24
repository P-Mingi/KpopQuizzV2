'use client';

// CM-7: News (prototype scrNews). The page renders the frame only: head, the "AI-assisted, reviewed by the team" chip, "Official sources only, no rumours". The stories are fetched
// when the fan taps "Show today's news" and not before (nothing is read on page load). After the tap: the stories of the day, each with its source link and "Wrong information?",
// the real hearts and comments of the post. No post yet, or a failed read, says so; no story is ever made up. `initial` lets a test or a capture start from a loaded answer.

import Link from 'next/link';
import { useState } from 'react';

import { call } from '@/lib/community/client';
import { itemCount } from '@/lib/community/floors';
import { newsDayLabel } from '@/lib/community/news-doc';

import { HeartButton } from '../post/heart-button';
import { ReportSheet } from '../safety/report-sheet';
import { useCmViewer } from '../viewer';

import { Ic } from './icons';
import { ScreenHead } from './screen-head';

import '@/styles/community/spaces.css';
import '@/styles/community/cm7.css';

import type { NewsAnswer } from '@/lib/community/server/news';

type Phase = 'idle' | 'loading' | 'done' | 'error';

export function NewsScreen({ spaceId, initial }: { spaceId: number; initial?: NewsAnswer | undefined }): React.ReactElement {
  const v = useCmViewer();
  const [phase, setPhase] = useState<Phase>(initial ? 'done' : 'idle');
  const [data, setData] = useState<NewsAnswer | null>(initial ?? null);
  const [report, setReport] = useState(false);

  async function show(): Promise<void> {
    setPhase('loading');
    const r = await call<NewsAnswer>('GET', '/api/community/news');
    if (r.ok) { setData(r.data); setPhase('done'); } else setPhase('error');
  }

  const post = data?.post ?? null;
  const stories = data?.stories ?? [];
  const day = post ? newsDayLabel(post.created_at) : '';
  const comments = post ? itemCount(post.comment_count) : null;

  return (
    <div className="cms-root cm7" data-testid="news">
      <ScreenHead title="News" sub="One post a day, reviewed by the team" icon="news" />
      <main className="cm7-main">
      <div className="stamp">{day ? <><b>{day}</b><span className="dot" /></> : null}Today in K-pop</div>
      <h1 className="cm7-t">Today in K-pop</h1>
      <div className="cm7-chips">
        <span className="cm7-aib"><Ic name="sparkle" size="xs" />AI-assisted, reviewed by the team</span>
        <span className="cm7-lock">Official sources only, no rumours</span>
      </div>

      {phase === 'done' && stories.length > 0 ? (
        <div className="cms-card cm7-news" data-testid="news-stories">
          {stories.map((s) => (
            <div className="cm7-nitem" key={s.title}>
              <h3>{s.title}</h3>
              {s.text ? <p>{s.text}</p> : null}
              <div className="cm7-srcs">
                {s.source ? <a href={s.source.href} target="_blank" rel="noopener noreferrer nofollow"><Ic name="link" size="xs" />Source: {s.source.label}</a> : null}
                {post ? <button type="button" className="wr" onClick={() => setReport(true)}><Ic name="flag" size="xs" />Wrong information?</button> : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="cms-card cm7-ask" data-testid="news-ask">
          {phase === 'done' ? (
            <>
              <b>No news yet today.</b>
              <p>The team has not posted today. The day&apos;s stories appear here as soon as they do.</p>
            </>
          ) : phase === 'error' ? (
            <>
              <b>We could not load the news.</b>
              <p>Nothing was lost. Try again in a moment.</p>
              <button type="button" className="cms-btn ink sm" onClick={() => void show()}>Try again</button>
            </>
          ) : (
            <>
              <b>The stories of the day</b>
              <p>Short, sourced, and posted by the team once a day. Nothing is loaded until you ask.</p>
              <button type="button" className="cms-btn ink" disabled={phase === 'loading'} onClick={() => void show()}>{phase === 'loading' ? 'Loading' : "Show today's news"}</button>
            </>
          )}
        </div>
      )}

      {phase === 'done' && post ? (
        <div className="cm7-acts" data-testid="news-acts">
          <HeartButton type="post" id={post.id} count={post.heart_count} hearted={post.hearted} returnTo={`/community/${post.space_slug}`} label="Love" className="cm7-act" />
          <Link className="cm7-act cm7-cm" href={`/community/${post.space_slug}/p/${post.id}-${post.slug}`}><Ic name="reply" size="s" />{comments === null ? 'Comments' : `${comments} comments`}</Link>
          {post.locked ? <span className="cm7-lock cm7-push"><Ic name="lock" size="xs" />Comments closed</span> : null}
        </div>
      ) : null}

      {post ? <ReportSheet open={report} onClose={() => setReport(false)} targetType="post" targetId={String(post.id)} spaceId={spaceId} signedIn={v.status === 'in'} onReported={() => setReport(false)} /> : null}
      </main>
    </div>
  );
}
