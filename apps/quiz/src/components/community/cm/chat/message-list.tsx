'use client';

// COMMUNITY-1 lane B (plan 8.1 and 11.5.9): the scrolling list. Keeps the reader at the bottom while they are there, loads 50 older
// messages when they reach the top (the scroll position is kept), shows the unread divider, and above 200 rows renders only the
// window around the viewport (a spacer above and below; heights measured, 76 px estimated). 500 rows is the most the store keeps.

import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { VIRTUALISE_ABOVE } from '@/lib/community/chat-store';
import { layoutRows } from '@/lib/community/chat-layout';
import { GifTile } from '../gifs/gif-tile';
import { StickerMessage } from '../stickers/sticker-message';
import { CHAT } from './copy';
import { MessageBody } from './message-body';
import { MessageRow } from './message-row';
import { JoinLine, UnreadDivider } from './small';
import { QuizCard } from './cards';
import { TypingIndicator } from './typing-indicator';

import type { PendingRow, Row } from '@/lib/community/chat-store';
import type { RowCtx } from './message-row';

export interface MessageListHandle { toBottom: (smooth?: boolean) => void; scrollToId: (id: number) => boolean }

export interface MessageListProps {
  rows: Row[];
  ctx: RowCtx;
  me: { name: string; avatar: string | null; handle: string };
  unreadFromSeq: number | null;
  hasMoreBefore: boolean;
  onLoadOlder: () => void;
  onAtBottom: (b: boolean) => void;
  onRetry: (nonce: string) => void;
  onDiscard: (nonce: string) => void;
  label: string;
  /** Display names of the fans typing now. Empty or absent: no line (the room has no source for it yet). */
  typing?: readonly string[] | undefined;
  /** CM-3d: what opens the room, above the first message (the rules strip). */
  intro?: React.ReactNode;
}

const EST = 76;
/** Smooth scrolling only when the reader has not asked for reduced motion. */
const smoothOk = (): boolean => typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const OVERSCAN = 700;

