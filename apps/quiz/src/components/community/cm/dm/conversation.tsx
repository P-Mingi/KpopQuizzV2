'use client';

// CM-6: one conversation (prototype V2: convo, msgreq, reqsend). It reads the thread (or, before any thread, cm_dm_state) and draws what the
// answer allows: a chat, the one first message of a request, the wait after it, a request to answer, or a closed chat. Every verdict comes from
// the routes, which answer the same thing whoever the two members are; the screen adds nothing of its own.

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { call } from '@/lib/community/client';
import { DM_COPY, cardLabel, convoMode, dmErrorText, grouped, nameOf, nonce, stickersAllowed } from '@/lib/community/dm-ui';
import { isStickerId } from '@/lib/community/stickers/catalogue';
import { fetchStickerTransport } from '@/lib/community/stickers/transport';
import { DM_REACTIONS, DM_REPORT_REASONS } from '@/lib/community/contract.types';

import { REACTION_LABEL, ReactionIcon } from '../chat/icons';
import { StickerImage } from '../stickers/sticker-image';
import { StickerSlot } from '../stickers/sticker-slot';

import { Ava, G, Sheet } from './parts';

import type { CmAuthor, CmDmHistory, CmDmMessageOut, CmDmState, DmReaction, DmReportReason, Id, RtDm } from '@/lib/community/contract.types';
import type { ConvoMode } from '@/lib/community/dm-ui';
import type { StickerId } from '@/lib/community/stickers/catalogue';
import type { StickerPick } from '../stickers/sticker-picker';

export interface ConversationProps {
  /** The thread to open, or null to start one with `other`. */
  threadId: Id | null;
  /** The other member when the screen starts from a passport, a card or the search. */
  other: CmAuthor | null;
  onBack?: (() => void) | undefined;
  backLabel?: string | undefined;
  /** A first message made a thread: the inbox can select it. */
  onThread?: ((id: Id) => void) | undefined;
  /** Something changed that the inbox shows (a send, an answer, a block). */
  onChanged?: (() => void) | undefined;
  /** The last realtime event of the viewer's hub (ids only). */
  live?: (RtDm & { n: number }) | null | undefined;
  /** For the tests: the first answers (the effects that read them do not run in a static render). */
  seed?: { h: CmDmHistory | null; s: CmDmState | null; sent?: boolean } | undefined;
}

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const timeOf = (iso: string): string => { const t = Date.parse(iso); return Number.isFinite(t) ? TIME.format(new Date(t)) : ''; };

const REASON_LABEL: Record<DmReportReason, string> = {
  insult: 'Insults or bullying', hate: 'Hate', sexual: 'Sexual content', minor_risk: 'Grooming or pressure to meet', private_life: 'Private life or contact details',
  sasaeng: 'Stalking an idol', spam: 'Spam or a scam', spoiler: 'Spoilers', lyrics: 'Full lyrics', self_harm: 'Self-harm', illegal: 'Something illegal',
  impersonation: 'Pretending to be someone else', other: 'Something else',
};

type Load = { h: CmDmHistory | null; s: CmDmState | null };

