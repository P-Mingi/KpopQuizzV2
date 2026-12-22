// S21: the view model of a notice and of the appeal text. Pure. The six parts come from `buildStatement` (lib/community/server/notices.ts,
// never re-written here); this file only decides which of the board's eight states it is, where the links go and what the labels say.

import { labelOfSpace } from '@/lib/community/space-name';
import { ruleAnchor } from '@/lib/community/rules-text';
import { RETENTION_LINE } from '@/lib/community/server/notices';

import { formatDayMonth } from './time';

import type { CmNotice } from '@/lib/community/contract.types';
import type { Statement } from '@/lib/community/server/notices';
import type { RuleCode } from '@/lib/community/types';

export const APPEAL_MAX = 1000;
export const NOTICE_EYEBROW = 'Moderation notice';
export const ONLY_YOU_TEXT = 'only you can see this page';
export const APPEAL_HEADING = 'Appeal this decision';
export const APPEAL_SUB = 'Another moderator reviews it within 7 days. One appeal per notice.';
export const APPEAL_SUB_SHEET = 'Another moderator reviews it within 7 days.';
export const APPEAL_LABEL = 'Why should we look again?';
export const APPEAL_SENT_TITLE = 'Appeal sent';
export const APPEAL_SENT_TEXT = 'Another moderator will review it within 7 days. You will get a notification: "Your appeal was decided."';
/** CM-1b MOD3: the same three lines when the site owner took the decision under appeal. */
export const OWNER_APPEAL_SUB = 'The site owner took this decision. The owner reviews your appeal again, within 7 days. One appeal per notice.';
export const OWNER_APPEAL_SUB_SHEET = 'The site owner took this decision. The owner reviews your appeal again, within 7 days.';
export const OWNER_APPEAL_SENT_TEXT = 'The owner will review it again within 7 days. You will get a notification: "Your appeal was decided."';

export type NoticeState = CmNotice['appeal']['state'];

export interface NoticePartView {
  key: Statement['parts'][number]['key'];
  label: string;
  lines: string[];
  /** The "Why" part links the rule to /community/rules#r2. */
  ruleHref: string | null;
  /** "Visible only to you. Kept 6 months for your appeal, then wiped. While an appeal is open, the text stays until it is decided." */
  retention: string | null;
}

export interface NoticeView {
  state: NoticeState;
  /** One of the three "How we decided" variants (state 8). */
  how: CmNotice['how'];
  eyebrow: string;
  title: string;
  atIso: string;
  parts: NoticePartView[];
  canAppeal: boolean;
  /** "Questions? Read the rules or contact us." under an open appeal. */
  questions: boolean;
  /** "Decided 25 Nov" under an upheld or reversed appeal. */
  decided: { iso: string; label: string } | null;
  /** Reversed: where the fan finds the restored content. */
  restore: { href: string; label: string } | null;
  /** The site owner took the decision: the owner reviews the appeal again. */
  ownerDecision: boolean;
}

/** `/community/rules#r2` for R1 to R10, the space rules block for S1 to S3, nothing for the law. */
export function ruleHref(rule: RuleCode | null): string | null {
  if (!rule || rule === 'LAW') return null;
  if (rule === 'S1' || rule === 'S2' || rule === 'S3') return '/community/rules#space-rules';
  return `/community/rules${ruleAnchor(rule)}`;
}

function restoreOf(n: CmNotice, chatOn: boolean): NoticeView['restore'] {
  if (n.appeal.state !== 'reversed' || !n.space) return null;
  // CM-1b CMB10: with the chat off the room does not exist for the fan (its route answers 404): the link goes to the space, never to "your message in #room".
  if (chatOn && n.channel && n.content?.kind === 'message') return { href: `/community/${n.space.slug}/chat/${n.channel.slug}`, label: `See your message in #${n.channel.slug}` };
  return { href: `/community/${n.space.slug}`, label: `Go to ${labelOfSpace({ name: n.space.name })}` };
}

/** The page of a notice. `tz` only decides the day written under "Decided" (UTC on the server; `LocalTime` re-draws it in the browser). */
/** `chatOn` is false unless the server said the chat is on (fail closed: no link to a room that may not exist). */
export function noticeView(notice: CmNotice, statement: Statement, tz: string | undefined = 'UTC', chatOn = false): NoticeView {
  const a = notice.appeal;
  const decidedIso = (a.state === 'upheld' || a.state === 'reversed') && a.decided_at ? a.decided_at : null;
  const parts = statement.parts.map((p): NoticePartView => {
    const lines = [...p.lines];
    let retention: string | null = null;
    if (p.key === 'content' && lines[lines.length - 1] === RETENTION_LINE) retention = lines.pop() ?? null;
    return {
      key: p.key,
      label: p.key === 'options' && (a.state === 'upheld' || a.state === 'reversed') ? 'Your appeal' : p.label,
      lines,
      ruleHref: p.key === 'why' ? ruleHref(notice.rule) : null,
      retention,
    };
  });
  return {
    state: a.state,
    how: notice.how,
    eyebrow: NOTICE_EYEBROW,
    title: statement.title,
    atIso: notice.at,
    parts,
    canAppeal: a.state === 'open' && a.can_appeal,
    questions: a.state === 'open',
    decided: decidedIso ? { iso: decidedIso, label: `Decided ${formatDayMonth(decidedIso, tz)}` } : null,
    restore: restoreOf(notice, chatOn),
    ownerDecision: a.owner_decision === true,
  };
}

// ---------------------------------------------------------------------------------------------
// The appeal text

export interface AppealTextView { count: number; countLabel: string; tooLong: boolean; canSend: boolean }

const THOUSANDS = (n: number): string => (n >= 1000 ? `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}` : String(n));

export function appealTextView(text: string): AppealTextView {
  const count = text.length;
  const tooLong = count > APPEAL_MAX;
  return { count, countLabel: `${THOUSANDS(count)} / ${THOUSANDS(APPEAL_MAX)}`, tooLong, canSend: text.trim().length > 0 && !tooLong };
}
