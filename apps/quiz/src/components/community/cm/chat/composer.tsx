'use client';

// COMMUNITY-1 lane B (plan 8.1, board S08): the composer and its ten states.
//   1 slow mode (countdown from `retry_after`)   2 new member (one line, then a small one)   3 link refused   4 contact refused
//   5 blocked term   6 held (the note sits on the message, in the list)   7 care card (private)   8 too long (counter from 900)
//   9 rate limited (countdown)   10 offline (the text waits in the list, Retry)
// Refused states (3, 4, 5, 8) send nothing and keep the text, with the refused fragments marked; the refusals come from the route's
// 422 (`blocked_term`, `link_blocked`, `contact_blocked`, with `message` and `spans`) or from the length checks done here first.
// Enter sends, Shift and Enter makes a new line. Edit mode (own message, 15 minutes) reuses the same box. Mentions: MentionMenu.

import { withBasePath } from '@/lib/site/base-path';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { ChatError } from '@/lib/community/chat-store';
import { SIZES } from '@/lib/community/types';
import { MENTIONS_PER_MESSAGE } from '@/lib/community/limits';
import { countMentions } from '@/lib/community/filters/mentions';
import { GifButton } from '../gifs/gif-button';
import { GifAttachment } from '../gifs/gif-attachment';
import { CHAT, refusalText } from './copy';
import { useMediaQuery, useNow } from './hooks';
import { IcAlert, IcClock, IcLink, IcOffline, IcSend, IcShield, IcSprout } from './icons';
import { MentionMenu } from './mention-menu';
import { ReplyQuote } from './reply-quote';
import { CareCard } from './small';

import type { ChatStore, PendingRow } from '@/lib/community/chat-store';
import type { CmAuthor, CmHistory, CmMessageOut, CmMessageView, GifItem } from '@/lib/community/contract.types';
import type { GifProvider, Tier } from '@/lib/community/types';
import type { AttachedGif } from '../gifs/gif-attachment';

const GifPicker = dynamic(() => import('../gifs/gif-picker'), { ssr: false });

export interface ComposerProps {
  store: ChatStore;
  roomName: string;
  spaceId: number;
  spaceName: string;
  roomKind: 'chat' | 'event' | 'mod';
  channel: CmHistory['channel'] | null;
  tier: Tier;
  empty: boolean;
  waiting: PendingRow[];
  replyTo: CmMessageView | null;
  onCancelReply: () => void;
  editing: CmMessageView | null;
  onCancelEdit: () => void;
  onEdited: (m: CmMessageOut) => void;
  gifs: { on: boolean; provider: GifProvider; locked: boolean } | null;
  onJump: (id: number) => void;
  /** Focus request counter: the room bumps it after "Reply". */
  focusKey: number;
  /** A suggestion put in the box (the empty room's chip). */
  prefill?: { text: string; key: number };
  /** A prompt chip of the quiet room: the box takes this as its placeholder and gets the focus. Never a prefilled text. */
  hint?: { text: string; key: number };
  /** CM-3a: the mount point of the sticker picker button (lane CM-3b). It sits in the tools row, between the GIF button and Send. Nothing renders when absent. */
  stickerSlot?: React.ReactNode;
}

type Refusal = { text: string; spans: Array<{ start: number; end: number }>; at: string; kind: 'term' | 'link' | 'contact' | 'long' | 'other' };

const MAX = SIZES.chatBody;
const LINES = SIZES.chatLines;

