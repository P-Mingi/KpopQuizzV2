'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_INVITES): the page behind an invite link, /kpopcards/add/<code> (C1 #5). The server page gives the inviter's nickname and up to 3 of
// their cards (an InvitePeek); this draws them and one button. Signed in: "Add <nickname> as a friend" calls the accept route. A visitor: a free pack (the demo, when the site
// offers it) or the sign-in sheet; the code waits in this browser (rhythm-zone.ts usePendingInvite) and the friendship is made once the visitor is signed in. No chat, nicknames only.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { kcPath } from '@/lib/cards/kc-paths';
import { INVITE_WORDS } from '@/lib/cards/rhythm-view';
import { isApiError } from '@/lib/kpopcards/contract';
import { newKey } from '@/lib/kpopcards/registry';

import { CardFront } from './card-art';
import { useCards } from './cards-provider';
import { setPendingInvite } from './rhythm-zone';
import { useUpgradeApi } from './use-upgrade';

import type { InviteAcceptResponse, InvitePeek } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

const REWARD_LINE: Record<InviteAcceptResponse['reward'], string> = {
  paid: 'You both got 1 pack in your stack.',
  pending: 'You both get 1 pack when you open your first pack.',
  none: '',
};

export function RhythmInviteLanding({ peek }: { peek: InvitePeek }): React.ReactElement {
  const { status, byN, demo, toast } = useCards();
  const kcu = useUpgradeApi();
  const signIn = useSignIn();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<InviteAcceptResponse | null>(null);
  const [err, setErr] = useState('');
  if (!peek.valid || !peek.nickname) {
    return (
      <div className="wrap page kcu-landing" data-testid="kcu-landing">
        <h1 className="h1">This invite link does not work</h1>
        <p className="lede">The owner may have turned it off, or it is not complete. Ask your friend for a new one.</p>
        <Link className="btn-primary" href={kcPath.lobby}>Go to KpopCards</Link>
      </div>
    );
  }
  const nick = peek.nickname;
  const cards = peek.cards.map((r) => byN.get(r.n)).filter((x): x is NonNullable<typeof x> => !!x).slice(0, 3);
  const accept = async (): Promise<void> => {
    if (!kcu || busy) return;
    setBusy(true); setErr('');
    const r = await kcu.inviteAccept({ key: newKey(), code: peek.code });
    setBusy(false);
    if (isApiError(r)) { setErr(INVITE_WORDS[r.error] ?? 'Could not add your friend. Try again.'); return; }
    setDone(r);
    toast(r.already ? `You and ${r.friend} are already friends.` : `You and ${r.friend} are friends.`);
  };
  const guestSignIn = (): void => {
    setPendingInvite(peek.code, nick, false);
    signIn({ title: 'Sign in to add a friend', sub: `Then you and ${nick} are friends. We never post for you.`, returnTo: kcPath.add(peek.code) });
  };
  const guestPack = (): void => {
    setPendingInvite(peek.code, nick, true);
    router.push(`${kcPath.open('all')}?demo=1`);
  };
  return (
    <div className="wrap page kcu-landing" data-testid="kcu-landing">
      <h1 className="h1">{nick} invited you to KpopCards</h1>
      <p className="lede">KpopCards is a free K-pop photocard game. Add {nick} as a friend to see each other&rsquo;s collections. There is no chat.</p>
      {cards.length > 0 ? (
        <ul className="kcu-fan" aria-label={`Cards of ${nick}`}>
          {cards.map((c) => <li key={c.n}><CardFront card={c} /></li>)}
        </ul>
      ) : null}
      {done ? (
        <div className="kcu-landing-done" role="status" id="kcu-landing-done">
          <p><b>{done.already ? `You and ${done.friend} are already friends.` : `You and ${done.friend} are friends.`}</b> {REWARD_LINE[done.reward]}</p>
          <Link className="btn-primary" href={kcPath.lobby}>Open your packs</Link>
        </div>
      ) : status === 'ready' ? (
        <div className="kcu-landing-act">
          <button type="button" className="btn-primary xl" id="kcu-landing-add" disabled={busy || !kcu} onClick={() => void accept()}>Add {nick} as a friend</button>
          <span className="why">New players get 1 pack each when they open their first pack.</span>
        </div>
      ) : status === 'guest' ? (
        <div className="kcu-landing-act">
          {demo ? <button type="button" className="btn-primary xl" id="kcu-landing-pack" onClick={guestPack}>Open a free pack</button> : null}
          <button type="button" className={demo ? 'btn-outline' : 'btn-primary xl'} id="kcu-landing-signin" onClick={guestSignIn}>Sign in to add {nick}</button>
          <span className="why">{demo ? `Open a free pack, no account needed. Sign in after to keep your cards, then add ${nick} as a friend.` : `You become friends with ${nick} once you are signed in.`}</span>
        </div>
      ) : <p className="fr-note" role="status">Loading.</p>}
      {err ? <p className="fr-err" role="alert" id="kcu-landing-err">{err}</p> : null}
    </div>
  );
}
