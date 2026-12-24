// S20 report sheet: the pure part. Phases, titles, the body sent to `fanApi.report`, and what each answer of the API turns into.

import { errorText } from '@/lib/community/mod-errors';
import { REPORT_REASONS, REPORT_REASON_HINT, REPORT_REASON_TEXT } from '@/lib/community/types';

import type { ApiResult } from '@/lib/community/mod-client';
import type { ReportBody } from '@/lib/community/contract.types';
import type { ReportReason } from '@/lib/community/types';

export const DETAILS_MAX = 500;

/** MOD12: fans of 13 and 14 (`under_15`) may report, so the button stays for them; under 13 (`under_13`) cannot, and a guest has the public form. */
export function canReport(ageLock: 'none' | 'under_13' | 'under_15' | null | undefined): boolean {
  return ageLock !== 'under_13';
}

export type ReportTarget = ReportBody['target_type'];

export type ReportPhase = 'pick' | 'sending' | 'sent' | 'already' | 'paused' | 'error' | 'offline' | 'signedout';

export interface ReportState {
  phase: ReportPhase;
  reason: ReportReason | null;
  details: string;
  /** The words of a specific error (rate limit, too long ...); the board's generic line when null. */
  message: string | null;
}

export const INITIAL_REPORT: ReportState = { phase: 'pick', reason: null, details: '', message: null };

/** The 13 reasons in the order of plan 9.3 / board S20, with their words. */
export const REPORT_REASON_LIST: ReadonlyArray<{ code: ReportReason; text: string; hint?: string }> = REPORT_REASONS.map((code) => {
  const hint = REPORT_REASON_HINT[code];
  return hint ? { code, text: REPORT_REASON_TEXT[code], hint } : { code, text: REPORT_REASON_TEXT[code] };
});

const TARGET_TITLE: Record<ReportTarget, string> = {
  message: 'Report this message',
  post: 'Report this post',
  comment: 'Report this comment',
  member: 'Report this fan',
  space: 'Report this space',
};

export const SENT_TEXT = 'Thanks. A moderator will look at it. You will hear back if we act.';
export const NEVER_SEEN_TEXT = 'The fan you report never sees who reported.';
export const ALREADY_TEXT = 'You already reported this.';
export const PAUSED_TITLE = 'You can report again in 7 days.';
export const PAUSED_TEXT = 'Your last 10 reports did not break the rules, so reporting is paused for a week. If someone is in danger, use the public form.';
export const FAILED_TEXT = 'We could not send your report. Try again.';
export const OFFLINE_TEXT = 'You are offline. Your report was not sent. Try again when you are back.';
export const SIGNEDOUT_TITLE = 'Report content to us';
export const SIGNEDOUT_TEXT = 'No account needed. The link to this message is filled in for you.';

/** The title of the sheet: follows the target (state 7), the pause (5) and the signed-out door (8). */
export function reportSheetTitle(phase: ReportPhase, target: ReportTarget): string {
  if (phase === 'paused') return PAUSED_TITLE;
  if (phase === 'signedout') return SIGNEDOUT_TITLE;
  return TARGET_TITLE[target];
}

export const reasonText = (r: ReportReason | null): string | null => (r ? REPORT_REASON_TEXT[r] : null);

/** Send waits for a reason (callout c) and for a details line within 500. */
export function canSendReport(s: Pick<ReportState, 'phase' | 'reason' | 'details'>): boolean {
  return s.reason !== null && s.details.length <= DETAILS_MAX && (s.phase === 'pick' || s.phase === 'error' || s.phase === 'offline');
}

export function reportBody(target: ReportTarget, targetId: string, s: Pick<ReportState, 'reason' | 'details'>, space?: number): ReportBody | null {
  if (!s.reason) return null;
  const details = s.details.trim();
  return { target_type: target, target_id: targetId, reason: s.reason, ...(details ? { details } : {}), ...(space ? { space } : {}) };
}

const SPECIFIC = new Set(['rate_limited', 'cannot_report_self', 'not_found', 'too_long', 'reason_invalid', 'flag_off', 'not_live']);

/** What an answer of `fanApi.report` does to the sheet. */
export function reportOutcome(res: ApiResult<{ ok: true; report_id: number; hidden: boolean }>): { phase: ReportPhase; message: string | null; hidden: boolean } {
  if (res.ok) return { phase: 'sent', message: null, hidden: res.data.hidden === true };
  if (res.status === 0) return { phase: 'offline', message: OFFLINE_TEXT, hidden: false };
  const code: string = res.error.error;
  if (code === 'already_reported') return { phase: 'already', message: null, hidden: false };
  if (code === 'report_paused') return { phase: 'paused', message: null, hidden: false };
  if (code === 'unauthenticated' || code === 'unauthorized') return { phase: 'signedout', message: null, hidden: false };
  return { phase: 'error', message: SPECIFIC.has(code) ? errorText(res.error) : FAILED_TEXT, hidden: false };
}

/** The public form with the link of the item filled in (state 8). Only a path of this site is accepted. */
export function publicFormHref(shareUrl: string | null | undefined): string {
  const base = '/community/report';
  if (!shareUrl) return base;
  return `${base}?url=${encodeURIComponent(shareUrl)}`;
}