export function Conversation(p: ConversationProps): React.ReactElement {
  const [threadId, setThreadId] = useState<Id | null>(p.threadId);
  const [data, setData] = useState<Load | null>(p.seed ? { h: p.seed.h, s: p.seed.s } : null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(p.seed?.sent ?? false);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<{ m: CmDmMessageOut; report: boolean } | null>(null);
  const [replyTo, setReplyTo] = useState<CmDmMessageOut | null>(null);
  const [typing, setTyping] = useState(false);
  const typingTimer = useRef<number | null>(null);
  const typedAt = useRef(0);
  const nonceRef = useRef<string>(nonce());
  const listRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // Another conversation in the same place (the desktop inbox): start again from nothing.
  const key = `${p.threadId ?? ''}:${p.other?.id ?? ''}`;
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    setThreadId(p.threadId); setData(null); setSent(false); setReplyTo(null); setErr(null); setText(''); nonceRef.current = nonce();
  }, [key, p.threadId]);

  const load = useCallback(async (): Promise<void> => {
    setFailed(false);
    let id = threadId;
    let s: CmDmState | null = null;
    if (id === null) {
      if (!p.other) { setData({ h: null, s: null }); return; }
      const r = await call<CmDmState>('GET', `/api/community/dm/state?with=${encodeURIComponent(p.other.id)}`);
      if (!alive.current) return;
      if (!r.ok) { setFailed(true); return; }
      s = r.data;
      if (s.thread_id !== null) { id = s.thread_id; setThreadId(id); }
    }
    if (id === null) { setData({ h: null, s }); return; }
    const r = await call<CmDmHistory>('GET', `/api/community/dm/threads/${id}?limit=50`);
    if (!alive.current) return;
    if (!r.ok) { setFailed(true); return; }
    setData({ h: r.data, s });
  }, [threadId, p.other]);
  useEffect(() => { if (!p.seed) void load(); }, [load, p.seed]);
  useEffect(() => {
    const again = (): void => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', again); document.addEventListener('visibilitychange', again);
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again); };
  }, [load]);

  const h = data?.h ?? null;
  const mode: ConvoMode = data ? convoMode(h, data.s) : 'closed';
  const other: CmAuthor | null = h?.with ?? p.other;
  const messages = useMemo(() => h?.messages ?? [], [h]);
  const lastSeq = messages.length > 0 ? messages[messages.length - 1]!.seq : 0;

  // Read up to the last message (chats only: a request is not marked seen before it is accepted).
  useEffect(() => {
    if (!h || mode !== 'chat' || lastSeq <= h.read_seq) return;
    void call('POST', `/api/community/dm/threads/${h.thread_id}/read`, { seq: lastSeq }).then((r) => { if (r.ok) p.onChanged?.(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h?.thread_id, lastSeq, mode]);
  useEffect(() => { listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight }); }, [lastSeq]);

  // The hub's events: read again, or show "typing" for 4 s.
  useEffect(() => {
    const e = p.live;
    if (!e || threadId === null || e.thread_id !== threadId) return;
    if (e.event === 'dm_typing') {
      setTyping(true);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => setTyping(false), 4000);
      return;
    }
    if (e.event === 'dm') setTyping(false);
    void load();
  }, [p.live, threadId, load]);
  useEffect(() => () => { if (typingTimer.current) window.clearTimeout(typingTimer.current); }, []);

  async function send(kind: 'text' | 'sticker', sticker?: StickerId): Promise<StickerPick> {
    if (!other) return { ok: false, message: DM_COPY.cannot };
    const body = kind === 'text' ? text : undefined;
    if (kind === 'text' && (!body || body.trim() === '')) return { ok: false, message: 'Write a message first.' };
    setBusy(true); setErr(null);
    const r = await call<{ thread_id: Id; request?: boolean; held: boolean }>('POST', '/api/community/dm/send', {
      to: other.id, kind, client_nonce: nonceRef.current, ...(kind === 'text' ? { body } : { sticker }), ...(replyTo && kind === 'text' ? { reply_to: replyTo.id } : {}),
    });
    setBusy(false);
    if (!alive.current) return { ok: true };
    if (!r.ok) {
      const m = dmErrorText(r.error);
      // A refused text gets a fresh nonce only once the fan edits it; a lost answer keeps it, so Send again is the same message.
      if (r.status !== 0) nonceRef.current = nonce();
      if (kind === 'text') setErr(m);
      return { ok: false, message: m };
    }
    nonceRef.current = nonce();
    if (kind === 'text') { setText(''); setReplyTo(null); }
    if (r.data.request) setSent(true);
    if (threadId !== r.data.thread_id) { setThreadId(r.data.thread_id); p.onThread?.(r.data.thread_id); }
    p.onChanged?.();
    void load();
    return { ok: true };
  }

  function onType(v: string): void {
    setText(v); if (err) setErr(null);
    const now = Date.now();
    if (mode === 'chat' && threadId !== null && v.trim() !== '' && now - typedAt.current > 3000) {
      typedAt.current = now;
      void call('POST', `/api/community/dm/threads/${threadId}/typing`, {});
    }
  }

  async function answer(a: 'accept' | 'delete' | 'block'): Promise<void> {
    if (threadId === null) return;
    const r = await call('POST', `/api/community/dm/threads/${threadId}/answer`, { answer: a });
    if (!r.ok) { setErr(dmErrorText(r.error)); return; }
    p.onChanged?.();
    if (a === 'accept') void load(); else p.onBack?.();
  }
  async function setMuted(on: boolean): Promise<void> {
    setMenu(false);
    if (threadId === null) return;
    const r = await call('PATCH', `/api/community/dm/threads/${threadId}`, { muted: on });
    if (r.ok) { p.onChanged?.(); void load(); } else setErr(dmErrorText(r.error));
  }
  async function block(): Promise<void> {
    setMenu(false);
    if (!other) return;
    const r = await call('POST', '/api/community/blocks', { other: other.id, kind: 'block', on: true });
    if (r.ok) { p.onChanged?.(); void load(); } else setErr(dmErrorText(r.error));
  }

  const reportable = [...messages].reverse().find((m) => !m.mine && m.status === 'visible') ?? null;
  const head = mode === 'received'
    ? { title: 'Message request', sub: 'They are not your friend yet' }
    : { title: nameOf(other), sub: mode === 'chat' ? (h?.friend ? 'Friend' : other ? `@${other.handle}` : '') : mode === 'closed' ? (other ? `@${other.handle}` : '') : 'Not your friend yet' };

  return (
    <section className="cmd-convo" aria-label={mode === 'received' ? 'Message request' : `Conversation with ${nameOf(other)}`} data-testid="dm-convo" data-mode={data ? mode : 'loading'}>
      <div className="cmd-shd">
        {p.onBack ? <button type="button" className="cms-ib" aria-label={p.backLabel ?? 'Back to messages'} onClick={p.onBack}><G n="back" /></button> : <span style={{ width: 12 }} />}
        {mode === 'received' ? null : <Ava who={other} size="lg" />}
        <div className="nm"><b>{head.title}</b>{head.sub ? <small>{head.sub}</small> : null}</div>
        {other && mode !== 'received' ? <button type="button" className="cms-ib" aria-label="Chat options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><G n="more" /></button> : null}
        {menu && other ? (
          <div className="cmd-menu" role="menu">
            {threadId !== null && h ? <button type="button" role="menuitem" onClick={() => void setMuted(!h.muted)}><G n="mute" s="s" />{h.muted ? 'Unmute' : 'Mute'} this chat</button> : null}
            <Link role="menuitem" href={`/u/${encodeURIComponent(other.handle)}`} className="cmd-menu-a"><G n="me" s="s" />View passport</Link>
            {h?.blocked ? null : <button type="button" role="menuitem" className="dg" onClick={() => void block()}><G n="block" s="s" />Block</button>}
            {reportable ? <button type="button" role="menuitem" className="dg" onClick={() => { setMenu(false); setSheet({ m: reportable, report: true }); }}><G n="flag" s="s" />Report</button> : null}
          </div>
        ) : null}
      </div>

      {!data && !failed ? <div className="cmd-pad"><div className="cms-skel" aria-busy="true" /></div> : null}
      {failed ? <div className="cmd-pad"><div className="cms-card cms-empty" role="alert"><b>We could not load this chat.</b><button type="button" className="cms-btn line sm" onClick={() => void load()}>Try again</button></div></div> : null}

      {data && !failed ? (
        <>
          <div className="cmd-chat" ref={listRef} aria-label="Conversation" aria-live="polite">
            {mode === 'received' && other ? (
              <div className="cms-card cmd-reqc"><Ava who={other} size="lg" /><h2>{nameOf(other)}</h2><p>@{other.handle}</p>
                <div style={{ marginTop: 12 }}><Link className="cms-btn line sm" href={`/u/${encodeURIComponent(other.handle)}`}>View passport</Link></div></div>
            ) : null}
            {mode === 'first' ? <div className="cmd-callout"><G n="info" s="s" /><span>{DM_COPY.requestFirst}</span></div> : null}
            {messages.map((m, i) => <Bubble key={m.id} m={m} other={other} g={grouped(messages[i - 1], m)} canAct={mode === 'chat' || (mode === 'received' && !m.mine)} onOpen={() => setSheet({ m, report: false })} />)}
            {mode === 'waiting' || sent ? <div className="cmd-seen" data-testid="dm-request-sent">{DM_COPY.requestSent}</div> : null}
            {mode === 'chat' && h && h.seen_seq !== null && messages.length > 0 && messages[messages.length - 1]!.mine && messages[messages.length - 1]!.seq <= h.seen_seq ? <div className="cmd-seen">Seen</div> : null}
            {typing && mode === 'chat' ? <div className="cmd-typing" aria-live="polite"><i aria-hidden="true"><b /><b /><b /></i>{nameOf(other)} is typing</div> : null}
            {mode === 'received' ? (
              <>
                <div className="cmd-callout"><G n="eye" s="s" /><span>{DM_COPY.received}</span></div>
                <div className="cms-btnrow"><button type="button" className="cms-btn ink" onClick={() => void answer('accept')}>Accept</button><button type="button" className="cms-btn line" onClick={() => void answer('delete')}>Delete</button></div>
                <div className="cms-btnrow" style={{ marginTop: 8 }}><button type="button" className="cms-btn" onClick={() => void answer('block')}><G n="block" s="s" />Block</button>
                  {reportable ? <button type="button" className="cms-btn" onClick={() => setSheet({ m: reportable, report: true })}><G n="flag" s="s" />Report</button> : null}</div>
              </>
            ) : null}
            {mode === 'closed' ? <div className="cmd-callout"><G n="block" s="s" /><span>{DM_COPY.cannot}</span></div> : null}
            {err && mode === 'received' ? <p className="cmd-err" role="alert">{err}</p> : null}
          </div>

          {mode === 'chat' || mode === 'first' || mode === 'waiting' ? (
            <div className="cmd-comp">
              {replyTo ? <div className="cmd-replyb"><span className="tx">Replying to <b>{replyTo.mine ? 'yourself' : nameOf(other)}</b>: {replyTo.body ?? 'Sticker'}</span><button type="button" className="cms-ib" aria-label="Cancel reply" onClick={() => setReplyTo(null)}><G n="x" s="s" /></button></div> : null}
              {mode === 'waiting' || sent ? (
                <div className="cmd-cbar off"><input aria-label="Message" disabled placeholder={DM_COPY.waiting} /></div>
              ) : (
                <form className="cmd-cbar" autoComplete="off" onSubmit={(e) => { e.preventDefault(); if (!busy) void send('text'); }}>
                  {stickersAllowed(mode) ? <StickerSlot transport={STICKERS} send={(id) => send('sticker', id)} size="lg" /> : null}
                  <input aria-label="Message" value={text} maxLength={1000} onChange={(e) => onType(e.target.value)} placeholder={mode === 'first' ? DM_COPY.writeOne : `Message ${nameOf(other)}`} />
                  <button type="submit" className="cmd-sendb" aria-label={mode === 'first' ? 'Send request' : 'Send'} disabled={busy || text.trim() === ''}><G n="send" /></button>
                </form>
              )}
              {err ? <p className="cmd-err" role="alert">{err}</p> : null}
              {mode === 'chat' ? <p className="cmd-rule" style={{ marginTop: 6 }}><G n="img" s="xs" /><span>{DM_COPY.noPhotos}</span></p> : null}
            </div>
          ) : null}
        </>
      ) : null}

      {sheet ? <MessageSheet m={sheet.m} startReport={sheet.report} chat={mode === 'chat'} onClose={() => setSheet(null)} onReply={(m) => { setReplyTo(m); setSheet(null); }} onDone={() => { setSheet(null); p.onChanged?.(); void load(); }} onReplace={(m) => setData((d) => (d && d.h ? { ...d, h: { ...d.h, messages: d.h.messages.map((x) => (x.id === m.id ? m : x)) } } : d))} /> : null}
    </section>
  );
}

