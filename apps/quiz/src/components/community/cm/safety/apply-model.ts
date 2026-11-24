// S24 moderator application: validation, the body sent to `fanApi.apply` and the words of every eligibility state. Pure.
// The age band is never named: the form says only what the fan can fix. A date or a count the API does not give yet (it answers the bare
// error code today, see docs/o1/requests/CMD-ui.md U1) is written only when the page has it; without it the sentence has no date.

import { errorText } from '@/lib/community/mod-errors';

import { APPLY_SITUATIONS, HANDBOOK_SITUATIONS } from './moderator-code';
import { formatDay, formatDayMonth } from './time';

import type { ApiResult } from '@/lib/community/mod-client';
import type { ApplyBody } from '@/lib/community/contract.types';
import type { HandbookSituation } from './moderator-code';

import type { CmApplyStatus } from '@/lib/community/contract.types';

export const HOURS_MIN = 2;
export const HOURS_MAX = 80;
export const WHY_MAX = 300;
/** The answer is stored as `[id] text` in 500 characters. */
export const ANSWER_MAX = 450;
export const ANSWER_MIN = 10;
export const LANGUAGES = ['English', 'French', 'Spanish', 'Indonesian', 'Portuguese', 'Korean'] as const;

export const CRITERIA: readonly string[] = [
  '18 or older (you confirm it below)',
  'Account 30 days or more',
  '20+ quiz plays or 1 published quiz',
  'No sanction in the last 90 days',
  'At most 2 spaces',
];

export const NEXT_STEPS: readonly string[] = [
  'Mingi reads it within 7 days.',
  'A 20-minute chat on Discord, text or voice.',
  'The handbook, then two-step sign-in.',
  '30 days of probation with lighter tools.',
];

export interface ApplySpaceOption { target: string; label: string }

export interface ApplyDraft {
  target: string;
  timezone: string;
  hours: string;
  languages: string[];
  why: string;
  /** Ids of the three situations shown, in order. */
  situations: string[];
  answers: string[];
  adult: boolean;
  code: boolean;
}

export const emptyDraft = (target = '', timezone = ''): ApplyDraft => ({
  target,
  timezone,
  hours: '2',
  languages: ['English'],
  why: '',
  situations: HANDBOOK_SITUATIONS.slice(0, APPLY_SITUATIONS).map((s) => s.id),
  answers: Array.from({ length: APPLY_SITUATIONS }, () => ''),
  adult: false,
  code: false,
});

export const situationOf = (id: string): HandbookSituation => HANDBOOK_SITUATIONS.find((s) => s.id === id) ?? HANDBOOK_SITUATIONS[0]!;

/** The next situation of the five that is not shown yet (the "Another situation" button). */
export function nextSituation(shown: readonly string[], index: number): string {
  const all: string[] = HANDBOOK_SITUATIONS.map((s) => s.id);
  const free = all.filter((id) => !shown.includes(id) || id === shown[index]);
  const at = free.indexOf(shown[index] ?? '');
  return free[(at + 1) % free.length] ?? all[0]!;
}

export interface ApplyErrors { target?: string; timezone?: string; hours?: string; languages?: string; why?: string; answers: Array<string | undefined> }

export function validateDraft(d: ApplyDraft, validTargets: readonly string[]): ApplyErrors {
  const e: ApplyErrors = { answers: d.answers.map((a) => (a.trim().length < ANSWER_MIN ? 'Answer this situation in a few words.' : undefined)) };
  if (!d.target || !validTargets.includes(d.target)) e.target = 'Pick a space.';
  if (!d.timezone.trim()) e.timezone = 'Write your time zone, for example Europe/Paris.';
  const h = Number(d.hours);
  if (!Number.isInteger(h) || h < HOURS_MIN || h > HOURS_MAX) e.hours = `Write ${HOURS_MIN} or more hours a week.`;
  if (d.languages.length === 0) e.languages = 'Pick at least one language.';
  if (!d.why.trim()) e.why = 'Tell us why in a few words.';
  return e;
}

