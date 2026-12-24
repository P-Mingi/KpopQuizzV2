'use client';

// Owner console, tab Spaces (CM-9): name a moderator of one space in two clicks. Click 1 is "Add moderator" on the row, click 2 is "Appoint @handle" in this
// dialog, after the handle is typed. No age is read or shown: the server answers ok or one plain sentence. The route appoints by handle (cm_user_by_handle then
// cm_grant_role); the moderator starts a 30 day probation like every appointment. Only the owner sees this dialog: anyone else appoints from the approved applications of Roles.

import { useState } from 'react';

import { moderatorFailText, spaceTitle } from '@/lib/community/console-view';
import { adminApi } from '@/lib/community/mod-client';

import { Dialog, DialogFoot, ErrorLine, Field, TextInput } from './ui';
import { failText } from './use-load';

import type { CmAdminSpace } from '@/lib/community/contract.types';

export const cleanHandle = (v: string): string => v.trim().replace(/^@/, '');

export interface AddModeratorProps {
  space: Pick<CmAdminSpace, 'id' | 'name' | 'kind'>;
  onClose: () => void;
  /** Called once the moderator is named, with the handle that was sent. */
  onDone: (handle: string) => void;
  /** Seeds for tests. */
  initialHandle?: string;
  initialError?: string | null;
}

export function AddModerator({ space, onClose, onDone, initialHandle = '', initialError = null }: AddModeratorProps): React.ReactElement {
  const [raw, setRaw] = useState(initialHandle);
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);
  const handle = cleanHandle(raw);
  const ready = handle.length >= 2;

  const submit = async (): Promise<void> => {
    if (!ready || busy) return;
    setBusy(true);
    const r = await adminApi.addModerator(space.id, handle);
    setBusy(false);
    if (r.ok) {
      setError(null);
      onDone(handle);
    } else setError(r.status === 0 || r.error.error === 'bad_origin' ? failText(r) : (moderatorFailText(r.error.error) ?? failText(r)));
  };

  return (
    <Dialog title={`Add a moderator to ${spaceTitle(space)}`} onClose={onClose}>
      <p className="mt-2 text-sm text-primary">Type the handle of the fan, then appoint. They are told, and their 30 days of probation start now. You can revoke them from Roles.</p>
      <form className="mt-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="Handle of the fan">{(id) => <TextInput id={id} value={raw} onChange={(e) => setRaw(e.target.value)} maxLength={41} autoComplete="off" spellCheck={false} />}</Field>
      </form>
      <ErrorLine text={error} />
      <DialogFoot onCancel={onClose} confirm={ready ? `Appoint @${handle}` : 'Appoint'} busy={busy} disabled={!ready} onConfirm={() => void submit()} />
    </Dialog>
  );
}
