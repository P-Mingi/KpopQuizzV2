'use client';

// COMMUNITY-1, lane C (CMC). PollBlock (plan 8.4): 2 to 6 options, one vote per member, no change. Results appear after voting or at
// close, only from 5 votes ("Results show from 5 votes" below that), always with the denominator ("62% of 21 votes").
// The numbers are the RPC's: it returns no result under the floor, and none to a viewer who has not voted while the poll is open.

import { useState } from 'react';

import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';
import { POLL_FLOOR_TEXT, pollLine } from '@/lib/community/floors';

import { useCmViewer } from '../viewer';

import type { CmPollOut } from '@/lib/community/contract.types';

export function PollBlock({ poll: initial, returnTo }: { poll: CmPollOut; returnTo: string }): React.ReactElement {
  const v = useCmViewer();
  const signIn = useSignIn();
  const toast = useUxToast();
  const [poll, setPoll] = useState(initial);
  const [busy, setBusy] = useState(false);
  const canVote = !poll.voted && !poll.closed;
  const showResults = poll.results !== null && (poll.voted || poll.closed);

  async function vote(id: number): Promise<void> {
    if (v.status !== 'in') { signIn({ title: 'Sign in to vote.', returnTo: appHref(returnTo) }); return; }
    setBusy(true);
    const r = await call<{ poll: CmPollOut }>('POST', `/api/community/polls/${poll.id}/vote`, { option_id: id });
    setBusy(false);
    if (r.ok) setPoll(r.data.poll); else toast(errorText(r.error));
  }

  return (
    <div className="cm-poll" data-testid="poll-block" role="group" aria-label="Poll">
      {poll.options.map((o) => {
        const res = poll.results?.find((x) => x.id === o.id);
        const mine = poll.my_option === o.id;
        return (
          <div key={o.id}>
            <button type="button" className="cm-poll-opt" disabled={!canVote || busy} aria-pressed={mine} onClick={() => void vote(o.id)}>
              <span>{o.label}{mine ? ' (your vote)' : ''}</span>
              {showResults && res && poll.total_votes !== null ? <span className="cm-small">{pollLine(res.votes, poll.total_votes)}</span> : null}
            </button>
            {showResults && res ? <div className="cm-poll-bar" aria-hidden="true"><i style={{ width: `${res.percent}%` }} /></div> : null}
          </div>
        );
      })}
      {!showResults && (poll.voted || poll.closed) ? <p className="cm-small cm-muted" style={{ margin: '8px 0 0' }}>{POLL_FLOOR_TEXT}</p> : null}
      {poll.closed ? <p className="cm-small cm-muted" style={{ margin: '8px 0 0' }}>This poll is closed.</p> : null}
    </div>
  );
}

