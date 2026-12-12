'use client';

// KpopCards CARDS-UPGRADE-1 (ORCH, review R3-3; NET_CARDS_INVITES): a visitor who opened a free pack from an invite page and then signed in is asked, once,
// at the top of the page, whether to add the player of the link. Nothing is made without the tap; Not now drops the invite.
import type { PendingInvite } from './rhythm-zone';

export function RhythmInviteAsk({ invite, onAdd, onDismiss }: { invite: PendingInvite; onAdd: () => void; onDismiss: () => void }): React.ReactElement {
  return (
    <div className="wrap kcu-invite-ask" role="region" aria-labelledby="kcu-invite-ask-t" data-testid="kcu-invite-ask">
      <p id="kcu-invite-ask-t"><b>{invite.nick}</b> invited you. Add {invite.nick} as a friend? You see each other&rsquo;s collections. There is no chat.</p>
      <div className="kcu-invite-act">
        <button type="button" className="btn-primary" id="kcu-invite-ask-add" onClick={onAdd}>Add {invite.nick}</button>
        <button type="button" className="btn-quiet" id="kcu-invite-ask-no" onClick={onDismiss}>Not now</button>
      </div>
    </div>
  );
}
