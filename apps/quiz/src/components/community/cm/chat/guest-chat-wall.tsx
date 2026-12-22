'use client';

// COMMUNITY-1 lane B (board S12 and S17): the chat of a guest, of a signed-in fan who has not joined, and of an invite-only space.
// It receives NO messages: no message text is in the HTML or in any request for a guest or a non-member (history is fetched only for
// members, `cm_topic_ok` is false without `auth.uid()`). The "fans posted today" line is shown from 3 and dropped below it, never "0".

import { useState } from 'react';

import { FLOORS } from '@/lib/community/types';
import { CHAT } from './copy';
import { IcMsg, IcUser } from './icons';

export interface GuestChatWallProps {
  mode: 'guest' | 'not_joined' | 'invite';
  roomName: string;
  topic: string | null;
  spaceName: string;
  postedToday: number | null;
  onSignIn: () => void;
  onJoin: (inviteCode?: string) => void;
  /** An error line of the join (invalid invite, not stamped...). */
  error?: string | null;
  busy?: boolean;
}

export function GuestChatWall({ mode, roomName, topic, spaceName, postedToday, onSignIn, onJoin, error, busy }: GuestChatWallProps): React.ReactElement {
  const [code, setCode] = useState('');
  const pulse = postedToday !== null && postedToday >= FLOORS.postedToday ? CHAT.postedToday(postedToday) : null;
  const title = mode === 'guest' ? CHAT.guestTitle(spaceName) : mode === 'invite' ? CHAT.inviteWall : CHAT.notJoinedTitle;
  return (
    <section className="cmc-wall" aria-labelledby="cmc-wall-t" data-mode={mode} data-testid="chat-wall">
      <header><h1><span aria-hidden="true">#</span>{roomName}</h1>{topic ? <p>{topic}</p> : null}</header>
      <div className="cmc-wall-b">
        {mode === 'not_joined' ? <IcUser size={28} /> : <IcMsg size={28} />}
        {pulse ? <p className="cmc-wall-pulse">{pulse}</p> : null}
        <h2 id="cmc-wall-t">{title}</h2>
        {mode === 'guest' ? <button type="button" className="ux-btn ux-btn-primary" onClick={onSignIn}>{CHAT.guestSignIn}</button> : null}
        {mode === 'not_joined' ? <button type="button" className="ux-btn ux-btn-primary" disabled={busy} onClick={() => onJoin()}>{CHAT.notJoinedBtn(spaceName)}</button> : null}
        {mode === 'invite' ? (
          <form className="cmc-invite" onSubmit={(e) => { e.preventDefault(); if (code.trim()) onJoin(code.trim()); }}>
            <label htmlFor="cmc-invite-code">Invite code</label>
            <input id="cmc-invite-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" />
            <button type="submit" className="ux-btn ux-btn-primary" disabled={busy || !code.trim()}>{CHAT.notJoinedBtn(spaceName)}</button>
            <p>Guests sign in first. The board stays readable.</p>
          </form>
        ) : null}
        {error ? <p className="cmc-wall-err" role="alert">{error}</p> : null}
      </div>
    </section>
  );
}
