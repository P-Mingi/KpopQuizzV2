'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_INVITES): the invite card (C1 #5, decision D-15). One reusable link per player, copied or shared in one tap,
// turned off or replaced in one tap. It stands in the lobby's Friends box and in the Friends dialog, in place of the 24-hour code, while NET_CARDS_INVITES is on.
// The link itself carries a code and nothing else; its page (/kpopcards/add/{code}) shows the nickname and up to three cards, which this card says
// under the link (review R3-2). Reward and caps are the server's; this screen only says them.
import { useCallback, useEffect, useState } from 'react';

import { INVITE_WORDS, inviteCounters } from '@/lib/cards/rhythm-view';
import { isApiError } from '@/lib/kpopcards/contract';
import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';

import { useCards } from './cards-provider';

/** What a stranger with the link sees (cards_invite_peek, 137: the nickname and up to three cards, starred first, then the rarest). */
export const INVITE_SEEN = 'Anyone with this link sees your nickname and up to three of your cards, and can add you as a friend.';
import { useUpgradeApi } from './use-upgrade';

import type { InviteState } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

export function RhythmInviteCard({ className = '' }: { className?: string }): React.ReactElement | null {
  const kcu = useUpgradeApi();
  const { toast } = useCards();
  const [s, setS] = useState<InviteState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function'); }, []);
  useEffect(() => {
    let live = true;
    void kcu?.invite().then((r) => { if (live && !isApiError(r)) setS(r); });
    return () => { live = false; };
  }, [kcu]);
  const set = useCallback(async (action: 'new' | 'revoke'): Promise<void> => {
    if (!kcu || busy) return;
    setBusy(true); setMsg('');
    const r = await kcu.inviteSet({ action });
    setBusy(false);
    if (isApiError(r)) { setMsg(INVITE_WORDS[r.error] ?? 'Could not change the link. Try again.'); return; }
    setS(r);
  }, [kcu, busy]);
  if (!kcu) return null;
  const link = s?.link ?? null;
  const url = link ? (link.url.startsWith('/') && typeof window !== 'undefined' ? `${window.location.origin}${link.url}` : link.url) : '';
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { toast('Could not copy. Select the link and copy it.'); }
  };
  const share = async (): Promise<void> => {
    try { await navigator.share({ title: 'KpopCards', text: 'Add me on KpopCards.', url }); } catch { /* the sheet was closed */ }
  };
  return (
    <div className={`kcu-invite ${className}`.trim()} data-testid="kcu-invite">
      <p className="kcu-invite-line" id="kcu-invite-line">{UPGRADE_COPY.inviteLine}</p>
      {link ? (
        <>
          <label className="sr-only" htmlFor="kcu-invite-url">Your invite link</label>
          <input id="kcu-invite-url" className="search-in kcu-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
          <div className="kcu-invite-act">
            <button type="button" className="btn-primary" id="kcu-invite-copy" onClick={() => void copy()}>Copy link</button>
            {canShare ? <button type="button" className="btn-outline" id="kcu-invite-share" onClick={() => void share()}>Share</button> : null}
            <button type="button" className="btn-quiet" id="kcu-invite-new" disabled={busy} onClick={() => void set('new')}>New link</button>
            <button type="button" className="btn-quiet" id="kcu-invite-off" disabled={busy} onClick={() => void set('revoke')}>Turn off</button>
          </div>
          <p className="why">The old link stops working when you make a new one. {link.uses} of {link.cap} uses.</p>
          <p className="why" id="kcu-invite-who">{INVITE_SEEN}</p>
        </>
      ) : (
        <div className="kcu-invite-act"><button type="button" className="btn-primary" id="kcu-invite-make" disabled={busy || !s} onClick={() => void set('new')}>Make my invite link</button></div>
      )}
      {s ? <p className="why" id="kcu-invite-count">{inviteCounters(s)}</p> : null}
      {msg ? <p className="fr-err" role="alert">{msg}</p> : null}
    </div>
  );
}