const STICKERS = /* @__PURE__ */ (() => { let t: ReturnType<typeof fetchStickerTransport> | null = null; return { list: () => (t ??= fetchStickerTransport()).list(), sync: () => (t ??= fetchStickerTransport()).sync(), seen: (id: StickerId) => (t ??= fetchStickerTransport()).seen(id) }; })();

function Bubble({ m, other, g, canAct, onOpen }: { m: CmDmMessageOut; other: CmAuthor | null; g: boolean; canAct: boolean; onOpen: () => void }): React.ReactElement {
  const gone = m.status === 'deleted' || m.status === 'hidden';
  const counts = new Map<DmReaction, { n: number; mine: boolean }>();
  for (const r of m.reactions) { const c = counts.get(r.reaction) ?? { n: 0, mine: false }; c.n += 1; if (other && r.user_id !== other.id) c.mine = true; counts.set(r.reaction, c); }
  const content = gone ? <span className="cmd-bub gone">Message removed</span>
    : m.kind === 'sticker' && isStickerId(m.sticker) ? <StickerImage id={m.sticker} className="cmd-stk" />
    : m.kind === 'card' && m.card ? <span className="cmd-bub cmd-card">{cardLabel(m.card)}</span>
    : <span className="cmd-bub">{m.reply_to ? <span className="cmd-quote"><b>{m.reply_to.author_id && other && m.reply_to.author_id === other.id ? nameOf(other) : 'You'}</b>{m.reply_to.excerpt ?? (m.reply_to.sticker ? 'Sticker' : 'Message removed')}</span> : null}{m.body}</span>;
  return (
    <div className={`cmd-m${m.mine ? ' me' : ''}${g ? ' g' : ''}`} data-testid="dm-message">
      {m.mine ? null : <span className="avc">{g ? null : <Ava who={other} />}</span>}
      <div className="bdy">
        {g ? null : <div className="hd">{m.mine ? null : <b>{nameOf(other)}</b>}<time dateTime={m.at}>{timeOf(m.at)}</time>{m.status === 'held' && m.mine ? <span className="cmd-err" style={{ margin: 0 }}>Waiting for a check</span> : null}</div>}
        {canAct && !gone ? <button type="button" aria-label="Message options" onClick={onOpen} style={{ display: 'contents' }}>{content}</button> : content}
        {counts.size > 0 ? <div className="cmd-rxs">{[...counts].map(([k, c]) => <span key={k} className={`cmd-rxb${c.mine ? ' on' : ''}`}><span aria-label={`${REACTION_LABEL[k]} ${c.n}`}><ReactionIcon name={k} size={14} />{c.n}</span></span>)}</div> : null}
      </div>
    </div>
  );
}

