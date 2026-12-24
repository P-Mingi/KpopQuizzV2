'use client';

// CM-6: Messages inside the community hub (prototype V2: msgs, convo, msgreq, newmsg, add). No page of its own: the hub swaps its Spaces
// screen for this one. The inbox (Chats and Requests), a conversation, a new message and the friends; the realtime hub of the viewer
// (effects.dm on cm:u:{user_id}) says when to read again, with ids only.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { call } from '@/lib/community/client';
import { DM_COPY, SearchPace, dmErrorText, filterInbox, inboxTime, nameOf, previewOf } from '@/lib/community/dm-ui';
import { openUserSocket } from '@/lib/community/realtime-client';

import { Conversation } from './conversation';
import { Ava, G } from './parts';

import type { CmAuthor, CmDmInbox, CmDmInboxItem, CmDmUnread, CmFriendList, Id, RtDm } from '@/lib/community/contract.types';

type Screen = { k: 'inbox' } | { k: 'thread'; id: Id; other: CmAuthor | null } | { k: 'to'; other: CmAuthor } | { k: 'new' } | { k: 'add' };
export type DmLive = (RtDm & { n: number }) | null;

/** The number on the Messages tab: unread messages plus requests. Read once when on, then again on `refresh()`. */
export function useDmUnread(on: boolean): [number | null, () => void] {
  const [n, setN] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void call<CmDmUnread>('GET', '/api/community/dm/unread').then((r) => { if (live && r.ok) setN(r.data.messages + r.data.requests); });
    return () => { live = false; };
  }, [on, tick]);
  return [n, useCallback(() => setTick((t) => t + 1), [])];
}

/** The viewer's hub of realtime events, ids only. Closed when the view goes. */
export function useDmLive(userId: string | null): DmLive {
  const [live, setLive] = useState<DmLive>(null);
  useEffect(() => {
    if (!userId) return;
    let n = 0;
    const s = openUserSocket({ userId, onDm: (e) => { n += 1; setLive({ ...e, n }); } });
    return () => s.close();
  }, [userId]);
  return live;
}

export interface MessagesViewProps {
  /** The bar with the Spaces | Messages tabs and the bell, drawn by the hub. */
  topbar: React.ReactNode;
  /** The viewer's id (for the realtime hub); null while unknown. */
  userId: string | null;
  /** The inbox changed: the hub reads the unread count again. */
  onChanged?: () => void;
  nowMs?: number;
  /** For the tests: the first answers. */
  seed?: { main?: CmDmInbox; requests?: CmDmInbox };
}

export function MessagesView(p: MessagesViewProps): React.ReactElement {
  const [screen, setScreen] = useState<Screen>({ k: 'inbox' });
  const [tab, setTab] = useState<'chats' | 'reqs'>('chats');
  const [q, setQ] = useState('');
  const [main, setMain] = useState<CmDmInbox | null>(p.seed?.main ?? null);
  const [reqs, setReqs] = useState<CmDmInbox | null>(p.seed?.requests ?? null);
  const [failed, setFailed] = useState(false);
  const live = useDmLive(p.userId);
  const now = p.nowMs ?? Date.now();
  const onChanged = p.onChanged;

  const loadInbox = useCallback(async (): Promise<void> => {
    const [a, b] = await Promise.all([call<CmDmInbox>('GET', '/api/community/dm/inbox?box=main'), call<CmDmInbox>('GET', '/api/community/dm/inbox?box=requests')]);
    if (a.ok) setMain(a.data); if (b.ok) setReqs(b.data);
    setFailed(!a.ok || !b.ok);
  }, []);
  useEffect(() => { if (!p.seed) void loadInbox(); }, [loadInbox, p.seed]);
  const timer = useRef<number | null>(null);
  const changed = useCallback((): void => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void loadInbox(); onChanged?.(); }, 300);
  }, [loadInbox, onChanged]);
  useEffect(() => { if (live && live.event !== 'dm_typing') changed(); }, [live, changed]);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const open = (t: CmDmInboxItem): void => setScreen({ k: 'thread', id: t.thread_id, other: t.with });
  const current = screen.k === 'thread' ? screen.id : null;
  const inConvo = screen.k !== 'inbox';

  const list = (
    <Inbox tab={tab} setTab={setTab} q={q} setQ={setQ} main={main} reqs={reqs} failed={failed} current={current} nowMs={now} onOpen={open} onRetry={() => void loadInbox()} />
  );

  return (
    <div className={`cms-root has-right${inConvo ? ' cmd-in-convo' : ''}`} data-testid="dm-view" data-screen={screen.k}>
      <aside className="cms-side" aria-label="Community">
        {p.topbar}
        <div className="cms-sidelist" style={{ marginTop: 12 }}>{list}</div>
      </aside>

      <main className={`cms-main cmd-main`} id="cms-main">
        {screen.k === 'inbox' ? (
          <div className="cmd-pad">
            <div className="cmd-inbt"><h1>Messages</h1><button type="button" className="cms-ib" aria-label="New message" onClick={() => setScreen({ k: 'new' })}><G n="pen" /></button></div>
            <div className="cms-btnrow" style={{ margin: '0 0 12px' }}><button type="button" className="cms-btn ink" onClick={() => setScreen({ k: 'add' })}><G n="useradd" s="s" />Add a friend</button></div>
            <div className="cmd-phone">{list}</div>
            <p className="cmd-rule"><G n="shield" s="xs" /><span>{DM_COPY.rule}</span></p>
          </div>
        ) : screen.k === 'thread' ? (
          <Conversation threadId={screen.id} other={screen.other} live={live} onBack={() => setScreen({ k: 'inbox' })} onChanged={changed} />
        ) : screen.k === 'to' ? (
          <Conversation threadId={null} other={screen.other} live={live} onBack={() => setScreen({ k: 'new' })} backLabel="Back" onThread={(id) => setScreen({ k: 'thread', id, other: screen.other })} onChanged={changed} />
        ) : (
          <People mode={screen.k} onBack={() => setScreen({ k: 'inbox' })} onPick={(other) => setScreen({ k: 'to', other })} onChanged={changed} />
        )}
      </main>

      <aside className="cms-right cmd-right" aria-label={screen.k === 'thread' ? 'About this chat' : 'Tips'}>
        <div className="sl" style={{ marginTop: 0 }}>Tips</div>
        <p className="cmd-rule" style={{ marginTop: 0 }}>{DM_COPY.tips}</p>
        <p className="cmd-rule">{DM_COPY.checked}</p>
      </aside>
    </div>
  );
}

