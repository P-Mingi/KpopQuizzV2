'use client';

// CM-4: the Spaces screen of the community (prototype V2, variant A). The page hands over what is public (the open spaces, the newest line of
// each board, the hot posts); the viewer decides the rest: the joined spaces, the unread dot, the last message of each room (one read of
// the room per joined space, only with chat on). Online counts, unread counts, mentions and the circle come from cm_spaces_pulse (useSpacesPulse): drawn only when the read answered.

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { Banner } from '../ui';
import { JoinButton } from '../home/join-button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { UxButton } from '@/components/ux-v1/button';
import { appHref, call } from '@/lib/community/client';
import { useSpacesPulse } from '@/lib/community/spaces-pulse';
import { activityOf, circleOf, emptyRoomLine, fansOnline, lastLineOfMessages, lookOf, stampTime } from '@/lib/community/spaces-hub';
import { spaceLabel } from '@/lib/community/space-label';

import { useCmViewer } from '../viewer';

import { MessagesView, useDmUnread } from '../dm/messages-view';

import { Bell } from './bell';
import { DiscoverRow, FansBand, HotRow, LiveCard, OnlinePanel, RequestRow, SideRow, SpaceRow } from './hub-parts';

import type { CmHistory } from '@/lib/community/contract.types';
import type { HotPost, LastLine } from '@/lib/community/spaces-hub';
import type { PulseResult } from '@/lib/community/spaces-pulse.types';
import type { RowData } from './hub-parts';

export type Lines = Record<number, { line: LastLine | null; failed: boolean } | undefined>;

/** A public space as the page serialises it. */
export interface HubSpace {
  id: number; slug: string; name: string; label: string; kind: 'fandom' | 'lounge'; access: 'open' | 'invite'; tagline: string | null;
  chat_channel_id: number | null; last_message_at: string | null; talking: number;
  /** The newest line of its board, for a space with no chat room (News, Announcements) or a failed read. */
  board: { line: LastLine | null; at: string | null; failed: boolean };
}
export interface HubProps {
  spaces: HubSpace[]; hot: HotPost[]; hotFailed: boolean; nowMs: number; dateLabel: string;
  dayOne: { on: boolean; openedLabel: string | null };
  /** cm_spaces_pulse: unread counts, mentions, active counts per space and the circle (friends and Team). The page passes null and the island reads it itself; while it is null the rows draw today's honest state (a dot), never a number. */
  pulse: PulseResult | null;
  /** The last lines already read (a test starts from them). */
  seed?: Lines;
}


