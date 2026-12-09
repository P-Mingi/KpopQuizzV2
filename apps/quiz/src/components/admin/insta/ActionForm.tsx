'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

import { IDLE } from '@/app/(site)/admin/insta/action-types';

import { BTN, BTN_DANGER, BTN_PRIMARY, NOTE_ALERT, NOTE_OK } from './ui';

import type { ActionState } from '@/app/(site)/admin/insta/action-types';

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** A form bound to one server action. The answer shows in a live region under the form (a screen reader hears it), in French, never a raw error. */
export function ActionForm({ action, children, className }: { action: Action; children: React.ReactNode; className?: string }): React.ReactElement {
  const [state, formAction] = useActionState(action, IDLE);
  return (
    <form action={formAction} className={className ?? 'flex flex-col gap-3'}>
      {children}
      <p role="status" aria-live="polite" className={state.message === '' ? 'sr-only' : `${state.ok ? NOTE_OK : NOTE_ALERT} whitespace-pre-line`}>{state.message}</p>
    </form>
  );
}

export function Submit({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'primary' | 'danger' }): React.ReactElement {
  const { pending } = useFormStatus();
  const cls = variant === 'primary' ? BTN_PRIMARY : variant === 'danger' ? BTN_DANGER : BTN;
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={cls}>
      {pending ? 'En cours' : children}
    </button>
  );
}

export const Hidden = ({ name, value }: { name: string; value: string | number }): React.ReactElement => <input type="hidden" name={name} value={String(value)} />;