function MessageSheet({ m, startReport, chat, onClose, onReply, onDone, onReplace }: { m: CmDmMessageOut; startReport: boolean; chat: boolean; onClose: () => void; onReply: (m: CmDmMessageOut) => void; onDone: () => void; onReplace: (m: CmDmMessageOut) => void }): React.ReactElement {
  const [report, setReport] = useState(startReport);
  const [reason, setReason] = useState<DmReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const mineReacted = new Set(m.reactions.filter((r) => m.mine ? r.user_id === m.author_id : r.user_id !== m.author_id).map((r) => r.reaction));

  async function react(k: DmReaction): Promise<void> {
    const r = await call<{ message: CmDmMessageOut }>('POST', `/api/community/dm/messages/${m.id}/react`, { reaction: k, on: !mineReacted.has(k) });
    if (r.ok) { onReplace(r.data.message); onClose(); } else setErr(dmErrorText(r.error));
  }
  async function unsend(): Promise<void> {
    const r = await call('DELETE', `/api/community/dm/messages/${m.id}`);
    if (r.ok) onDone(); else setErr(dmErrorText(r.error));
  }
  async function sendReport(): Promise<void> {
    if (!reason) return;
    const r = await call<{ reference: string; blocked: boolean }>('POST', `/api/community/dm/messages/${m.id}/report`, { reason, block: alsoBlock, ...(details.trim() ? { details: details.trim() } : {}) });
    if (r.ok) setDone(`Thanks. The team will look at it. Reference ${r.data.reference}.${r.data.blocked ? ' You blocked them.' : ''}`); else setErr(dmErrorText(r.error));
  }

  if (done) return <Sheet title="Report sent" onClose={onDone}><p style={{ margin: '4px 0 0', fontSize: 15 }} role="status">{done}</p><button type="button" className="cms-btn ink wide" onClick={onDone}>Done</button></Sheet>;
  if (report) {
    return (
      <Sheet title="Report" onClose={onClose}>
        <p className="cmd-rule" style={{ marginTop: 0 }}>{DM_COPY.reportSub}.</p>
        <fieldset className="cmd-reasons" style={{ border: 0, padding: 0 }}>
          <legend className="cms-slabel" style={{ margin: '12px 2px 4px' }}>What is wrong?</legend>
          {DM_REPORT_REASONS.map((k) => <label key={k}><input type="radio" name="dm-reason" checked={reason === k} onChange={() => setReason(k)} />{REASON_LABEL[k]}</label>)}
        </fieldset>
        <label className="cmd-srch" style={{ minHeight: 44 }}><input aria-label="Anything to add (optional)" placeholder="Anything to add (optional)" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} /></label>
        <label className="cmd-check"><input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />Also block them</label>
        {err ? <p className="cmd-err" role="alert">{err}</p> : null}
        <button type="button" className="cms-btn ink wide" disabled={!reason} onClick={() => void sendReport()}>Send report</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Message" onClose={onClose}>
      {chat ? <div className="cmd-rxrow" role="group" aria-label="React">{DM_REACTIONS.map((k) => <button key={k} type="button" aria-label={REACTION_LABEL[k]} aria-pressed={mineReacted.has(k)} onClick={() => void react(k)}><ReactionIcon name={k} size={24} /></button>)}</div> : null}
      <div>
        {chat && m.kind === 'text' ? <button type="button" className="cmd-opt" onClick={() => onReply(m)}><span className="ic"><G n="reply" s="s" /></span><span className="tx"><b>Reply</b></span></button> : null}
        {m.kind === 'text' && m.body ? <button type="button" className="cmd-opt" onClick={() => { void navigator.clipboard?.writeText(m.body ?? '').catch(() => undefined); onClose(); }}><span className="ic"><G n="copy" s="s" /></span><span className="tx"><b>Copy text</b></span></button> : null}
        {m.mine
          ? <button type="button" className="cmd-opt" onClick={() => void unsend()}><span className="ic"><G n="x" s="s" /></span><span className="tx"><b>Unsend</b><small>{DM_COPY.unsendSub}</small></span></button>
          : <button type="button" className="cmd-opt" onClick={() => setReport(true)}><span className="ic"><G n="flag" s="s" /></span><span className="tx"><b>Report</b><small>{DM_COPY.reportSub}</small></span></button>}
      </div>
      {err ? <p className="cmd-err" role="alert">{err}</p> : null}
    </Sheet>
  );
}