function Inbox(p: { tab: 'chats' | 'reqs'; setTab: (t: 'chats' | 'reqs') => void; q: string; setQ: (q: string) => void; main: CmDmInbox | null; reqs: CmDmInbox | null; failed: boolean; current: Id | null; nowMs: number; onOpen: (t: CmDmInboxItem) => void; onRetry: () => void }): React.ReactElement {
  const box = p.tab === 'chats' ? p.main : p.reqs;
  const rows = useMemo(() => (box ? filterInbox(box.threads, p.q) : null), [box, p.q]);
  const nReq = p.reqs?.threads.length ?? 0;
  const empty = p.tab === 'chats' ? DM_COPY.emptyChats : DM_COPY.emptyRequests;
  return (
    <div className="cmd-inbox">
      <label className="cmd-srch"><G n="search" s="s" /><input aria-label="Search messages" placeholder="Search" value={p.q} onChange={(e) => p.setQ(e.target.value)} /></label>
      <div className="cms-seg cmd-tabs" role="tablist" aria-label="Messages">
        <button type="button" role="tab" aria-selected={p.tab === 'chats'} className={p.tab === 'chats' ? 'on' : ''} onClick={() => p.setTab('chats')}>Chats</button>
        <button type="button" role="tab" aria-selected={p.tab === 'reqs'} className={p.tab === 'reqs' ? 'on' : ''} onClick={() => p.setTab('reqs')}>Requests{nReq > 0 ? <span className="cms-badge" aria-label={`${nReq} requests`}>{nReq}</span> : null}</button>
      </div>
      <div className="cms-card cms-rows cmd-list" role="tabpanel">
        {rows === null ? (p.failed
          ? <div className="cms-empty" role="alert"><b>We could not load your messages.</b><button type="button" className="cms-btn line sm" onClick={p.onRetry}>Try again</button></div>
          : <div className="cms-skel" aria-busy="true" />)
          : rows.length === 0 ? (p.q.trim() ? <div className="cms-empty"><b>No match</b>Try another name.</div> : <div className="cms-empty"><b>{empty.title}</b>{empty.body}</div>)
          : rows.map((t) => (
            <button key={t.thread_id} type="button" className={`cmd-row${t.unread > 0 || t.pending ? ' unr' : ''}${p.current === t.thread_id ? ' on' : ''}`} aria-current={p.current === t.thread_id ? 'true' : undefined} onClick={() => p.onOpen(t)} data-testid="dm-row">
              <Ava who={t.with} size="lg" />
              <span className="tx"><b>{nameOf(t.with)}</b><small>{previewOf(t.last)}</small></span>
              <span className="rt"><span>{inboxTime(t.at, p.nowMs)}</span>{t.unread > 0 ? <span className="cms-badge" aria-label={`${t.unread} unread`}>{t.unread}</span> : t.muted ? <span aria-label="Muted"><G n="mute" s="xs" /></span> : null}</span>
            </button>
          ))}
      </div>
    </div>
  );
}

const PACE = new SearchPace();