export function HubIsland(p: HubProps): React.ReactElement {
  const v = useCmViewer();
  const signIn = useSignIn();
  const [tab, setTab] = useState<'joined' | 'disc'>('joined');
  const [lines, setLines] = useState<Lines>(p.seed ?? {});
  const joined = useMemo(() => new Map(v.status === 'in' ? v.me.spaces.map((s) => [s.space_id, s]) : []), [v]);
  const chatOn = v.status === 'in' && v.chatOn;
  // CM-SP01: the real counts, signed-in only (one read per load, then at most one a minute). A test hands its own pulse.
  const live = useSpacesPulse('kpop', v.status === 'in' && p.pulse === null);
  const pulse = p.pulse ?? live;
  // CM-6: Messages sits beside Spaces once the chat is on (NET_COMMUNITY_CHAT); with it off the bar is today's single "Spaces".
  const [view, setView] = useState<'spaces' | 'msgs'>('spaces');
  const [dmUnread, refreshDmUnread] = useDmUnread(chatOn);
  const uxMe = useUxMe();

  // The last message of each joined room: one read per room, the same route the room itself uses.
  const roomIds = useMemo(() => p.spaces.filter((s) => joined.has(s.id) && s.chat_channel_id !== null).map((s) => [s.id, s.chat_channel_id!] as const), [p.spaces, joined]);
  useEffect(() => {
    if (!chatOn || roomIds.length === 0) return;
    let live = true;
    void Promise.all(roomIds.map(async ([id, ch]) => {
      const r = await call<CmHistory>('GET', `/api/community/channels/${ch}/messages?limit=12`);
      return [id, r.ok && Array.isArray(r.data.items) ? { line: lastLineOfMessages(r.data.items), failed: false } : { line: null, failed: true }] as const;
    })).then((rs) => { if (live) setLines(Object.fromEntries(rs)); });
    return () => { live = false; };
  }, [chatOn, roomIds]);

  const rowOf = (s: HubSpace, member: boolean): RowData => {
    const look = lookOf(s);
    const href = `/community/${s.slug}`;
    const dot = joined.get(s.id)?.unread_dot === true;
    const a = activityOf(pulse, s.id);
    const base = { id: s.id, name: s.name, href, look, unread: member && (dot || (a?.unreadCount ?? 0) > 0), ...(member && a ? { unreadCount: a.unreadCount, mention: a.mention, online: a.online } : {}) };
    if (!member) return { ...base, last: null, lastState: 'ok', empty: s.tagline ?? s.label, time: stampTime(s.last_message_at, p.nowMs) };
    if (s.chat_channel_id === null || !chatOn) {
      const failedBoard = s.board.failed;
      return { ...base, last: s.board.line, lastState: failedBoard ? 'failed' : 'ok', empty: s.chat_channel_id === null ? emptyRoomLine(s) : (s.tagline ?? ''), time: stampTime(s.board.at ?? s.last_message_at, p.nowMs) };
    }
    const got = lines[s.id];
    if (!got) return { ...base, last: null, lastState: 'ok', empty: '', time: stampTime(s.last_message_at, p.nowMs) };
    return { ...base, last: got.line, lastState: got.failed ? 'failed' : 'ok', empty: emptyRoomLine(s), time: stampTime(s.last_message_at, p.nowMs) };
  };

  const isIn = v.status === 'in';
  const mine = p.spaces.filter((s) => joined.has(s.id));
  const others = p.spaces.filter((s) => !joined.has(s.id));
  const liveRows = mine.filter((s) => s.talking >= 2);
  const noneYet = p.spaces.length === 0;
  const circle = circleOf(pulse);
  const fans = fansOnline(pulse);

  const topbar = (
    <div className="cms-topbar">
      {chatOn ? (
        <div className="cms-seg" role="tablist" aria-label="Community" onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') setView((x) => (x === 'spaces' ? 'msgs' : 'spaces')); }}>
          <button type="button" role="tab" aria-selected={view === 'spaces'} tabIndex={view === 'spaces' ? 0 : -1} className={view === 'spaces' ? 'on' : ''} onClick={() => setView('spaces')}>Spaces</button>
          <button type="button" role="tab" aria-selected={view === 'msgs'} tabIndex={view === 'msgs' ? 0 : -1} className={view === 'msgs' ? 'on' : ''} onClick={() => { setView('msgs'); refreshDmUnread(); }}>Messages{dmUnread ? <span className="cms-badge" aria-label={`${dmUnread} unread`}>{dmUnread}</span> : null}</button>
        </div>
      ) : <div className="cms-seg"><span className="on" aria-current="page">Spaces</span></div>}
      <Bell />
    </div>
  );
  if (chatOn && view === 'msgs') return <MessagesView topbar={topbar} userId={uxMe?.id ?? null} onChanged={refreshDmUnread} />;

  return (
    <div className="cms-root has-right" data-testid="spaces-hub" data-state={v.status}>
      <aside className="cms-side" aria-label="Community">
        {topbar}
        <div className="cms-sidelist">
          {isIn && mine.length > 0 ? (<>
            <div className="cms-slabel">Your spaces</div>
            <div className="cms-card cms-rows">{mine.map((s) => <SideRow key={s.id} row={rowOf(s, true)} />)}</div>
          </>) : null}
          <RequestRow small />
        </div>
      </aside>

      <main className="cms-main" id="cms-main">
        <div className="cms-desk"><div className="stamp"><b>{p.dateLabel}</b><span className="dot" />Community</div></div>
        <h1 className="cms-h1">{p.dayOne.on ? 'Day one' : "What's happening"}</h1>

        {v.status === 'loading' ? <div className="cms-skel" style={{ marginTop: 14, height: 168 }} aria-busy="true" /> : null}
        {v.status === 'guest' ? (
          <Banner icon="user">
            <p><b>Sign in to join a space</b></p>
            <p className="cm-small cm-muted">Read every board now. Chat opens once you join.</p>
            <div className="cm-row-wrap"><UxButton variant="primary" size="sm" onClick={() => signIn({ title: 'Sign in to join a space', sub: 'Keep your scores, streak and badges. No password needed.', returnTo: appHref('/community') })}>Sign in</UxButton></div>
          </Banner>
        ) : null}

        {p.dayOne.on ? (
          <section className="cms-card cms-day1" aria-labelledby="cms-d1">
            <div className="stamp"><b>{p.dayOne.openedLabel}</b></div>
            <h2 id="cms-d1">Welcome to day one</h2>
            <p>The community has just opened. Say hi in the Lounge, and every game you play can be shared.</p>
            <div className="cms-btnrow"><Link className="cms-btn ink" href="/community/lounge">Say hi in the Lounge</Link></div>
          </section>
        ) : null}

        {noneYet ? (
          <div className="cms-card cms-empty" style={{ marginTop: 14 }}><b>No space is open yet.</b>The team opens spaces by hand. Ask for the first one.<div><Link className="cms-btn ink sm" href="/community/requests">Request a space</Link></div></div>
        ) : p.dayOne.on ? (
          <>
            <div className="cms-sech"><h2>{isIn ? 'Your spaces' : 'Open spaces'}</h2><Link href="/community/requests">Request</Link></div>
            <div className="cms-card cms-rows">{(isIn && mine.length > 0 ? mine : p.spaces).map((s) => <Entry key={s.id} s={s} member={joined.has(s.id)} row={rowOf(s, joined.has(s.id))} />)}</div>
            <div className="cms-sech"><h2>First posts</h2><Link href="/community/lounge/write">Write</Link></div>
            <HotBlock hot={p.hot} failed={p.hotFailed} emptyHint />
          </>
        ) : (
          <>
            {fans !== null ? <FansBand fans={fans} circle={circle} /> : null}
            {liveRows.length > 0 ? (<>
              <div className="cms-sech"><h2>Live now</h2><Link href={`/community/${liveRows[0]!.slug}`}>Open {liveRows[0]!.name}</Link></div>
              <ul className="cms-livew" role="list">{liveRows.map((s) => <LiveCard key={s.id} row={rowOf(s, true)} talking={s.talking} />)}</ul>
            </>) : null}

            {isIn ? (
              <div className="cms-seg2" role="tablist" aria-label="Spaces" onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') setTab((t) => (t === 'joined' ? 'disc' : 'joined')); }}>
                <button type="button" role="tab" id="cms-t-joined" aria-selected={tab === 'joined'} aria-controls="cms-panel" tabIndex={tab === 'joined' ? 0 : -1} onClick={() => setTab('joined')}>Joined</button>
                <button type="button" role="tab" id="cms-t-disc" aria-selected={tab === 'disc'} aria-controls="cms-panel" tabIndex={tab === 'disc' ? 0 : -1} onClick={() => setTab('disc')}>Discover</button>
              </div>
            ) : <div className="cms-sech"><h2>Open spaces</h2></div>}
            <div id="cms-panel" role={isIn ? 'tabpanel' : undefined} aria-labelledby={isIn ? `cms-t-${tab}` : undefined} style={{ marginTop: 10 }}>
              {isIn && tab === 'joined' ? (mine.length > 0
                ? <div className="cms-card cms-rows">{mine.map((s) => <SpaceRow key={s.id} row={rowOf(s, true)} />)}</div>
                : <div className="cms-card cms-empty"><b>You have not joined a space yet.</b>Open Discover to pick one.<div><button type="button" className="cms-btn ink sm" onClick={() => setTab('disc')}>Discover spaces</button></div></div>
              ) : (
                <>
                  <div className="cms-card cms-rows">{(isIn ? others : p.spaces).map((s) => <Entry key={s.id} s={s} member={false} row={rowOf(s, false)} />)}</div>
                  {isIn && others.length === 0 ? <div className="cms-card cms-empty"><b>You are in every open space.</b></div> : null}
                  <p className="cms-rule">A group becomes a space when its tag in the Lounge overflows.</p>
                </>
              )}
            </div>

            <div className="cms-sech"><h2>Hot right now</h2><Link href="/community/lounge">All posts</Link></div>
            <HotBlock hot={p.hot} failed={p.hotFailed} />
          </>
        )}
        {p.dayOne.on ? null : <RequestRow />}
      </main>
      <OnlinePanel circle={circle} state={v.status === 'in' ? 'in' : v.status === 'guest' ? 'guest' : 'loading'} />
    </div>
  );
}

