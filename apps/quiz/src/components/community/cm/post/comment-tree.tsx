'use client';

// COMMUNITY-1, lane C (CMC). CommentTree, CommentRow and CommentComposer (plan 8.3, board S09, S40 comments):
//   3 visible levels (depth 0 to 2), a reply to level 3 attaches to level 3 with "replying to @name", branches fold
//   ("7 replies hidden · Show"), "N more replies" loads the rest, a hidden comment keeps its place as "Removed by a moderator",
//   Top or New, 2,000 characters with the counter from 1,800, a guest opens the sign-in sheet, a locked post says so, the filters'
//   message and spans keep the text in the box, the private care card shows to the author only.

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { Icon } from '@/components/ux-v1/icon';
import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';
import { CARE_CARD } from '@/lib/community/filters/messages';
import { agoShort } from '@/lib/community/floors';
import { SIZES } from '@/lib/community/limits';

import { avatarTone } from '../avatar-tone';
import { ProfileCard } from '../people/profile-card';
import { ReportButton } from '../people/report-button';
import { Banner, EmptyState } from '../ui';
import { useCmViewer } from '../viewer';

import { GifAttachment } from '../gifs/gif-attachment';
import { GifButton } from '../gifs/gif-button';
import { GifListProvider, GifTile } from '../gifs/gif-tile';

import { HeartButton } from './heart-button';
import { RichText } from './rich-text';

import type { CmCommentOut, CmCommentPage, GifItem } from '@/lib/community/contract.types';
import type { GifProvider } from '@/lib/community/types';
import type { AttachedGif } from '../gifs/gif-attachment';

// Lane B's picker: loaded on the first open only (the same way chat/composer.tsx does).
const GifPicker = dynamic(() => import('../gifs/gif-picker'), { ssr: false });

interface TreeProps { spaceId: number; gifProvider: GifProvider | null; postId: number; initial: CmCommentPage | null; locked: boolean; returnTo: string; nowMs: number; loadFailed?: boolean; /** "STAY space": the where of the report sheet. */ spaceName?: string }

export function CommentTree({ spaceId, gifProvider, postId, initial, locked, returnTo, nowMs, loadFailed, spaceName }: TreeProps): React.ReactElement {
  const [page, setPage] = useState<CmCommentPage | null>(initial);
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [failed, setFailed] = useState(Boolean(loadFailed));
  const [busy, setBusy] = useState(false);
  /** The comment the bar below answers ("Replying to @name"); null: a new top level comment. */
  const [reply, setReply] = useState<{ id: number; handle: string | null } | null>(null);
  const total = page?.total ?? 0;

  const reload = useCallback(async (s: 'top' | 'new') => {
    setBusy(true);
    const r = await call<CmCommentPage>('GET', `/api/community/posts/${postId}/comments?sort=${s}`);
    setBusy(false);
    if (r.ok) { setPage(r.data); setFailed(false); } else setFailed(true);
  }, [postId]);

  function added(c: CmCommentOut): void {
    setPage((p) => {
      if (!p) return { comments: [c], next_cursor: null, total: 1 };
      if (c.parent_id === null) return { ...p, comments: sort === 'new' ? [c, ...p.comments] : [...p.comments, c], total: p.total + 1 };
      const put = (list: CmCommentOut[]): CmCommentOut[] => list.map((x) => (x.id === c.parent_id ? { ...x, children: [...x.children, c] } : { ...x, children: put(x.children) }));
      return { ...p, comments: put(p.comments), total: p.total + 1 };
    });
  }

  return (
    <section className="cm-comments" aria-labelledby="cm-comments-h" data-testid="comment-tree">
      <div className="cm-row cm-comments-hd">
        <h2 id="cm-comments-h" className="cm-h2" style={{ margin: 0 }}>Comments{total >= 1 ? ` \u00b7 ${total.toLocaleString('en-GB')}` : ''}</h2>
        <span className="cm-spacer" />
        <div role="group" aria-label="Sort comments" className="cm-row-wrap">
          {(['top', 'new'] as const).map((s) => (
            <button key={s} type="button" className="ux-chip" aria-pressed={sort === s} disabled={busy} onClick={() => { setSort(s); void reload(s); }}>{s === 'top' ? 'Top' : 'New'}</button>
          ))}
        </div>
      </div>
      {locked ? (
        <Banner icon="shield"><p><b>Comments are closed on this post.</b></p><p className="cm-small cm-muted">Existing comments stay readable. Hearts still work.</p></Banner>
      ) : null}
      {failed ? (
        <div className="cm-empty" role="alert"><b>We could not load the comments. Try again.</b><UxButton variant="ghost" size="sm" onClick={() => void reload(sort)}>Try again</UxButton></div>
      ) : !page || page.comments.length === 0 ? (
        <EmptyState title="Be the first to comment." />
      ) : (
        <GifListProvider>
          {page.comments.map((c) => <CommentNode key={c.id} c={c} postId={postId} locked={locked} returnTo={returnTo} nowMs={nowMs} onReply={setReply} {...(spaceName ? { spaceName } : {})} />)}
          {page.next_cursor ? <MoreTop postId={postId} cursor={page.next_cursor} sort={sort} onMore={(more) => setPage((p) => (p ? { ...p, comments: [...p.comments, ...more.comments], next_cursor: more.next_cursor } : more))} /> : null}
        </GifListProvider>
      )}
      {locked ? null : (
        <div className="cm-comp" data-testid="comment-bar">
          {reply ? (
            <div className="cm-replyb" data-testid="reply-bar">
              <span>Replying to <b>{reply.handle ? `@${reply.handle}` : 'a fan'}</b></span>
              <button type="button" className="cm-iconbtn" aria-label="Cancel reply" onClick={() => setReply(null)}><Icon name="x" size="sm" /></button>
            </div>
          ) : null}
          <CommentComposer spaceId={spaceId} gifProvider={gifProvider} postId={postId} parentId={reply?.id ?? null} returnTo={returnTo} replyTo={reply?.handle ?? null} onAdded={(c) => { added(c); setReply(null); }} />
        </div>
      )}
    </section>
  );
}

