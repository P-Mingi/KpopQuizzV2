'use client';

import { useId, useState } from 'react';

import { Sheet } from '@/components/ux-v1/sheet';
import { UxButton } from '@/components/ux-v1/button';
import { fanApi } from '@/lib/community/mod-client';

import {
  ALREADY_TEXT, canSendReport, DETAILS_MAX, INITIAL_REPORT, NEVER_SEEN_TEXT, PAUSED_TEXT, publicFormHref, reasonText, REPORT_REASON_LIST, reportBody, reportOutcome,
  reportSheetTitle, SENT_TEXT, SIGNEDOUT_TEXT,
} from './report-model';

import type { ReportState, ReportTarget } from './report-model';
import type { ReportReason } from '@/lib/community/types';

/** Who and where, so the reporter knows what they are reporting. The reported text itself is never shown here (a redacted bar). */
export interface ReportContext { name?: string | undefined; handle: string; where?: string | undefined }

export interface ReportPanelProps {
  state: ReportState;
  target: ReportTarget;
  context?: ReportContext | undefined;
  /** The link of the item, for the signed-out door to the public form. */
  shareUrl?: string | null | undefined;
  idPrefix?: string | undefined;
  onReason: (r: ReportReason) => void;
  onDetails: (s: string) => void;
  onSend: () => void;
  onClose: () => void;
}

