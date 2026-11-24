'use client';

// COMMUNITY-1, lane C (CMC). Two-step sign-in for a moderator (request U2 #6 of lane D): a staff action needs aal2 (plan 6.2). The page enrols an authenticator app
// (a TOTP factor) with Supabase's own MFA calls, asks for the 6-digit code once, and returns to the mod page. The secret is shown by Supabase's own
// QR, never logged or stored here. Not the owner's setup (that one lives under the admin).

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';

import { Banner } from '../ui';

type Step = { s: 'start' } | { s: 'code'; factorId: string; qr: string; secret: string } | { s: 'done' };

export function TwoStep({ next }: { next: string }): React.ReactElement {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ s: 'start' });
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function start(): Promise<void> {
    setBusy(true); setErr('');
    try {
      const { createBrowserClient } = await import('@/lib/supabase/client');
      const db = createBrowserClient();
      const list = await db.auth.mfa.listFactors();
      const verified = list.data?.totp?.find((f) => f.status === 'verified');
      if (verified) {
        // Already enrolled: only a fresh challenge is needed to reach aal2.
        setStep({ s: 'code', factorId: verified.id, qr: '', secret: '' });
      } else {
        const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp' });
        if (error || !data) throw error ?? new Error('enroll');
        setStep({ s: 'code', factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
      }
    } catch {
      setErr('We could not start two-step sign-in. Try again.');
    }
    setBusy(false);
  }

  async function verify(factorId: string): Promise<void> {
    setBusy(true); setErr('');
    try {
      const { createBrowserClient } = await import('@/lib/supabase/client');
      const db = createBrowserClient();
      const ch = await db.auth.mfa.challenge({ factorId });
      if (ch.error || !ch.data) throw ch.error ?? new Error('challenge');
      const v = await db.auth.mfa.verify({ factorId, challengeId: ch.data.id, code: code.trim() });
      if (v.error) throw v.error;
      setStep({ s: 'done' });
      router.push(next);
      router.refresh();
    } catch {
      setErr('This code does not work. Check the app and try again.');
    }
    setBusy(false);
  }

  return (
    <div className="cm-onboard" data-testid="two-step">
      <h1 className="cm-h1" style={{ fontSize: 26 }}>Two-step sign-in</h1>
      <p className="cm-muted">Moderation needs a second step. Use an authenticator app on your phone.</p>
      {step.s === 'start' ? <UxButton variant="primary" disabled={busy} onClick={() => void start()}>Turn it on</UxButton> : null}
      {step.s === 'code' ? (
        <div className="cm-stack">
          {step.qr ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- the QR is a data URL made by Supabase */}
              <img src={step.qr} alt="QR code for your authenticator app" width={180} height={180} />
              <p className="cm-small cm-muted">Or type this key in the app: <code>{step.secret}</code></p>
            </>
          ) : <p className="cm-small cm-muted">Your authenticator app is already set up.</p>}
          <label className="cm-stack" style={{ gap: 6 }}><span className="cm-h3">6-digit code</span>
            <input className="cm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
          <UxButton variant="primary" disabled={busy || code.length !== 6} onClick={() => void verify(step.factorId)}>Confirm</UxButton>
        </div>
      ) : null}
      {step.s === 'done' ? <Banner icon="check" tone="ok"><p>Two-step sign-in is on.</p></Banner> : null}
      {err ? <Banner tone="no" icon="alert" role="alert"><p>{err}</p></Banner> : null}
    </div>
  );
}
