'use client';

// AD-4: suspend (length and reason) or lift, each after a question. The actions re-check the lock on the server.
import { useActionState } from 'react';

import type { PlayerState } from '@/app/sites/[site]/(hub)/door-panel/joueurs/actions';

type Action = (prev: PlayerState | null, fd: FormData) => Promise<PlayerState>;

const ask = (question: string) => (e: React.FormEvent): void => { if (!window.confirm(question)) e.preventDefault(); };

export function SuspendForm({ id, action }: { id: string; action: Action }): React.ReactElement {
  const [state, run, busy] = useActionState(action, null);
  return (
    <form action={run} onSubmit={ask('Suspendre ce compte ? Ses quiz en ligne seront retirés jusqu\'à la levée.')} className="bva-stack">
      <input type="hidden" name="id" value={id} />
      <label>Durée
        <select name="days" defaultValue="7">
          <option value="1">1 jour</option><option value="7">7 jours</option><option value="30">30 jours</option><option value="none">Sans fin</option>
        </select>
      </label>
      <label>Motif, montré au joueur (écrivez-le en anglais)
        <input type="text" name="reason" required maxLength={300} placeholder="Example: forbidden images" />
      </label>
      <button type="submit" disabled={busy}>Suspendre</button>
      <p role="status">{state?.text}</p>
    </form>
  );
}

export function LiftForm({ id, action }: { id: string; action: Action }): React.ReactElement {
  const [state, run, busy] = useActionState(action, null);
  return (
    <form action={run} onSubmit={ask('Lever la suspension ?')} className="bva-stack">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={busy}>Lever la suspension</button>
      <p role="status">{state?.text}</p>
    </form>
  );
}
