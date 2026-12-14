'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { ShareSheet } from '@/components/ux-v1/share-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { takePendingAction } from '@/lib/ux-v1/a0/pending-action';
import { reportLimitText } from '@/lib/ux-v1/p8/retry-after';

import { likeKey, useP8Viewer, useRequireAuth } from './viewer';

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub, so the code is today's; '/anime' on the anime build).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

// The community's small write controls. Every write goes through an EXISTING
// endpoint with its existing payload (data-safety 3):
//   blog heart     POST /api/verse/essays/reactions { essay_id }        (toggle)
//   other hearts   POST /api/ux-v1/p8/like { target_type, target_id }  (pending store: 503 until applied)
//   cheer          POST /api/cheer { event_id }                        (one way)
//   follow         POST /api/follow { username, action }
//   report         POST /api/verse/flags { target_type, target_id, reason } (Verse thread: its opening post)
// Guests get the sign-in sheet; the action resumes after sign-in.

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; retryAfter: string | null }> {
  try {
    const r = await fetch(BASE_PATH ? BASE_PATH + url : url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok, status: r.status, data, retryAfter: r.headers.get('Retry-After') };
  } catch {
    return { ok: false, status: 0, data: {}, retryAfter: null };
  }
}

/* ------------------------------------------------------------------- heart --- */

interface LikeProps {
  /** community_likes target type, or 'essay' for a blog (verse_essay_reactions). */
  type: string;
  id: string;
  count: number;
  /** 'post' = 36px action pill (post cards); 'comment' = small heart + count. */
  variant?: 'post' | 'comment';
  label?: string;
}

export function LikeButton({ type, id, count, variant = 'post', label }: LikeProps): React.ReactElement {
  const v = useP8Viewer();
  const toast = useUxToast();
  const requireAuth = useRequireAuth();
  const key = likeKey(type, id);
  const pressed = v.liked.has(key);
  const [n, setN] = useState(count);
  const [busy, setBusy] = useState(false);
  const pendingId = `p8-like:${key}`;

  const toggle = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const on = !pressed;
    v.setLiked(key, on);
    setN((c) => Math.max(0, c + (on ? 1 : -1)));
    const res = type === 'essay'
      ? await postJson('/api/verse/essays/reactions', { essay_id: Number(id) })
      : await postJson('/api/ux-v1/p8/like', { target_type: type, target_id: id });
    setBusy(false);
    if (!res.ok) {
      v.setLiked(key, !on);
      setN((c) => Math.max(0, c + (on ? -1 : 1)));
      toast(res.status === 503 ? 'Likes are coming soon.' : 'That did not work. Try again.');
      return;
    }
    if (typeof res.data.count === 'number') setN(res.data.count);
    if (typeof res.data.mine === 'boolean') v.setLiked(key, res.data.mine);
  };

  // Resume after sign-in (the sheet stored this heart before leaving).
  useEffect(() => {
    if (!v.signedIn) return;
    if (takePendingAction(pendingId)) void toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the session is known
  }, [v.signedIn]);

  const onClick = (): void => requireAuth({ title: 'Sign in to like', sub: 'Your hearts show on your passport. No password needed.', action: { id: pendingId } }, () => { void toggle(); });
  const name = label ?? (pressed ? 'Unlike' : 'Like');
  if (variant === 'comment') {
    return (
      <button type="button" className="p8-lk" aria-pressed={pressed} aria-label={`${name}, ${n} ${n === 1 ? 'like' : 'likes'}`} onClick={onClick} disabled={busy}>
        <Icon name="heart" /><span>{n}</span>
      </button>
    );
  }
  return (
    <button type="button" className="ux-pa2" aria-pressed={pressed} aria-label={`${name}, ${n} ${n === 1 ? 'like' : 'likes'}`} onClick={onClick} disabled={busy}>
      <Icon name="heart" /><span>{n}</span>
    </button>
  );
}

/* ------------------------------------------------------------------- share --- */

export function ShareButton({ path, title, line2, image }: { path: string; title: string; line2: string; image?: string | null }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(path);
  useEffect(() => { setUrl(`${window.location.origin}${BASE_PATH}${path}`); }, [path]);
  return (
    <>
      <button type="button" className="ux-pa2" style={{ marginLeft: 'auto' }} aria-label="Share" onClick={() => setOpen(true)}>
        <Icon name="share" />
      </button>
      <ShareSheet open={open} onClose={() => setOpen(false)} title="Share this post" url={url} text={title} preview={{ image: image ?? null, line1: title, line2 }} />
    </>
  );
}

/* ------------------------------------------------------------------- cheer --- */

