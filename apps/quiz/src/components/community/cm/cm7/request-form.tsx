'use client';

// CM-7: Request a space (prototype scrReq). A signed in fan names the space, says why in 140 characters and gives up to 3 rules; the text goes through the filter on the server, then to the
// team. "Your requests" lists the fan's own with the real status. A guest is asked to sign in, nothing is read for a guest. Every failure says what happened and keeps the text typed.

import { useCallback, useEffect, useId, useState } from 'react';

import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { appHref, call } from '@/lib/community/client';

import { useCmViewer } from '../viewer';

import { Ic } from './icons';
import { NAME_MAX, RULE_MAX, STATUS_LABEL, STATUS_TONE, WHY_MAX, canSend, declineWhy, sendError, sentOn } from './request-model';

import '@/styles/community/spaces.css';
import '@/styles/community/cm7.css';

import type { ProposalMine, ProposalStatus } from '@/lib/community/server/space-proposals';

type Sent = { created: boolean } | null;

export function RequestSpaceForm({ initialMine }: { initialMine?: ProposalMine[] | undefined }): React.ReactElement {
  const v = useCmViewer();
  const signIn = useSignIn();
  const id = useId().replace(/:/g, '');
  const [name, setName] = useState('');
  const [why, setWhy] = useState('');
  const [rules, setRules] = useState(['', '', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent>(null);
  const [mine, setMine] = useState<ProposalMine[] | null | undefined>(initialMine);

  const refresh = useCallback(async (): Promise<void> => {
    const r = await call<{ proposals: ProposalMine[] }>('GET', '/api/community/space-proposals');
    setMine(r.ok ? r.data.proposals : null);
  }, []);
  useEffect(() => { if (v.status === 'in' && initialMine === undefined) void refresh(); }, [v.status, initialMine, refresh]);

  async function send(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (busy || !canSend(name, why, rules)) return;
    setBusy(true); setError(null);
    const r = await call<{ created: boolean }>('POST', '/api/community/space-proposals', { name: name.trim(), why: why.trim(), rules: rules.map((x) => x.trim()) });
    setBusy(false);
    if (r.ok) { setSent({ created: r.data.created }); setName(''); setWhy(''); setRules(['', '', '']); void refresh(); return; }
    setError(r.status === 422 && r.error.message ? r.error.message : sendError(r.status, r.error.error));
  }

  return (
    <section className="cms-root cm7 cm7-req" aria-labelledby={`${id}-h`} data-testid="request-space">
      <div className="cm7-reqhead"><span className="cms-ic" style={{ width: 36, height: 36 }} aria-hidden="true"><Ic name="req" size="s" /></span><div className="nm"><h2 id={`${id}-h`}>Request a space</h2><small>The team reads every request</small></div></div>
      {v.status === 'guest' ? (
        <div className="cms-card cm7-ask"><b>Sign in to ask for a space.</b><p>It takes one minute and the team reads every request.</p><button type="button" className="cms-btn ink" onClick={() => signIn({ title: 'Sign in to request a space.', returnTo: appHref('/community/requests') })}>Sign in</button></div>
      ) : v.status === 'loading' ? (
        <div className="cms-card cm7-ask" aria-busy="true"><b>Loading</b></div>
      ) : (
        <div className="cm7-reqgrid">
          <form className="cms-card cm7-form" onSubmit={(e) => void send(e)} noValidate>
            <label className="cm7-fld" htmlFor={`${id}-n`}><span>Space name</span><input id={`${id}-n`} className="cm7-inp" value={name} maxLength={NAME_MAX} autoComplete="off" placeholder="For example: a group name" onChange={(e) => setName(e.target.value)} /></label>
            <label className="cm7-fld" htmlFor={`${id}-w`}><span>Why should it exist?</span><textarea id={`${id}-w`} className="cm7-inp" value={why} maxLength={WHY_MAX} placeholder="One or two lines. What will people do there?" onChange={(e) => setWhy(e.target.value)} /><small>{why.length}/{WHY_MAX} characters. Filtered like any message.</small></label>
            <div className="cm7-fld"><span>3 rules for this space</span>
              {rules.map((r, i) => (
                <div className="cm7-rulei" key={i}><span className="n" aria-hidden="true">{i + 1}</span><input className="cm7-inp" aria-label={`Rule ${i + 1}`} value={r} maxLength={RULE_MAX} autoComplete="off" placeholder={['No private life or rumours', 'No spoilers in titles', 'Be kind to other fandoms'][i]} onChange={(e) => setRules(rules.map((x, j) => (j === i ? e.target.value : x)))} /></div>
              ))}
              <small>The Lounge rules always apply too: no meetups here, online only, no contact details.</small>
            </div>
            {error ? <p className="cm7-formerr" role="alert">{error}</p> : null}
            {sent ? <p className="cm7-formok" role="status">{sent.created ? 'Sent. The team will read it.' : 'You already asked for this one. It is still in review.'}</p> : null}
            <button type="submit" className="cms-btn ink cm7-wide" disabled={busy || !canSend(name, why, rules)}>{busy ? 'Sending' : 'Send to the team'}</button>
            <p className="cms-rule cm7-discord"><Ic name="info" size="xs" /><span>The team gets a private alert that holds none of your text and not your name.</span></p>
          </form>
          <div>
            <div className="cms-sech"><h2>Your requests</h2></div>
            {mine === undefined ? <div className="cms-card cm7-ask" aria-busy="true"><b>Loading</b></div> : mine === null ? (
              <div className="cms-card cm7-ask"><b>We could not load your requests.</b><button type="button" className="cms-btn line sm" onClick={() => void refresh()}>Try again</button></div>
            ) : mine.length === 0 ? (
              <div className="cms-card cm7-ask"><b>You have not asked for a space yet.</b><p>What you send shows here with its answer.</p></div>
            ) : (
              <div className="cms-card cms-rows" data-testid="my-requests">
                {mine.map((p) => {
                  const why2 = p.status === 'declined' ? declineWhy(p.decline_code) : null;
                  return (
                    <div className="cm7-reqrow" key={p.id}><span className="cms-ic" aria-hidden="true"><Ic name="req" size="s" /></span><span className="tx"><b>{p.name}</b><small>{sentOn(p.created_at)}{why2 ? ` · ${why2}` : ''}</small></span><span className={`cm7-st ${STATUS_TONE[p.status as ProposalStatus]}`}>{STATUS_LABEL[p.status as ProposalStatus]}</span></div>
                  );
                })}
              </div>
            )}
            <div className="cm7-callout cm7-mt"><Ic name="info" size="s" /><span><b>What never opens.</b> Spaces about one person, or about meeting in person. No meetups here, online only.</span></div>
          </div>
        </div>
      )}
    </section>
  );
}