function MoreTop({ postId, cursor, sort, onMore }: { postId: number; cursor: string; sort: string; onMore: (p: CmCommentPage) => void }): React.ReactElement {
  return <UxButton variant="ghost" size="sm" onClick={() => { void call<CmCommentPage>('GET', `/api/community/posts/${postId}/comments?sort=${sort}&cursor=${encodeURIComponent(cursor)}`).then((r) => { if (r.ok) onMore(r.data); }); }}>Show more comments</UxButton>;
}

function CommentNode({ c, postId, locked, returnTo, nowMs, onReply, spaceName }: { spaceName?: string; c: CmCommentOut; postId: number; locked: boolean; returnTo: string; nowMs: number; onReply: (to: { id: number; handle: string | null }) => void }): React.ReactElement {
  const [folded, setFolded] = useState(false);
  /** Replies loaded by "N more replies"; the ones the page already holds come from the props, so a new reply shows at once. */
  const [loaded, setLoaded] = useState<CmCommentOut[]>([]);
  const [more, setMore] = useState(c.more_children);
  const have = new Set(c.children.map((k) => k.id));
  const kids = [...c.children, ...loaded.filter((k) => !have.has(k.id))];
  const known = kids.length;

  async function loadMore(): Promise<void> {
    const r = await call<{ comments: CmCommentOut[]; next_cursor: string | null }>('GET', `/api/community/posts/${postId}/comments?parent=${c.id}`);
    if (!r.ok) return;
    setLoaded(r.data.comments);
    setMore(0);
  }

  return (
    <div>
      <CommentRow c={c} locked={locked} returnTo={returnTo} nowMs={nowMs} {...(spaceName ? { spaceName } : {})} onReply={() => onReply({ id: c.id, handle: c.author?.handle ?? null })} />
      {known > 0 || more > 0 ? (
        <div>
          {known > 2 ? <button type="button" className="cm-link-btn" style={{ marginLeft: (c.depth + 1) * 36 }} aria-expanded={!folded} onClick={() => setFolded((f) => !f)}>{folded ? `${known} replies hidden · Show` : 'Hide replies'}</button> : null}
          {folded ? null : kids.map((k) => <CommentNode key={k.id} c={k} postId={postId} locked={locked} returnTo={returnTo} nowMs={nowMs} onReply={onReply} {...(spaceName ? { spaceName } : {})} />)}
          {!folded && more > 0 ? <button type="button" className="cm-link-btn" style={{ marginLeft: (c.depth + 1) * 36 }} onClick={() => void loadMore()}>{`${more} more ${more === 1 ? 'reply' : 'replies'}`}</button> : null}
        </div>
      ) : null}
    </div>
  );
}

