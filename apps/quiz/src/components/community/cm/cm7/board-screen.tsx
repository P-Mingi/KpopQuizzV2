'use client';

// CM-7: Today's board (prototype scrBoard). What this screen can show for real today is the date, the time to the reset at midnight UTC, and the results fans shared in the room of
// the day (cards only, the answer is never in a card). Totals, guess charts and leaderboards of the prototype have no data source in the community yet, so they are not drawn.
// The room is read after the page is up, only when the room exists and chat is on; a room that refuses or fails says so in one line.

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { fetchTransport } from '../chat/chat-api';
import { QuizCard, ResultCard } from '../chat/cards';
import { useCmViewer } from '../viewer';

import { Ic } from './icons';
import { ScreenHead } from './screen-head';

import '@/styles/community/spaces.css';
import '@/styles/community/cm7.css';
import '@/styles/community/chat.css';

import type { CmEmbed, CmMessageView } from '@/lib/community/contract.types';

type Load = { s: 'idle' } | { s: 'loading' } | { s: 'ok'; items: Array<{ id: number; handle: string; embed: Extract<CmEmbed, { kind: 'result' | 'quiz' }> }> } | { s: 'wall' } | { s: 'error' };

const MS_DAY = 86_400_000;
const pad = (n: number): string => String(n).padStart(2, '0');
const stampDay = (ms: number): string => `${new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(ms)} ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(ms)}`;
export const untilReset = (ms: number): string => { const left = MS_DAY - (ms % MS_DAY); const m = Math.floor(left / 60_000); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };

export function BoardScreen({ channelId, chatPath, nowMs: initialNow, initial }: { channelId: number | null; chatPath: string | null; nowMs?: number | undefined; initial?: Load | undefined }): React.ReactElement {
  const v = useCmViewer();
  const [now, setNow] = useState<number | null>(initialNow ?? null);
  const [load, setLoad] = useState<Load>(initial ?? { s: 'idle' });
  useEffect(() => { if (initialNow !== undefined) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, [initialNow]);
  useEffect(() => {
    if (initial || channelId === null) return;
    let live = true;
    setLoad({ s: 'loading' });
    void fetchTransport(channelId).history({ limit: 50 }).then((h) => {
      if (!live) return;
      const midnight = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
      const items = h.items.filter((i): i is CmMessageView => !('after_seq' in i)).filter((m) => m.status === 'visible' && m.embed !== null && (m.embed.kind === 'result' || m.embed.kind === 'quiz') && Date.parse(m.at) >= midnight)
        .map((m) => ({ id: m.id, handle: m.author?.handle ?? 'a fan', embed: m.embed as Extract<CmEmbed, { kind: 'result' | 'quiz' }> })).reverse();
      setLoad({ s: 'ok', items });
    }).catch((e: { status?: number }) => { if (live) setLoad(e?.status === 401 || e?.status === 403 ? { s: 'wall' } : { s: 'error' }); });
    return () => { live = false; };
  }, [channelId, initial]);
  const items = load.s === 'ok' ? load.items : [];
  const signedOut = v.status === 'guest';
  const shown = useMemo(() => items.slice(0, 12), [items]);

  return (
    <div className="cms-root cm7" data-testid="board">
      <ScreenHead title="Today's board" sub="Resets at midnight UTC" icon="board" tone="y" />
      <main className="cm7-main">
        <div className="stamp">{now !== null ? <><b>{stampDay(now)}</b><span className="dot" />New in {untilReset(now)}</> : <b>Today</b>}</div>
        <h1 className="cm7-t">Today&apos;s board</h1>
        <p className="cm7-sub">Results shared by fans today. Shared results only, never the answer.</p>
        <div className="cms-sech"><h2>Shared today</h2>{chatPath ? <Link href={chatPath}>Open the room</Link> : null}</div>
        {channelId === null || chatPath === null ? (
          <div className="cms-card cm7-ask"><b>Sharing opens with the room.</b><p>Results will show here when the room of the day is on.</p></div>
        ) : load.s === 'wall' || (load.s === 'error' && signedOut) ? (
          <div className="cms-card cm7-ask"><b>Sign in to see what fans shared.</b><p>The results of the day are for signed in fans.</p></div>
        ) : load.s === 'error' ? (
          <div className="cms-card cm7-ask"><b>We could not load today&apos;s results.</b><p>Nothing was lost. Reload the page in a moment.</p></div>
        ) : load.s === 'ok' && shown.length === 0 ? (
          <div className="cms-card cm7-ask"><b>Nobody has shared a result yet today.</b><p>Finish a game or a quiz, then share it in the room. It shows here.</p></div>
        ) : load.s === 'ok' ? (
          <div className="cm7-cards" data-testid="board-cards">
            {shown.map((m) => (m.embed.kind === 'result' ? <ResultCard key={m.id} embed={m.embed} handle={m.handle} /> : <QuizCard key={m.id} embed={m.embed} />))}
          </div>
        ) : (
          <div className="cms-card cm7-ask" aria-busy="true"><b>Loading today&apos;s results</b></div>
        )}
        {chatPath ? <Link className="cms-btn ink cm7-wide" href={chatPath}><Ic name="share" size="s" />Share my result</Link> : null}
      </main>
    </div>
  );
}