export const hasErrors = (e: ApplyErrors): boolean => Boolean(e.target || e.timezone || e.hours || e.languages || e.why || e.answers.some(Boolean));

/** Submit waits for both boxes (callout b). */
export const canSubmit = (d: ApplyDraft): boolean => d.adult && d.code;

export function applyBodyOf(d: ApplyDraft): ApplyBody {
  return {
    target: d.target,
    timezone: d.timezone.trim(),
    hours: Number(d.hours),
    languages: d.languages,
    why: d.why.trim().slice(0, WHY_MAX),
    answers: d.answers.map((a, i) => `[${d.situations[i]}] ${a.trim().slice(0, ANSWER_MAX)}`),
    adult: true,
    code_accepted: true,
  };
}

/** "Europe/Paris (CET)" */
export function timeZoneLabel(tz: string): string {
  if (!tz) return '';
  try {
    const name = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value;
    return name ? `${tz} (${name})` : tz;
  } catch {
    return tz;
  }
}

// ---------------------------------------------------------------------------------------------
// States other than the form

export interface ApplyFacts {
  /** Label of the space, "STAY space". */
  spaceLabel?: string | undefined;
  /** ISO instant the fan applied. */
  appliedAt?: string | undefined;
  /** ISO instant the answer is due. */
  answerBy?: string | undefined;
  /** ISO instant the fan may apply (account age, sanction, declined). */
  from?: string | undefined;
  played?: number | undefined;
  applicationId?: number | undefined;
  noticeId?: number | undefined;
  tz?: string | undefined;
}

export interface ApplyNoticeAction { label: string; href?: string; withdraw?: true }
export interface ApplyNoticeView {
  id: 'submitted' | 'age' | 'account_age' | 'sanction' | 'plays' | 'already' | 'declined' | 'max_spaces' | 'not_onboarded' | 'other' | 'signed_out' | 'withdrawn';
  title: string;
  body: string | null;
  action: ApplyNoticeAction | null;
}

const WITHDRAW: ApplyNoticeAction = { label: 'Withdraw', withdraw: true };
const day = (iso: string | undefined, tz?: string): string | null => (iso ? formatDay(iso, tz) : null);

export function submittedView(f: ApplyFacts): ApplyNoticeView {
  const d = day(f.appliedAt, f.tz);
  return {
    id: 'submitted',
    title: 'Thanks. Mingi reads every application. You will hear back within 7 days.',
    body: f.spaceLabel && d ? `You applied for ${f.spaceLabel} on ${d}.` : f.spaceLabel ? `You applied for ${f.spaceLabel}.` : null,
    action: f.applicationId ? WITHDRAW : null,
  };
}

export const withdrawnView = (): ApplyNoticeView => ({ id: 'withdrawn', title: 'Your application was withdrawn.', body: 'You can apply again when you are ready.', action: null });

export function ineligibleView(reason: string | undefined, f: ApplyFacts = {}): ApplyNoticeView {
  const from = day(f.from, f.tz);
  switch (reason) {
    case 'age':
      return { id: 'age', title: 'You need to be 18 or older to moderate.', body: 'You can still help: report what breaks the rules, and welcome new fans in #general.', action: null };
    case 'account_age':
      return { id: 'account_age', title: 'Your account needs to be 30 days old.', body: from ? `You can apply from ${from}.` : 'You can apply once your account is 30 days old.', action: null };
    case 'sanction':
      return {
        id: 'sanction',
        title: 'You had a sanction in the last 90 days.',
        body: from ? `You can apply from ${from}.` : 'You can apply 90 days after the sanction.',
        action: f.noticeId ? { label: 'See the notice', href: `/community/notices/${f.noticeId}` } : null,
      };
    case 'plays':
      return { id: 'plays', title: 'Play 20 quizzes or publish one quiz first.', body: f.played !== undefined ? `You have played ${f.played} so far.` : null, action: { label: 'Play a quiz', href: '/quizzes' } };
    case 'max_spaces':
      return { id: 'max_spaces', title: 'You can moderate at most 2 spaces.', body: null, action: null };
    case 'not_onboarded':
      return { id: 'not_onboarded', title: 'Finish the community welcome first.', body: 'Then come back to apply.', action: { label: 'Open the welcome', href: '/community/welcome' } };
    default:
      return { id: 'other', title: 'You cannot apply yet.', body: null, action: null };
  }
}