export function CommentRow({ c, locked, returnTo, nowMs, onReply, spaceName }: { spaceName?: string; c: CmCommentOut; locked: boolean; returnTo: string; nowMs: number; onReply: () => void }): React.ReactElement {
  const viewer = useCmViewer();
  const autoplay = viewer.status === 'in' ? viewer.me.prefs.gif_autoplay : true;
  if (c.status === 'hidden' || c.status === 'deleted') {
    return (
      <div className="cm-comment" data-depth={c.depth} data-testid="comment-tomb">
        <p className="cm-tomb" style={{ margin: 0 }}>
          {c.status === 'hidden' ? 'Removed by a moderator' : 'Comment deleted'}
          {c.status === 'hidden' && c.notice_id !== null ? <> {'·'} <Link href={`/community/notices/${c.notice_id}`}>See why</Link></> : null}
        </p>
      </div>
    );
  }
  const a = c.author;
  return (
    <div className="cm-comment" data-depth={c.depth} id={`c-${c.id}`} data-testid="comment-row">
      <UxAvatar name={a?.name ?? a?.handle ?? '?'} src={a?.avatar ?? null} size={c.depth === 0 ? 32 : 26} className={avatarTone(a?.handle)} />
      <div className="cm-comment-body">
        <div className="cm-meta">
          {a ? <ProfileCard author={a}>@{a.handle}</ProfileCard> : <span>Fan</span>}
          {a?.flair ? <span className="cm-flair cm-flair-staff">{a.flair}</span> : null}
          <span suppressHydrationWarning>{agoShort(Date.parse(c.at), nowMs)}</span>
          {c.edited_at ? <span>edited</span> : null}
          {c.status === 'held' ? <span className="cm-pill cm-pill-warn">Waiting for a moderator. Only you can see it.</span> : null}
        </div>
        {c.reply_to && c.depth >= 1 ? <div className="cm-reply-to">replying to <Link href={`/u/${encodeURIComponent(c.reply_to.handle)}`}>@{c.reply_to.handle}</Link></div> : null}
        {c.body ? <p className="cm-comment-text"><RichText body={c.body} entities={c.entities} /></p> : null}
        {c.gif ? <GifTile gif={c.gif} autoplay={autoplay} size="chat" /> : null}
        <div className="cm-row-wrap cm-ca">
          <HeartButton type="comment" id={c.id} count={c.heart_count} hearted={c.hearted} returnTo={returnTo} compact />
          {locked ? null : <button type="button" className="cm-link-btn" onClick={onReply}>Reply</button>}
          <ReportButton iconOnly targetType="comment" targetId={c.id} {...(a ? { context: { name: a.name || a.handle, handle: a.handle, ...(spaceName ? { where: `in ${spaceName}` } : {}) } } : {})} />
        </div>
      </div>
    </div>
  );
}

/** The draft with the mention of the comment answered: the old @name leaves, the new one goes first, the rest of the text stays. */
export function withMention(text: string, before: string | null, next: string | null): string {
  let rest = text;
  if (before && rest.startsWith(`@${before} `)) rest = rest.slice(before.length + 2);
  else if (before && rest === `@${before}`) rest = '';
  if (next) return rest.startsWith(`@${next} `) ? rest : `@${next} ${rest}`;
  return rest;
}

