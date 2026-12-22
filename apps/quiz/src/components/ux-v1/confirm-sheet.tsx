'use client';

import { useId, useRef } from 'react';

import { Sheet } from './sheet';

interface ConfirmSheetProps {
  open: boolean;
  title: string;
  body: React.ReactNode;
  /** The destructive / leaving choice ("Leave"): ghost. */
  confirmLabel: string;
  /** The safe choice ("Keep playing"): primary, focused first. */
  cancelLabel: string;
  onConfirm: () => void;
  /** Also called by Escape and the backdrop. */
  onCancel: () => void;
  /** Kit gallery only: render in the page flow. */
  inline?: boolean;
  /** Optional block between the text and the buttons (a field to type in, an option, an error). Absent: nothing is rendered. */
  extra?: React.ReactNode;
  /** Optional: the confirm button is disabled (a field is not filled in yet, or a request is running). Absent: enabled. */
  confirmDisabled?: boolean;
  /** Optional (UX-1 Q5, prototype A): the two buttons full width, the safe one first; plus a class on the sheet for its page's CSS. Absent: today's row. */
  stacked?: boolean;
  className?: string;
}

/**
 * Confirm sheet (role=alertdialog), e.g. "Leave this quiz?" (16.7 quit confirm):
 * the safe action is primary and gets the focus; Escape and the backdrop cancel.
 */
export function ConfirmSheet({ open, title, body, confirmLabel, cancelLabel, onConfirm, onCancel, inline, extra, confirmDisabled, stacked, className }: ConfirmSheetProps): React.ReactElement | null {
  const keep = useRef<HTMLButtonElement>(null);
  const pid = `ux-confirm-p-${useId().replace(/:/g, '')}`;
  return (
    <Sheet open={open} onClose={onCancel} title={title} role="alertdialog" hideClose width={400} initialFocus={keep} describedBy={pid} inline={inline} className={[stacked ? 'ux-confirm-stacked' : '', className ?? ''].filter(Boolean).join(' ') || undefined}>
      <p className="ux-sh-p" id={pid}>{body}</p>
      {extra}
      {stacked ? (
        <div className="ux-sh-foot">
          <button type="button" ref={keep} className="ux-btn ux-btn-primary" onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className="ux-btn ux-btn-ghost" onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</button>
        </div>
      ) : (
        <div className="ux-sh-foot">
          <button type="button" className="ux-btn ux-btn-ghost" onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</button>
          <button type="button" ref={keep} className="ux-btn ux-btn-primary" onClick={onCancel}>{cancelLabel}</button>
        </div>
      )}
    </Sheet>
  );
}