export function Composer(p: ComposerProps): React.ReactElement {
  const id = useId().replace(/:/g, '');
  const ta = useRef<HTMLTextAreaElement>(null);
  const gifBtn = useRef<HTMLButtonElement>(null);
  const keyHandler = useRef<(e: React.KeyboardEvent) => boolean>(() => false);
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [until, setUntil] = useState<{ at: number; kind: 'slow' | 'rate'; seconds: number } | null>(null);
  const [care, setCare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gif, setGif] = useState<AttachedGif | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [gifNote, setGifNote] = useState(false);
  const [mentionClosed, setMentionClosed] = useState(false);
  const [newSeen, setNewSeen] = useState(false);
  const editedRef = useRef(false);
  const phone = useMediaQuery('(max-width: 768px)');
  const now = useNow(until !== null, 500);

  // Edit mode: the box holds the message; leaving it puts back an empty box.
  useEffect(() => {
    if (p.editing) { setText(p.editing.body ?? ''); setRefusal(null); setGif(null); window.setTimeout(() => ta.current?.focus(), 0); } else setText((t) => (p.editing === null && t && editedRef.current ? '' : t));
    editedRef.current = p.editing !== null;
  }, [p.editing]);
  const [hintText, setHintText] = useState<string | null>(null);
  useEffect(() => { if (p.hint && p.hint.key > 0) { setHintText(p.hint.text); window.setTimeout(() => ta.current?.focus(), 0); } }, [p.hint?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p.focusKey > 0) ta.current?.focus(); }, [p.focusKey]);
  useEffect(() => { if (p.prefill && p.prefill.key > 0) { setText(p.prefill.text); setCaret(p.prefill.text.length); window.setTimeout(() => ta.current?.focus(), 0); } }, [p.prefill?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p.tier === 'new') { const t = window.setTimeout(() => setNewSeen(true), 8000); return () => window.clearTimeout(t); } return undefined; }, [p.tier]);
  // The textarea grows with its text (4 lines on a phone, 6 on a desktop).
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, phone ? 112 : 160)}px`; }, [text, phone]);

  const left = until ? Math.max(0, Math.ceil((until.at - now) / 1000)) : 0;
  useEffect(() => { if (until && left <= 0) setUntil(null); }, [until, left]);
  const cooling = left > 0;

  const lines = text.split('\n').length;
  const tooLong = text.length > MAX;
  const tooManyLines = lines > LINES;
  const cap = MENTIONS_PER_MESSAGE[p.tier];
  const m = /(^|[^\w@])@([a-z0-9_]{0,20})$/i.exec(text.slice(0, caret));
  const mentionQuery = !mentionClosed && m ? m[2]! : null;
  // The mentions already written, without the one being typed: at the cap the menu says so instead of listing fans.
  const doneMentions = countMentions(m ? text.slice(0, caret - m[2]!.length - 1) + text.slice(caret) : text);
  const stale = refusal !== null && refusal.text === text;
  const blocked = (stale && refusal!.kind !== 'other') || tooLong || tooManyLines;
  const hasContent = text.trim() !== '' || gif !== null;
  const canSend = hasContent && !blocked && !cooling && !busy;

  const clearRefusalOnEdit = (v: string): void => { if (refusal && refusal.text !== v) setRefusal(null); };

  const submit = useCallback(async (): Promise<void> => {
    if (!canSend) return;
    setBusy(true);
    try {
      if (p.editing) {
        const r = await fetch(withBasePath(`/api/community/messages/${p.editing.id}`), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }) });
        const j = (await r.json().catch(() => ({}))) as { message?: CmMessageOut; error?: string; message_text?: string } & Record<string, unknown>;
        if (r.ok && j.message) { p.onEdited(j.message); setText(''); setRefusal(null); return; }
        showRefusal(new ChatError(String(j.error ?? 'internal'), r.status, j as never), text);
        return;
      }
      const out = await p.store.send({ body: text.trim(), reply_to: p.replyTo?.id ?? null, gif: gif ? { p: gif.item.p, id: gif.item.id, ...(gif.alt.trim() ? { alt: gif.alt.trim() } : {}), ...(gif.spoiler ? { spoiler: true } : {}) } : null });
      if (out.ok) {
        setText(''); setGif(null); setRefusal(null); p.onCancelReply();
        if (out.care) setCare(true);
        const slow = p.channel ? Math.max(p.channel.slow_mode_s, p.channel.slow_temp_until && Date.parse(p.channel.slow_temp_until) > Date.now() ? p.channel.slow_temp_s ?? 0 : 0) : 0;
        if (slow > 0 && p.tier !== 'staff') setUntil({ at: Date.now() + slow * 1000, kind: 'slow', seconds: slow });
        window.setTimeout(() => ta.current?.focus(), 0);
      } else if (out.offline) {
        setText(''); setGif(null); p.onCancelReply();
      } else showRefusal(out.error, text);
    } finally { setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSend, text, gif, p.editing, p.replyTo, p.store, p.channel, p.tier]);

  function showRefusal(e: ChatError, sent: string): void {
    const b = e.body as { spans?: Array<{ start: number; end: number }>; retry_after?: number; care?: boolean };
    if (b.care) setCare(true);
    if (e.code === 'slow_mode' || e.code === 'rate_limited' || e.code === 'gif_rate') {
      const s = typeof b.retry_after === 'number' && b.retry_after > 0 ? b.retry_after : 10;
      setUntil({ at: Date.now() + s * 1000, kind: e.code === 'slow_mode' ? 'slow' : 'rate', seconds: s });
      setRefusal({ text: sent, spans: [], at: new Date().toISOString(), kind: 'other' });
      noteOverride.current = refusalText(e, { length: sent.length });
      return;
    }
    const kind: Refusal['kind'] = e.code === 'link_blocked' ? 'link' : e.code === 'contact_blocked' ? 'contact' : e.code === 'blocked_term' || e.code === 'mention_limit' || e.code === 'duplicate' ? 'term' : e.code === 'too_long' ? 'long' : 'other';
    noteOverride.current = refusalText(e, { length: sent.length });
    setRefusal({ text: sent, spans: b.spans ?? [], at: new Date().toISOString(), kind });
  }
  const noteOverride = useRef('');

  const pick = useCallback((a: CmAuthor): void => {
    const before = text.slice(0, caret).replace(/@([a-z0-9_]{0,20})$/i, `@${a.handle} `);
    const next = before + text.slice(caret);
    setText(next); setCaret(before.length); setMentionClosed(false);
    window.setTimeout(() => { ta.current?.focus(); ta.current?.setSelectionRange(before.length, before.length); }, 0);
  }, [text, caret]);
  const closeMention = useCallback(() => setMentionClosed(true), []);
  const registerKeys = useCallback((h: (e: React.KeyboardEvent) => boolean) => { keyHandler.current = h; }, []);

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (keyHandler.current(e)) { e.preventDefault(); return; }
    if (e.key === 'Escape' && p.editing) { e.preventDefault(); p.onCancelEdit(); return; }
    if (e.key === 'Escape' && p.replyTo) { e.preventDefault(); p.onCancelReply(); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); }
  };

  const waitingRow = p.waiting[0] ?? null;
  const sendDisabled = !canSend;
  const mm = Math.floor(left / 60); const ss = left % 60;
  const note = useMemo((): { tone: 'warn' | 'no' | 'info' | 'new'; icon: React.ReactNode; text: string; role: 'status' | 'alert' } | null => {
    if (waitingRow) return { tone: 'info', icon: <IcOffline size={18} />, text: CHAT.offline, role: 'status' };
    if (tooLong) return { tone: 'no', icon: <IcAlert size={18} />, text: CHAT.tooLong(MAX, text.length), role: 'alert' };
    if (tooManyLines) return { tone: 'no', icon: <IcAlert size={18} />, text: CHAT.tooManyLines, role: 'alert' };
    if (stale && refusal!.kind !== 'other') return { tone: 'no', icon: refusal!.kind === 'link' ? <IcLink size={18} /> : <IcShield size={18} />, text: noteOverride.current, role: 'alert' };
    if (cooling && until?.kind === 'rate') return { tone: 'warn', icon: <IcClock size={18} />, text: CHAT.rateLimited(left), role: 'status' };
    if (cooling && until?.kind === 'slow') return { tone: 'info', icon: <IcClock size={18} />, text: `${CHAT.slowOn(until.seconds)} ${left > 0 ? CHAT.slowCountdown(mm, ss) : CHAT.slowReady}`, role: 'status' };
    if (p.channel && p.channel.slow_mode_s > 0 && p.tier !== 'staff') return { tone: 'info', icon: <IcClock size={18} />, text: CHAT.slowOn(p.channel.slow_mode_s), role: 'status' };
    if (gifNote) return { tone: 'info', icon: <IcSprout size={18} />, text: 'You are new here: GIFs unlock after your first days.', role: 'status' };
    if (p.tier === 'new') return { tone: 'new', icon: <IcSprout size={18} />, text: newSeen ? CHAT.newMemberShort : CHAT.newMember, role: 'status' };
    return null;
  }, [waitingRow, tooLong, tooManyLines, stale, refusal, cooling, until, left, mm, ss, p.channel, p.tier, newSeen, gifNote, text.length]);

  const counter = text.length >= SIZES.chatBody * 0.9;
  return (
    <div className="cmc-comp" data-testid="composer">
      {care ? <CareCard onClose={() => setCare(false)} /> : null}
      {p.replyTo && !p.editing ? (
        <div className="cmc-comp-reply">
          <ReplyQuote reply={{ id: p.replyTo.id, handle: p.replyTo.author?.handle ?? null, snippet: p.replyTo.body ?? (p.replyTo.gif && !('removed' in p.replyTo.gif) ? (p.replyTo.gif.alt ?? 'GIF') : ''), gif: !!p.replyTo.gif && !('removed' in p.replyTo.gif), sticker: p.replyTo.kind === 'sticker' }} onJump={p.onJump} onCancel={p.onCancelReply} />
        </div>
      ) : null}
      {p.editing ? <div className="cmc-edit"><b>{phone ? CHAT.editing : CHAT.editingEsc}</b>{phone ? <button type="button" onClick={p.onCancelEdit}>{CHAT.cancel}</button> : null}</div> : null}
      {gif ? <GifAttachment value={gif} onChange={setGif} onRemove={() => setGif(null)} /> : null}
      {note ? <p className={`cmc-note cmc-note-${note.tone}`} role={note.role} id={`${id}-note`}>{note.icon}<span>{note.text}</span>{waitingRow ? <button type="button" className="cmc-retry" onClick={() => void p.store.retry(waitingRow.nonce)}>{CHAT.retry}</button> : null}</p> : null}
      <div className="cmc-box">
        <MentionMenu id={`${id}-men`} space={p.spaceId} query={mentionQuery} limitReached={mentionQuery !== null && doneMentions >= cap ? cap : null} onPick={pick} onClose={closeMention} registerKeys={registerKeys} />
        <div className={`cmc-ta${stale && refusal!.spans.length ? ' has-mirror' : ''}`}>
          {stale && refusal!.spans.length ? <div className="cmc-mirror" aria-hidden="true">{mark(text, refusal!.spans)}</div> : null}
          <textarea
            ref={ta} value={text} rows={1} maxLength={MAX * 2} autoComplete="off" enterKeyHint="send"
            aria-label={CHAT.placeholder(p.roomName)} aria-describedby={note ? `${id}-note` : undefined} aria-invalid={stale && refusal!.kind !== 'other' ? true : undefined}
            aria-autocomplete="list" aria-controls={mentionQuery !== null ? `${id}-men` : undefined}
            placeholder={hintText ?? (p.empty ? CHAT.emptyHint(p.spaceName) : CHAT.placeholder(p.roomName))}
            onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); setMentionClosed(false); clearRefusalOnEdit(e.target.value); }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)} onKeyDown={onKey}
          />
        </div>
        <div className="cmc-tools">
          {p.gifs && p.roomKind !== 'mod' ? (
            <div className="cmc-gifwrap">
              <GifButton ref={gifBtn} open={pickOpen} locked={p.gifs.locked} full={gif !== null} size={phone ? 'lg' : 'sm'} onClick={() => { if (p.gifs!.locked) { setGifNote(true); return; } setPickOpen((o) => !o); }} controls={`${id}-gifs`} />
              {pickOpen ? <GifPicker open space={p.spaceId} provider={p.gifs.provider} mode={phone ? 'sheet' : 'popover'} id={`${id}-gifs`} onPick={(g: GifItem) => { setGif({ item: g, alt: g.alt, spoiler: false }); setPickOpen(false); window.setTimeout(() => ta.current?.focus(), 0); }} onClose={() => { setPickOpen(false); window.setTimeout(() => gifBtn.current?.focus(), 0); }} /> : null}
            </div>
          ) : null}
          {p.stickerSlot && !p.editing ? <div className="cmc-stickerslot" data-slot="sticker-picker">{p.stickerSlot}</div> : null}
          {counter ? <span className={`cmc-count${tooLong ? ' is-over' : ''}`} aria-live="polite">{CHAT.counter(text.length, MAX)}</span> : null}
          <button type="button" className={`cmc-send${sendDisabled ? '' : ' is-on'}`} aria-disabled={sendDisabled} aria-label={cooling && until?.kind === 'slow' ? CHAT.sendWaitAria : p.editing ? CHAT.save : CHAT.sendAria} onClick={() => void submit()}>
            {p.editing ? <span>{CHAT.save}</span> : <IcSend size={18} />}
          </button>
        </div>
      </div>
      <p className="cmc-hint">{CHAT.enterHint} <a href="#cm-rules">{CHAT.rules}</a></p>
    </div>
  );
}

function mark(text: string, spans: Array<{ start: number; end: number }>): React.ReactNode[] {
  const out: React.ReactNode[] = []; let at = 0;
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    if (s.start < at) continue;
    out.push(<span key={`t${at}`}>{text.slice(at, s.start)}</span>, <mark key={`m${s.start}`}>{text.slice(s.start, s.end)}</mark>);
    at = s.end;
  }
  out.push(<span key="end">{text.slice(at)}{text.endsWith('\n') ? ' ' : ''}</span>);
  return out;
}