export function CommentComposer({ spaceId, gifProvider, postId, parentId, replyTo, returnTo, onAdded }: { spaceId: number; gifProvider: GifProvider | null; postId: number; parentId: number | null; replyTo?: string | null; returnTo: string; onAdded: (c: CmCommentOut) => void }): React.ReactElement {
  const v = useCmViewer();
  const signIn = useSignIn();
  const toast = useUxToast();
  const [text, setText] = useState(replyTo ? `@${replyTo} ` : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState<'held' | 'care' | null>(null);
  const [gif, setGif] = useState<AttachedGif | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [gifNote, setGifNote] = useState(false);
  const gifBtn = useRef<HTMLButtonElement>(null);
  const max = SIZES.commentMaxChars;
  // The bar is one composer for the whole post: choosing a comment to answer fills the @name, cancelling empties it.
  // A draft is never wiped: choosing a comment to answer puts the @name in front of what is typed (and swaps the one of a previous choice); cancelling takes only that @name off.
  const mention = useRef<string | null>(replyTo ?? null);
  useEffect(() => {
    const before = mention.current;
    mention.current = replyTo ?? null;
    setText((t) => withMention(t, before, replyTo ?? null));
    if (replyTo) { setNote(null); setErr(''); }
  }, [replyTo, parentId]);

  if (v.status !== 'in') {
    return (
      <div className="cm-card" style={{ margin: '12px 0' }}>
        <p className="cm-h3" style={{ margin: 0 }}>Sign in to comment</p>
        <p className="cm-small cm-muted" style={{ margin: 0 }}>Reading stays open.</p>
        <div><UxButton variant="primary" size="sm" onClick={() => signIn({ title: 'Sign in to comment', returnTo: appHref(returnTo) })}>Sign in</UxButton></div>
      </div>
    );
  }

  async function send(): Promise<void> {
    setBusy(true); setErr(''); setNote(null);
    const r = await call<{ comment: CmCommentOut; held: boolean; care: boolean }>('POST', `/api/community/posts/${postId}/comments`, { ...(parentId ? { parent_id: parentId } : {}), ...(text.trim() ? { body: text.trim() } : {}), ...(gif ? { gif: { p: gif.item.p, id: gif.item.id, ...(gif.alt.trim() ? { alt: gif.alt.trim() } : {}), ...(gif.spoiler ? { spoiler: true } : {}) } } : {}) });
    setBusy(false);
    if (!r.ok) { setErr(errorText(r.error)); if (r.error.care) setNote('care'); return; }
    setText(''); setGif(null); onAdded(r.data.comment);
    if (r.data.held) setNote('held'); else if (r.data.care) setNote('care'); else toast('Comment posted');
  }

  const over = text.length > max;
  return (
    <form className="cm-stack cm-cbar" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (!busy && !over && (text.trim() || gif)) void send(); }}>
      <div className="cm-cbar-row">
        <label className="cm-cbar-field">
          <span className="cm-sr">{parentId ? 'Write a reply' : 'Add a comment'}</span>
          <textarea className="cm-textarea" rows={1} placeholder={parentId ? 'Write a reply' : 'Add a comment'} value={text} maxLength={max + 200} onChange={(e) => setText(e.target.value)} aria-invalid={Boolean(err)} />
        </label>
        {v.gifsOn && gifProvider ? (
          <>
            <GifButton ref={gifBtn} open={pickOpen} locked={v.me.spaces.find((x) => x.space_id === spaceId)?.tier === 'new'} full={gif !== null} onClick={() => { if (v.me.spaces.find((x) => x.space_id === spaceId)?.tier === 'new') { setGifNote(true); return; } setPickOpen((o) => !o); }} controls={`cm-gifs-${postId}-${parentId ?? 0}`} />
            {pickOpen ? <GifPicker open space={spaceId} provider={gifProvider} mode="popover" id={`cm-gifs-${postId}-${parentId ?? 0}`} onPick={(g: GifItem) => { setGif({ item: g, alt: g.alt, spoiler: false }); setPickOpen(false); }} onClose={() => setPickOpen(false)} /> : null}
          </>
        ) : null}
        <button type="submit" className="cm-sendb" aria-label="Post comment" disabled={busy || over || (!text.trim() && !gif)}><Icon name="right" /></button>
      </div>
      {gif ? <GifAttachment value={gif} onChange={setGif} onRemove={() => setGif(null)} /> : null}
      {text.length >= 1800 ? <span className={over ? 'cm-field-error' : 'cm-small cm-muted'}>{text.length} / {max}</span> : null}
      {gifNote ? <p className="cm-hint" role="status">You are new here: GIFs unlock after your first days.</p> : null}
      {err ? <p className="cm-field-error" role="alert">{err}</p> : null}
      {note === 'held' ? <Banner icon="clock">Waiting for a moderator. Only you can see it.</Banner> : null}
      {note === 'care' ? <Banner icon="heart" tone="ok"><p><b>{CARE_CARD.text}</b></p><p className="cm-small cm-muted">{CARE_CARD.note} {CARE_CARD.visibility}.</p></Banner> : null}
    </form>
  );
}