export function alreadyAppliedView(f: ApplyFacts = {}): ApplyNoticeView {
  const d = day(f.appliedAt, f.tz);
  return {
    id: 'already',
    title: f.spaceLabel && d ? `You applied for ${f.spaceLabel} on ${d}.` : 'You already have an application open.',
    body: f.answerBy ? `We answer by ${formatDayMonth(f.answerBy, f.tz)}.` : 'We answer within 7 days.',
    action: f.applicationId ? WITHDRAW : null,
  };
}

export function declinedView(f: ApplyFacts = {}): ApplyNoticeView {
  const from = day(f.from, f.tz);
  return {
    id: 'declined',
    title: 'Thanks for applying. This time the answer is no.',
    body: `${from ? `You can apply again from ${from}.` : 'You can apply again 90 days after the answer.'} Mingi's note came by notification.`,
    action: null,
  };
}

/** What an answer of `fanApi.apply` turns into: the thanks, a state with one plain reason, or an error line the form keeps under the button. */
export type ApplyResult =
  | { kind: 'submitted'; applicationId: number }
  | { kind: 'notice'; view: ApplyNoticeView }
  | { kind: 'error'; message: string };

export function applyResult(res: ApiResult<{ ok: true; application_id: number }>, f: ApplyFacts = {}): ApplyResult {
  if (res.ok) return { kind: 'submitted', applicationId: res.data.application_id };
  if (res.status === 0) return { kind: 'error', message: 'You are offline. Your answers are kept. Try again when you are back.' };
  const code: string = res.error.error;
  const facts: ApplyFacts = { ...f, from: f.from ?? res.error.until, noticeId: f.noticeId ?? res.error.notice };
  if (code === 'application_open') return { kind: 'notice', view: alreadyAppliedView(facts) };
  if (code === 'not_eligible') return { kind: 'notice', view: ineligibleView(res.error.reason, facts) };
  if (code === 'unauthenticated' || code === 'unauthorized') return { kind: 'notice', view: { id: 'signed_out', title: 'Sign in to apply.', body: 'Moderators are fans with an account.', action: { label: 'Sign in', href: '/login?next=%2Fcommunity%2Fapply' } } };
  return { kind: 'error', message: errorText(res.error) };
}

/** The status page of S24 (`GET /api/community/apply`, `cm_apply_status`): an open application, a declined one with the date to reapply,
 *  or a reason the fan cannot apply. Null when the fan may simply fill the form. */
export function statusView(st: CmApplyStatus | null | undefined, tz?: string): { view: ApplyNoticeView; applicationId: number | null } | null {
  if (!st) return null;
  const a = st.application;
  if (a && (a.status === 'submitted' || a.status === 'interview')) {
    const f: ApplyFacts = { spaceLabel: a.space_label, appliedAt: a.created_at, applicationId: a.id, tz, ...(a.answer_by ? { answerBy: a.answer_by } : {}) };
    return { view: alreadyAppliedView(f), applicationId: a.id };
  }
  if (a && a.status === 'declined') return { view: declinedView({ ...(a.reapply_from ? { from: a.reapply_from } : {}), tz }), applicationId: null };
  if (!st.eligibility.ok) {
    const e = st.eligibility;
    return { view: ineligibleView(e.reason, { ...(e.from ? { from: e.from } : {}), ...(e.played !== undefined ? { played: e.played } : {}), ...(e.notice !== undefined ? { noticeId: e.notice } : {}), tz }), applicationId: null };
  }
  return null;
}