/** New message and Add a friend: friends first, then the member search (paced under the server's 30 a minute). */
function People({ mode, onBack, onPick, onChanged }: { mode: 'new' | 'add'; onBack: () => void; onPick: (a: CmAuthor) => void; onChanged: () => void }): React.ReactElement {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Array<CmAuthor & { friend: boolean }> | null>(null);
  const [friends, setFriends] = useState<CmFriendList | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const t = useRef<number | null>(null);

  const loadFriends = useCallback(async (): Promise<void> => {
    const r = await call<CmFriendList>('GET', '/api/community/friends');
    if (r.ok) setFriends(r.data);
  }, []);
  useEffect(() => { void loadFriends(); }, [loadFriends]);
  useEffect(() => {
    if (t.current) window.clearTimeout(t.current);
    const s = q.trim().replace(/^@/, '');
    if (s.length < 2) { setFound(null); return; }
    t.current = window.setTimeout(() => {
      if (!PACE.ask(Date.now())) return;
      void call<{ members: Array<CmAuthor & { friend: boolean }> }>('GET', `/api/community/dm/search?q=${encodeURIComponent(s)}`).then((r) => { if (r.ok) setFound(r.data.members); });
    }, PACE.waitMs);
    return () => { if (t.current) window.clearTimeout(t.current); };
  }, [q]);

  async function add(a: CmAuthor): Promise<void> {
    const r = await call<{ friend: boolean }>('POST', '/api/community/friends', { to: a.id });
    setNote((n) => ({ ...n, [a.id]: r.ok ? (r.data.friend ? 'Friends' : 'Request sent') : dmErrorText(r.error) }));
    if (r.ok) { void loadFriends(); onChanged(); }
  }
  async function answer(a: CmAuthor, accept: boolean): Promise<void> {
    const r = await call('POST', '/api/community/friends/answer', { from: a.id, accept });
    if (r.ok) { void loadFriends(); onChanged(); } else setNote((n) => ({ ...n, [a.id]: dmErrorText(r.error) }));
  }

  const isFriend = new Set(friends?.friends.map((f) => f.id) ?? []);
  const sent = new Set(friends?.sent.map((f) => f.id) ?? []);
  const row = (a: CmAuthor, sub: string): React.ReactElement => (
    <div key={a.id} className="cmd-row" data-testid="dm-person">
      <Ava who={a} size="lg" />
      <span className="tx"><b>{nameOf(a)}</b><small>{note[a.id] ?? sub}</small></span>
      {mode === 'add' && !isFriend.has(a.id)
        ? <button type="button" className="cms-btn line sm" disabled={sent.has(a.id)} onClick={() => void add(a)}>{sent.has(a.id) ? 'Request sent' : 'Add friend'}</button>
        : <button type="button" className="cms-ib" aria-label={`Message ${nameOf(a)}`} onClick={() => onPick(a)}><G n="chev" /></button>}
    </div>
  );

  return (
    <section className="cmd-convo" aria-label={mode === 'add' ? 'Add a friend' : 'New message'}>
      <div className="cmd-shd"><button type="button" className="cms-ib" aria-label="Back" onClick={onBack}><G n="back" /></button><div className="nm"><b>{mode === 'add' ? 'Add a friend' : 'New message'}</b><small>{DM_COPY.newMessageSub}</small></div></div>
      <div className="cmd-pad">
        <label className="cmd-srch"><b>To:</b><input aria-label="Search a username" placeholder="Search a username" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></label>
        {mode === 'add' && friends && friends.received.length > 0 ? (<>
          <div className="cms-slabel">Friend requests</div>
          <div className="cms-card cms-rows">{friends.received.map((a) => (
            <div key={a.id} className="cmd-row"><Ava who={a} size="lg" /><span className="tx"><b>{nameOf(a)}</b><small>{note[a.id] ?? `@${a.handle}`}</small></span>
              <span className="cms-btnrow" style={{ marginTop: 0, flexWrap: 'nowrap' }}><button type="button" className="cms-btn ink sm" onClick={() => void answer(a, true)}>Accept</button><button type="button" className="cms-btn line sm" onClick={() => void answer(a, false)}>Decline</button></span></div>
          ))}</div>
        </>) : null}
        {found ? (<>
          <div className="cms-slabel">Members</div>
          <div className="cms-card cms-rows">{found.length === 0 ? <div className="cms-empty"><b>No member found</b>Check the username.</div> : found.map((a) => row(a, a.friend || isFriend.has(a.id) ? 'Friend' : 'Member · starts as a request'))}</div>
        </>) : friends && friends.friends.length > 0 ? (<>
          <div className="cms-slabel">Friends</div>
          <div className="cms-card cms-rows">{friends.friends.map((a) => row(a, 'Friend'))}</div>
        </>) : null}
        <p className="cmd-rule">{DM_COPY.newMessageRule}</p>
      </div>
    </section>
  );
}
