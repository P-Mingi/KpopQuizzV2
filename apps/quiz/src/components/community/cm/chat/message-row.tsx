'use client';

// COMMUNITY-1 lane B (plan 8.1, boards S06 and S07): one message. Avatar, handle, staff flair, time, "edited", the reply quote, the
// body, one GIF, a quiz or result card, the reactions, the hover bar (Reply, React, More) and, on a phone, swipe right to reply and a
// long press for the menu. A deleted or hidden message is a tombstone; a muted fan's message is collapsed; a held message is the
// author's alone, with its note.

import { memo, useRef, useState } from 'react';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { GifTile } from '../gifs/gif-tile';
import { QuizCard, ResultCard } from './cards';
import { CHAT } from './copy';
import { IcMore, IcReply, IcShield, IcSmile, IcTrash } from './icons';
import { MessageBody } from './message-body';
import { ReactionBar, ReactionPicker } from './reaction-bar';
import { ReplyQuote } from './reply-quote';
import { HeldMessageNote } from './small';

import type { CmAuthor, CmMessageView } from '@/lib/community/contract.types';
import type { Reaction } from '@/lib/community/types';

export interface RowCtx {
  me: string;
  meHandle: string;
  autoplay: boolean;
  canReact: boolean;
  muted: ReadonlySet<string>;
  /** `/community/notices/{id}` of this site. */
  noticeHref: (id: number) => string;
  onReply: (m: CmMessageView) => void;
  onReact: (m: CmMessageView, r: Reaction, on: boolean) => void;
  onReactors: (m: CmMessageView, r: Reaction) => void;
  onMenu: (m: CmMessageView, mode: 'popover' | 'sheet', anchor: HTMLElement | null) => void;
  onJump: (id: number) => void;
  onUnmute: (userId: string) => void;
  onAuthorClick?: ((userId: string) => void) | undefined;
  /** Lane C's ProfileCard wraps the name and the avatar (a popover on desktop, a sheet on a phone). */
  renderAuthor?: ((author: CmAuthor, trigger: React.ReactNode) => React.ReactNode) | undefined;
}

const time = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

export const MessageRow = memo(function MessageRow({ m, ctx, mentioned }: { m: CmMessageView; ctx: RowCtx; mentioned: boolean }): React.ReactElement {
  const [pick, setPick] = useState(false);
  const [showMuted, setShowMuted] = useState(false);
  const rowRef = useRef<HTMLLIElement>(null);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const press = useRef<number | null>(null);

  if (m.status === 'deleted' || m.status === 'hidden') {
    const hidden = m.status === 'hidden';
    return (
      <li className="cmc-row cmc-tomb" data-id={m.id} data-status={m.status} id={`m${m.id}`}>
        {hidden ? <IcShield size={16} /> : <IcTrash size={16} />}
        <span>{hidden ? CHAT.removed : CHAT.deleted}</span>
        <time dateTime={m.at}>{time(m.at)}</time>
        {hidden && m.notice_id ? <a href={ctx.noticeHref(m.notice_id)}>{m.rule ? `${m.rule}. ` : ''}{CHAT.seeWhy}</a> : null}
      </li>
    );
  }
  const a = m.author;
  if (a && ctx.muted.has(a.id) && !showMuted) {
    return (
      <li className="cmc-row cmc-muted" data-id={m.id} id={`m${m.id}`}>
        <span>{CHAT.mutedFan}</span><button type="button" onClick={() => setShowMuted(true)}>{CHAT.show}</button>
      </li>
    );
  }
  const onDown = (e: React.PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    press.current = window.setTimeout(() => { press.current = null; ctx.onMenu(m, 'sheet', rowRef.current); }, 480);
  };
  const clearPress = (): void => { if (press.current) { window.clearTimeout(press.current); press.current = null; } };
  const onMove = (e: React.PointerEvent): void => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x; const dy = Math.abs(e.clientY - start.current.y);
    if (Math.abs(dx) > 10 || dy > 10) clearPress();
    if (dx > 70 && dy < 24) { start.current = null; clearPress(); ctx.onReply(m); }
  };
  const onUp = (): void => { clearPress(); start.current = null; };
  const gif = m.gif;
  return (
    <li
      ref={rowRef} id={`m${m.id}`} data-id={m.id} data-seq={m.seq} data-status={m.status}
      className={`cmc-row${mentioned ? ' is-hl' : ''}${m.status === 'held' ? ' is-held' : ''}`}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === 'touch') e.preventDefault(); }}
    >
      {a && ctx.renderAuthor ? <span className="cmc-av">{ctx.renderAuthor(a, <UxAvatar name={a.name} src={a.avatar} size={36} />)}</span> : (
        <button type="button" className="cmc-av" onClick={() => a && ctx.onAuthorClick?.(a.id)} aria-label={a ? `${a.handle} profile` : 'Profile'} tabIndex={ctx.onAuthorClick ? 0 : -1}>
          <UxAvatar name={a?.name ?? '?'} src={a?.avatar ?? null} size={36} />
        </button>
      )}
      <div className="cmc-main">
        <div className="cmc-head">
          {a && ctx.renderAuthor ? <span className="cmc-who">{ctx.renderAuthor(a, `@${a.handle}`)}</span> : <button type="button" className="cmc-who" onClick={() => a && ctx.onAuthorClick?.(a.id)}>@{a?.handle ?? 'unknown'}</button>}
          {a?.flair ? <span className={`cmc-flair cmc-flair-${a.flair.toLowerCase()}`}>{a.flair}</span> : null}
          <time dateTime={m.at}>{time(m.at)}</time>
          {m.edited_at ? <span className="cmc-edited">· {CHAT.edited}</span> : null}
        </div>
        {m.reply ? <ReplyQuote reply={m.reply} onJump={ctx.onJump} /> : null}
        {m.body ? <MessageBody body={m.body} entities={m.entities} /> : null}
        {gif ? <GifTile gif={gif} autoplay={ctx.autoplay} /> : null}
        {m.kind === 'quiz_card' && m.embed?.kind === 'quiz' ? <QuizCard embed={m.embed} /> : null}
        {m.kind === 'result_card' && m.embed?.kind === 'result' ? <ResultCard embed={m.embed} handle={a?.handle ?? 'a fan'} /> : null}
        {m.status === 'held' ? <HeldMessageNote /> : null}
        {m.status === 'visible' ? <ReactionBar m={m} disabled={!ctx.canReact} onToggle={(r, on) => ctx.onReact(m, r, on)} onReactors={(r) => ctx.onReactors(m, r)} /> : null}
      </div>
      {m.status === 'visible' ? (
        <div className="cmc-hover" role="toolbar" aria-label="Message actions">
          <button type="button" aria-label={CHAT.menuReply} onClick={() => ctx.onReply(m)}><IcReply size={18} /></button>
          {ctx.canReact ? <button type="button" aria-label={CHAT.react} aria-expanded={pick} aria-haspopup="true" onClick={() => setPick(!pick)}><IcSmile size={18} /></button> : null}
          <button type="button" aria-label={CHAT.moreActions} aria-haspopup="menu" onClick={(e) => ctx.onMenu(m, 'popover', e.currentTarget)}><IcMore size={18} /></button>
          {pick ? <div className="cmc-pickpop"><ReactionPicker mine={m.mine_reactions} onPick={(r, on) => { ctx.onReact(m, r, on); setPick(false); }} /></div> : null}
        </div>
      ) : null}
    </li>
  );
});