/** The body of the sheet, one render per phase. Pure: the sheet below owns the state. */
export function ReportPanel({ state, context, shareUrl, idPrefix = 'rp', onReason, onDetails, onSend, onClose }: ReportPanelProps): React.ReactElement {
  const { phase } = state;

  if (phase === 'sent') {
    return (
      <div>
        <p className="text-[15px]" role="status">{SENT_TEXT}</p>
        <div className="ux-sh-foot"><UxButton onClick={onClose}>Done</UxButton></div>
      </div>
    );
  }
  if (phase === 'already') {
    return (
      <div>
        <p className="text-[15px]" role="status">{ALREADY_TEXT}</p>
        <div className="ux-sh-foot">
          <UxButton variant="ghost" href="/settings#community">See your reports</UxButton>
          <UxButton onClick={onClose}>Close</UxButton>
        </div>
      </div>
    );
  }
  if (phase === 'paused') {
    return (
      <div>
        <p className="text-[15px]" role="status">{PAUSED_TEXT}</p>
        <div className="ux-sh-foot">
          <UxButton variant="ghost" href="/community/report">Report content to us</UxButton>
          <UxButton onClick={onClose}>Close</UxButton>
        </div>
      </div>
    );
  }
  if (phase === 'signedout') {
    return (
      <div>
        <p className="text-[15px]">{SIGNEDOUT_TEXT}</p>
        <div className="ux-sh-foot">
          <UxButton variant="ghost" onClick={onClose}>Cancel</UxButton>
          <UxButton href={publicFormHref(shareUrl)}>Open the form</UxButton>
        </div>
      </div>
    );
  }

  const sending = phase === 'sending';
  const left = DETAILS_MAX - state.details.length;
  const detailsId = `${idPrefix}-details`;
  const legendId = `${idPrefix}-legend`;
  const chosen = reasonText(state.reason);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (canSendReport(state)) onSend(); }} noValidate>
      {context ? (
        <div className="mb-3 text-[14px]">
          {context.name ? <><b className="font-semibold">{context.name}</b>{' '}</> : null}
          <span className="text-[var(--ux-muted)]">{`@${context.handle}${context.where ? ` ${context.where}` : ''}`}</span>
        </div>
      ) : null}
      <div aria-hidden="true" className="mb-4 h-8 rounded-lg border border-[var(--ux-edge)] bg-[var(--ux-line)]" data-redacted="true" />

      {phase === 'error' || phase === 'offline' ? (
        <p className="ux-err mb-3" role="alert">{state.message}</p>
      ) : null}

      <fieldset className="m-0 border-0 p-0" disabled={sending} aria-labelledby={legendId}>
        <legend id={legendId} className="mb-2 text-[15px] font-semibold">What is wrong?</legend>
        <div role="radiogroup" aria-labelledby={legendId} className="grid gap-1">
          {REPORT_REASON_LIST.map((r) => {
            const on = state.reason === r.code;
            return (
              <label
                key={r.code}
                className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] ${on ? 'bg-[var(--ux-pink-soft)] font-semibold' : 'font-medium'}`}
              >
                <input type="radio" name={`${idPrefix}-reason`} value={r.code} checked={on} onChange={() => onReason(r.code)} className="h-4 w-4 accent-[var(--ux-pink)]" />
                <span>{r.text}{r.hint ? <span className="block text-[13px] font-normal text-secondary">{r.hint}</span> : null}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="ux-field" style={{ marginTop: 16 }}>
        <label htmlFor={detailsId}>Details, optional</label>
        <textarea
          id={detailsId}
          className="ux-inp"
          style={{ minHeight: 72, padding: '12px 16px', resize: 'vertical' }}
          maxLength={DETAILS_MAX}
          value={state.details}
          disabled={sending}
          onChange={(e) => onDetails(e.target.value)}
          aria-describedby={`${detailsId}-count`}
        />
        <p id={`${detailsId}-count`} className="ux-help" aria-live="polite">{`${state.details.length} / ${DETAILS_MAX}`}<span className="ux-sr">{` (${left} left)`}</span></p>
      </div>

      <p className="ux-help">{NEVER_SEEN_TEXT}</p>
      {chosen && (phase === 'error' || phase === 'offline') ? <p className="ux-help" data-chosen="true">{chosen}</p> : null}

      <div className="ux-sh-foot">
        <UxButton variant="ghost" onClick={onClose}>Cancel</UxButton>
        <button type="submit" className="ux-btn ux-btn-primary" disabled={!canSendReport(state) || sending}>{sending ? 'Sending' : 'Send'}</button>
      </div>
    </form>
  );
}

export interface ReportSheetProps {
  open: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
  /** Space id of the item, when it lives in a space (the report is routed to that space's staff). */
  spaceId?: number | undefined;
  context?: ReportContext | undefined;
  /** Signed out: the sheet is the door to the public form (state 8). */
  signedIn?: boolean | undefined;
  shareUrl?: string | null | undefined;
  /** Called after a sent report; `hidden` is true when the item is now hidden for everyone while a moderator looks. */
  onReported?: ((r: { hidden: boolean }) => void) | undefined;
  /** The fetch helper, replaced in tests. */
  report?: typeof fanApi.report | undefined;
}

/** S20: report a message, post, comment or fan. 13 reasons, 500 characters of details, `fanApi.report`. */
export function ReportSheet({ open, onClose, targetType, targetId, spaceId, context, signedIn = true, shareUrl, onReported, report = fanApi.report }: ReportSheetProps): React.ReactElement | null {
  const id = useId().replace(/:/g, '');
  const [state, setState] = useState<ReportState>(INITIAL_REPORT);

  const phase = signedIn ? state.phase : 'signedout';
  const shown: ReportState = signedIn ? state : { ...state, phase: 'signedout' };

  const close = (): void => {
    onClose();
    // The next opening starts clean: a finished report is never shown again for another item.
    setState(INITIAL_REPORT);
  };

  const send = async (): Promise<void> => {
    const body = reportBody(targetType, targetId, state, spaceId);
    if (!body || !canSendReport(state)) return;
    setState((s) => ({ ...s, phase: 'sending', message: null }));
    const out = reportOutcome(await report(body));
    setState((s) => ({ ...s, phase: out.phase, message: out.message }));
    if (out.phase === 'sent') onReported?.({ hidden: out.hidden });
  };

  return (
    <Sheet open={open} onClose={close} title={reportSheetTitle(phase, targetType)} width={480}>
      <ReportPanel
        state={shown}
        target={targetType}
        context={context}
        shareUrl={shareUrl}
        idPrefix={`rp-${id}`}
        onReason={(r) => setState((s) => ({ ...s, reason: r, phase: s.phase === 'error' || s.phase === 'offline' ? 'pick' : s.phase }))}
        onDetails={(details) => setState((s) => ({ ...s, details: details.slice(0, DETAILS_MAX) }))}
        onSend={() => void send()}
        onClose={close}
      />
    </Sheet>
  );
}
