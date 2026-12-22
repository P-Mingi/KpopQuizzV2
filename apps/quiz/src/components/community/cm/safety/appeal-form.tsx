'use client';

import { useId, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { fanApi } from '@/lib/community/mod-client';
import { errorText } from '@/lib/community/mod-errors';

import { APPEAL_HEADING, APPEAL_LABEL, APPEAL_MAX, APPEAL_SENT_TEXT, APPEAL_SENT_TITLE, APPEAL_SUB, APPEAL_SUB_SHEET, OWNER_APPEAL_SENT_TEXT, OWNER_APPEAL_SUB, OWNER_APPEAL_SUB_SHEET, appealTextView } from './notice-model';

export interface AppealFormViewProps {
  variant: 'card' | 'sheet';
  text: string;
  /** Null: the form is open. `sent`: the thanks panel. */
  phase: 'edit' | 'sending' | 'sent';
  error: string | null;
  idPrefix?: string | undefined;
  /** The site owner took the decision: the owner reviews the appeal again, and the text says so. */
  ownerDecision?: boolean | undefined;
  onText: (s: string) => void;
  onSend: () => void;
  onCancel?: (() => void) | undefined;
}

/** The form itself (state 3 on the phone, the card beside the notice on the desktop), or the "Appeal sent" panel. Pure. */
export function AppealFormView({ variant, text, phase, error, idPrefix = 'ap', ownerDecision = false, onText, onSend, onCancel }: AppealFormViewProps): React.ReactElement {
  if (phase === 'sent') {
    return (
      <div role="status" className="grid gap-2">
        <h3 className="text-[17px] font-semibold">{APPEAL_SENT_TITLE}</h3>
        <p className="text-[15px] text-[var(--ux-muted)]">{ownerDecision ? OWNER_APPEAL_SENT_TEXT : APPEAL_SENT_TEXT}</p>
      </div>
    );
  }
  const v = appealTextView(text);
  const sending = phase === 'sending';
  const id = `${idPrefix}-body`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.canSend && !sending) onSend(); }} noValidate aria-labelledby={`${idPrefix}-h`}>
      {variant === 'card' ? <h3 id={`${idPrefix}-h`} className="text-[17px] font-semibold">{APPEAL_HEADING}</h3> : <span id={`${idPrefix}-h`} className="ux-sr">{APPEAL_HEADING}</span>}
      <p className="mt-1 text-[14px] text-[var(--ux-muted)]">{ownerDecision ? (variant === 'card' ? OWNER_APPEAL_SUB : OWNER_APPEAL_SUB_SHEET) : variant === 'card' ? APPEAL_SUB : APPEAL_SUB_SHEET}</p>
      <div className="ux-field" style={{ marginTop: 16 }}>
        <label htmlFor={id}>{APPEAL_LABEL}</label>
        <textarea
          id={id}
          className="ux-inp"
          style={{ minHeight: 120, padding: '12px 16px', resize: 'vertical' }}
          value={text}
          maxLength={APPEAL_MAX}
          disabled={sending}
          aria-invalid={v.tooLong || error ? true : undefined}
          aria-describedby={`${id}-count`}
          onChange={(e) => onText(e.target.value)}
        />
        <p id={`${id}-count`} className="ux-help" aria-live="polite">{v.countLabel}</p>
      </div>
      {error ? <p className="ux-err" role="alert">{error}</p> : null}
      <div className="ux-sh-foot" style={{ marginTop: 16 }}>
        {variant === 'sheet' && onCancel ? <UxButton variant="ghost" onClick={onCancel}>Cancel</UxButton> : null}
        <button type="submit" className="ux-btn ux-btn-primary" disabled={!v.canSend || sending}>{sending ? 'Sending' : 'Send appeal'}</button>
      </div>
    </form>
  );
}

export interface AppealFormProps {
  noticeId: number;
  variant: 'card' | 'sheet';
  /** Called once the appeal is saved (the page reloads the notice so "Your options" changes). */
  onSent?: (() => void) | undefined;
  onCancel?: (() => void) | undefined;
  /** Keeps the form on the "Appeal sent" panel (the page changed the notice under it). */
  sent?: boolean | undefined;
  appeal?: typeof fanApi.appeal | undefined;
  /** The site owner took the decision (notice.appeal.owner_decision). */
  ownerDecision?: boolean | undefined;
}

/** S21: `fanApi.appeal`, 1,000 characters with a counter. A card beside the notice on the desktop, a sheet body on the phone. */
export function AppealForm({ noticeId, variant, onSent, onCancel, sent, appeal = fanApi.appeal, ownerDecision }: AppealFormProps): React.ReactElement {
  const prefix = `ap-${useId().replace(/:/g, '')}`;
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'edit' | 'sending' | 'sent'>(sent ? 'sent' : 'edit');
  const [error, setError] = useState<string | null>(null);

  const send = async (): Promise<void> => {
    if (!appealTextView(text).canSend) return;
    setPhase('sending');
    setError(null);
    const res = await appeal(noticeId, { body: text.trim() });
    if (res.ok) {
      setPhase('sent');
      onSent?.();
      return;
    }
    setPhase('edit');
    setError(res.status === 0 ? 'You are offline. Your text is kept. Try again when you are back.' : errorText(res.error));
  };

  return <AppealFormView variant={variant} text={text} phase={sent ? 'sent' : phase} error={error} idPrefix={prefix} ownerDecision={ownerDecision} onText={setText} onSend={() => void send()} onCancel={onCancel} />;
}