export function CheerButton({ eventId, count, who }: { eventId: number; count: number; who: string }): React.ReactElement {
  const v = useP8Viewer();
  const toast = useUxToast();
  const requireAuth = useRequireAuth();
  const [on, setOn] = useState(false);
  const [n, setN] = useState(count);
  const pendingId = `p8-cheer:${eventId}`;

  const cheer = async (): Promise<void> => {
    if (on) return;
    setOn(true);
    setN((c) => c + 1);
    const res = await postJson('/api/cheer', { event_id: eventId });
    if (!res.ok) { setOn(false); setN((c) => Math.max(0, c - 1)); toast('That did not work. Try again.'); return; }
    if (typeof res.data.count === 'number') setN(res.data.count);
    toast(`You cheered ${who}`);
  };

  useEffect(() => {
    if (!v.signedIn) return;
    if (takePendingAction(pendingId)) void cheer();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the session is known
  }, [v.signedIn]);

  return (
    <button
      type="button"
      className="p8-cheer"
      aria-pressed={on}
      aria-label={on ? `Cheered ${who}${n > 1 ? `, ${n} cheers` : ''}` : `Cheer ${who}${n > 0 ? `, ${n} ${n === 1 ? 'cheer' : 'cheers'}` : ''}`}
      onClick={() => requireAuth({ title: 'Sign in to cheer', sub: 'Cheer a fan on the live feed. No password needed.', action: { id: pendingId } }, () => { void cheer(); })}
    >
      <Icon name="heart" />
    </button>
  );
}

/* ------------------------------------------------------------------ follow --- */

export function FollowButton({ username }: { username: string }): React.ReactElement | null {
  const v = useP8Viewer();
  const toast = useUxToast();
  const requireAuth = useRequireAuth();
  const [busy, setBusy] = useState(false);
  const on = v.following.has(username);
  const pendingId = `p8-follow:${username}`;

  const toggle = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const next = !on;
    v.setFollowing(username, next);
    const res = await postJson('/api/follow', { username, action: next ? 'follow' : 'unfollow' });
    setBusy(false);
    if (!res.ok) { v.setFollowing(username, !next); toast('That did not work. Try again.'); return; }
    toast(next ? `You follow ${username}` : 'Unfollowed');
  };

  useEffect(() => {
    if (!v.signedIn) return;
    if (takePendingAction(pendingId) && !v.following.has(username)) void toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the session is known
  }, [v.signedIn]);

  if (v.username && v.username === username) return null; // never follow yourself
  return (
    <button
      type="button"
      className="ux-btn ux-btn-ghost ux-btn-sm p8-follow"
      aria-pressed={on}
      disabled={busy}
      onClick={() => requireAuth({ title: `Sign in to follow ${username}`, sub: 'Their posts show in your Following tab. No password needed.', action: { id: pendingId } }, () => { void toggle(); })}
    >
      {on ? 'Following' : 'Follow'}
    </button>
  );
}

/* ------------------------------------------------------------------ report --- */

/** v12: a vote comment of the daily debate is reported by its uuid (`ref`, target_ref). */
export type ReportTarget =
  | { type: 'comment' | 'thread' | 'essay' | 'debate' | 'challenge' | 'reply'; id: number }
  | { type: 'debate_vote'; ref: string };

/** Report a post or a reply (POST /api/verse/flags). A Verse thread reports its opening post
 *  (`commentId`, as before). v12 community content passes a `target`: one report per account
 *  (409 already_reported), and the 3rd report by 3 different accounts hides the content for
 *  everyone (the answer says hidden: the page then refreshes without it). */
export function ReportButton({ commentId, target, variant = 'post' }: { commentId?: number; target?: ReportTarget; variant?: 'post' | 'comment' }): React.ReactElement {
  const toast = useUxToast();
  const requireAuth = useRequireAuth();
  const router = useRouter();
  const [done, setDone] = useState(false);
  const t: ReportTarget | null = target ?? (commentId ? { type: 'comment', id: commentId } : null);
  const report = async (): Promise<void> => {
    if (done || !t) return;
    const res = await postJson('/api/verse/flags', t.type === 'debate_vote'
      ? { target_type: 'debate_vote', target_id: 0, target_ref: t.ref, reason: 'Reported from the community' }
      : { target_type: t.type, target_id: t.id, reason: 'Reported from the community' });
    if (res.status === 409) { setDone(true); toast('You already reported this.'); return; }
    // UX-1 W15: the 429 says when, from the route's Retry-After
    if (!res.ok) { toast(res.status === 429 ? reportLimitText(res.retryAfter) : 'That did not work. Try again.'); return; }
    setDone(true);
    if (res.data.hidden === true) {
      toast(variant === 'post' ? 'Thanks. This post is now hidden.' : 'Thanks. This reply is now hidden.');
      if (variant === 'post') router.push('/community'); else router.refresh();
      return;
    }
    toast('Thanks for the report.');
  };
  const onClick = (): void => requireAuth({ title: 'Sign in to report', sub: 'Reports go to the moderators. No password needed.' }, () => { void report(); });
  if (variant === 'comment') {
    return <button type="button" onClick={onClick} disabled={done} aria-label={done ? 'Reported' : 'Report this reply'}>{done ? 'Reported' : 'Report'}</button>;
  }
  return (
    <button
      type="button"
      className="ux-pa2"
      aria-label={done ? 'Reported' : 'Report'}
      disabled={done}
      onClick={onClick}
    >
      <Icon name="flag" />
    </button>
  );
}
