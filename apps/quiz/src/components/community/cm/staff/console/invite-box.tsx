'use client';

// Invite codes (owner only, shown ONCE): a code is made server side, only its hash is stored. This box asks for the uses and the days,
// shows the code a single time with a Copy button, and forgets it when it is closed. Lane D (CMD).

import { useState } from 'react';

import { adminApi } from '@/lib/community/mod-client';

import { Btn, ErrorLine, Field, TextInput } from './ui';
import { failText } from './use-load';

export function InviteBox({ spaceId, spaceName, initialCode, onClose }: { spaceId: number; spaceName: string; initialCode?: string; onClose?: () => void }): React.ReactElement {
  const [uses, setUses] = useState('20');
  const [days, setDays] = useState('14');
  const [code, setCode] = useState<string | null>(initialCode ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const make = async (): Promise<void> => {
    const n = Number(uses);
    const d = days.trim() === '' ? undefined : Number(days);
    if (!Number.isInteger(n) || n < 1 || n > 500 || (d !== undefined && (!Number.isInteger(d) || d < 1 || d > 90))) {
      setError('Uses must be 1 to 500 and days 1 to 90.');
      return;
    }
    setBusy(true);
    const r = await adminApi.invite(spaceId, n, d);
    setBusy(false);
    if (r.ok) {
      setCode(r.data.code);
      setError(null);
    } else setError(failText(r));
  };

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code ?? '');
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col gap-3" aria-label={`Invite code for ${spaceName}`}>
      {code === null ? (
        <>
          <p className="text-sm text-secondary">Fans need a code to join {spaceName} while access is Invite. The code is shown once.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Uses">{(id) => <TextInput id={id} inputMode="numeric" value={uses} onChange={(e) => setUses(e.target.value)} />}</Field>
            <Field label="Days it lasts">{(id) => <TextInput id={id} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />}</Field>
          </div>
          <ErrorLine text={error} />
          <div className="flex justify-end gap-2">
            {onClose ? <Btn onClick={onClose}>Close</Btn> : null}
            <Btn tone="primary" onClick={() => void make()} disabled={busy}>Make a code</Btn>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-primary">Copy this code now. It is shown once and cannot be read again.</p>
          <p className="rounded-lg border border-default bg-primary px-3 py-2 font-mono text-base text-primary select-all" data-testid="invite-code">{code}</p>
          <div className="flex justify-end gap-2">
            <Btn onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Btn>
            <Btn
              tone="primary"
              onClick={() => {
                setCode(null);
                onClose?.();
              }}
            >
              Done
            </Btn>
          </div>
          <p aria-live="polite" className="sr-only">{copied ? 'Code copied' : ''}</p>
        </>
      )}
    </div>
  );
}