export const MessageList = forwardRef<MessageListHandle, MessageListProps>(function MessageList({ rows, ctx, me, unreadFromSeq, hasMoreBefore, onLoadOlder, onAtBottom, onRetry, onDiscard, label, typing, intro }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const prevHeight = useRef(0);
  const heights = useRef(new Map<string, number>());
  const [, tick] = useState(0);
  const [range, setRange] = useState<[number, number]>([0, rows.length]);
  const virtual = rows.length > VIRTUALISE_ABOVE;

  const offsets = (): { top: number[]; total: number } => {
    const top: number[] = []; let t = 0;
    for (const r of rows) { top.push(t); t += heights.current.get(r.key) ?? EST; }
    return { top, total: t };
  };
  const compute = useCallback((): void => {
    const el = box.current;
    if (!el || !virtual) { setRange((r) => (r[0] === 0 && r[1] === rows.length ? r : [0, rows.length])); return; }
    const { top } = offsets();
    const a = el.scrollTop - OVERSCAN; const b = el.scrollTop + el.clientHeight + OVERSCAN;
    let s = 0; while (s < rows.length - 1 && top[s + 1]! < a) s++;
    let e = s; while (e < rows.length && top[e]! < b) e++;
    setRange((r) => (r[0] === s && r[1] === e ? r : [s, e]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, virtual]);

  const toBottom = useCallback((smooth = false): void => {
    const el = box.current; if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && smoothOk() ? 'smooth' : 'auto' });
    stick.current = true;
  }, []);
  useImperativeHandle(ref, () => ({
    toBottom,
    scrollToId: (id: number): boolean => {
      const el = box.current?.querySelector<HTMLElement>(`#m${id}`);
      if (!el) return false;
      el.scrollIntoView({ block: 'center', behavior: smoothOk() ? 'smooth' : 'auto' });
      el.classList.add('is-flash'); window.setTimeout(() => el.classList.remove('is-flash'), 1600);
      return true;
    },
  }), [toBottom]);

  // After every render: measure the visible rows, keep the bottom, keep the position after a prepend.
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    let changed = false;
    for (const n of el.querySelectorAll<HTMLElement>('[data-rk]')) {
      const k = n.dataset.rk!; const h = n.offsetHeight;
      if (h > 0 && heights.current.get(k) !== h) { heights.current.set(k, h); changed = true; }
    }
    if (stick.current) el.scrollTop = el.scrollHeight;
    else if (prevHeight.current && el.scrollHeight !== prevHeight.current && el.scrollTop < 200) el.scrollTop += el.scrollHeight - prevHeight.current;
    prevHeight.current = el.scrollHeight;
    if (changed && virtual) tick((n) => n + 1);
  });
  useLayoutEffect(() => { compute(); }, [compute]);

  const onScroll = (): void => {
    const el = box.current; if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (near !== stick.current) { stick.current = near; onAtBottom(near); }
    if (el.scrollTop < 120 && hasMoreBefore) { prevHeight.current = el.scrollHeight; onLoadOlder(); }
    compute();
  };

  const { top, total } = virtual ? offsets() : { top: [], total: 0 };
  const [s, e] = virtual ? range : [0, rows.length];
  const slice = rows.slice(s, e);
  const spaceTop = virtual ? (top[s] ?? 0) : 0;
  const spaceBottom = virtual ? Math.max(0, total - (top[e] ?? total)) : 0;
  const layout = useMemo(() => layoutRows(rows, { me: ctx.me, unreadFromSeq, now: Date.now() }), [rows, ctx.me, unreadFromSeq]);

  return (
    <div ref={box} className="cmc-scroll" role="log" aria-label={label} aria-relevant="additions" tabIndex={0} onScroll={onScroll} data-virtual={virtual || undefined}>
      {intro}
      {hasMoreBefore ? <p className="cmc-older">{CHAT.loadOlder}</p> : null}
      <ol className="cmc-list">
        {spaceTop > 0 ? <li aria-hidden="true" style={{ height: spaceTop }} /> : null}
        {slice.map((r) => {
          const L = layout.get(r.key);
          const day = L?.day ? <DaySep label={L.day} /> : null;
          const wrap = (n: React.ReactNode): React.ReactNode => <li key={r.key} data-rk={r.key} className="cmc-rk">{day}{n}</li>;
          if (r.kind === 'join') return wrap(<JoinLine line={r.line} />);
          if (r.kind === 'pending') return wrap(<PendingView p={r} me={me} grouped={L?.grouped ?? false} onRetry={onRetry} onDiscard={onDiscard} />);
          const mentioned = !!r.m.entities?.mentions.some((x) => x.user_id === ctx.me) || r.m.reply?.handle === ctx.meHandle;
          return wrap(<>{L?.divider ? <UnreadDivider /> : null}<ul className="cmc-one"><MessageRow m={r.m} ctx={ctx} grouped={L?.grouped ?? false} mentioned={mentioned && r.m.author?.id !== ctx.me} /></ul></>);
        })}
        {spaceBottom > 0 ? <li aria-hidden="true" style={{ height: spaceBottom }} /> : null}
      </ol>
      <TypingIndicator names={typing ?? []} />
    </div>
  );
});

function DaySep({ label }: { label: string }): React.ReactElement { return <p className="cmc-day" role="separator" aria-label={label}><span>{label}</span></p>; }

function PendingView({ p, me, grouped, onRetry, onDiscard }: { p: PendingRow; me: { name: string; avatar: string | null; handle: string }; grouped: boolean; onRetry: (n: string) => void; onDiscard: (n: string) => void }): React.ReactElement {
  const waiting = p.state === 'waiting';
  return (
    <ul className="cmc-one">
      <li className={`cmc-row cmc-m is-mine is-pending${grouped ? ' is-grouped' : ''}`} data-pending={p.state} aria-busy={!waiting}>
        <div className="cmc-bdy cmc-main">
          <div className="cmc-head"><span className="cmc-who cmc-sr">@{me.handle}</span><span className="cmc-edited">{waiting ? CHAT.notSent : CHAT.sending}</span></div>
          {p.body ? <div className="cmc-bub"><MessageBody body={p.body} entities={null} /></div> : null}
          {p.gif && p.gif.w && p.gif.h ? <GifTile gif={{ p: p.gif.p, id: p.gif.id, w: p.gif.w, h: p.gif.h, ...(p.gif.alt ? { alt: p.gif.alt } : {}) }} autoplay={false} /> : null}
          {p.embed?.kind === 'sticker' ? <StickerMessage message={{ kind: 'sticker', embed: p.embed }} /> : null}
          {p.embed?.kind === 'quiz' ? <QuizCard embed={p.embed} /> : null}
          {waiting ? (
            <p className="cmc-wait" role="status">{CHAT.waitingToSend}<button type="button" onClick={() => onRetry(p.nonce)}>{CHAT.retry}</button><button type="button" onClick={() => onDiscard(p.nonce)}>{CHAT.cancel}</button></p>
          ) : null}
        </div>
      </li>
    </ul>
  );
}