/** A row of the Discover list: not a member, so a Join button next to the row, and no line the fan has no right to read. */
function Entry({ s, member, row }: { s: HubSpace; member: boolean; row: RowData }): React.ReactElement {
  if (member) return <SpaceRow row={row} />;
  return (
    <DiscoverRow row={row}>
      <JoinButton spaceId={s.id} slug={s.slug} name={spaceLabel({ kind: s.kind, name: s.name, fandom_name: s.label === s.name ? null : s.label })} inviteOnly={s.access === 'invite'} compact />
    </DiscoverRow>
  );
}

function HotBlock({ hot, failed, emptyHint }: { hot: HotPost[]; failed: boolean; emptyHint?: boolean }): React.ReactElement {
  if (failed) return <div className="cms-card cms-empty" role="alert"><b>We could not load the posts.</b><Link className="cms-btn line sm" href="/community">Try again</Link></div>;
  if (hot.length === 0) {
    return emptyHint
      ? <div className="cms-card cms-empty"><b>No stories yet.</b>Your first concert, your favourite era: be the first to write one.<div><Link className="cms-btn ink sm" href="/community/lounge/write">Write the first story</Link></div></div>
      : <div className="cms-card cms-empty"><b>No hot posts yet.</b>Posts with replies or hearts from the last week show here.</div>;
  }
  return <div className="cms-card cms-rows">{hot.map((h) => <HotRow key={h.id} post={h} />)}</div>;
}
