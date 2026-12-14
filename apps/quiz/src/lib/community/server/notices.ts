// The statement of reasons (DSA art. 17(3), plan 9.5, board S21): the six parts every restriction carries, written from the
// structured `CmNotice` the RPC returns (the RPC never returns prose). Pure; the notice page, the email and the action sheet's
// preview all use it, so what a moderator previews is what the fan reads. Times are UTC here (correction 10: the page adds
// the reader's local time next to the UTC line; the email and this text carry UTC).
// Lane D (CMD).

import { ruleLine } from '../rules-text';
import { labelOfSpace } from '../space-name';

import type { CmNotice } from '../contract.types';
import type { ModAction } from '../types';

export const COURT_LINE = 'You can also go to court in your country.';
export const APPEAL_WINDOW_LINE = 'Appeal within 6 months';
/** CM-1b MOD3: the decision was the site owner's, so nobody outranks the owner and the owner reviews it again. */
export const OWNER_DECISION_LINE = 'The site owner took this decision. The owner reviews your appeal again, within 7 days.';
export const RETENTION_LINE = 'Visible only to you. Kept 6 months for your appeal, then wiped. While an appeal is open, the text stays until it is decided.';

export type PartKey = 'what' | 'why' | 'facts' | 'how' | 'content' | 'options';

export interface StatementPart {
  key: PartKey;
  /** The label of the board ("What we did", "Why", "The facts", "How we decided", "Your message", "Your options"). */
  label: string;
  /** One or more plain sentences. */
  lines: string[];
}

export interface Statement {
  /** "We removed your message in #general of STAY space." */
  title: string;
  /** Always six parts, in this order. */
  parts: [StatementPart, StatementPart, StatementPart, StatementPart, StatementPart, StatementPart];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "24 Nov 2026, 18:40 UTC" */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

/** "24 Nov 2026" */
export function formatDayUtc(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** 3600 -> "1 hour", 86400 -> "24 hours", 604800 -> "7 days". */
export function durationWords(s: number | null): string {
  if (s === null) return 'permanently';
  if (s % 86400 === 0) {
    const d = s / 86400;
    return d === 1 ? '24 hours' : `${d} days`;
  }
  const h = Math.round(s / 3600);
  return h === 1 ? '1 hour' : `${h} hours`;
}

const SPACE_WORD = (n: CmNotice): string => (n.space ? labelOfSpace({ name: n.space.name, fandom_name: (n.space as { fandom_name?: string | null }).fandom_name ?? null }) : 'the community');

/** One sentence per action of the bundle ("What we did"). Actions with no notice (restore, lock, pin ...) return null. */
export function whatLine(a: CmNotice['what'][number], n: CmNotice): string | null {
  const until = a.ends_at ? `, until ${formatUtc(a.ends_at)}` : '';
  const where = SPACE_WORD(n);
  switch (a.action as ModAction) {
    case 'hide':
      return 'Removed.';
    case 'delete':
      return 'Removed. The text will be deleted after the 6 months of the appeal window, or once an open appeal is decided.';
    case 'warn':
      return 'This is a warning. Nothing else changes.';
    case 'mute':
      return `You are muted in ${where} for ${durationWords(a.duration_s)}${until}.`;
    case 'ban':
      return a.duration_s === null
        ? `You cannot take part in ${where} any more. This ban has no end date.`
        : `You cannot take part in ${where} for ${durationWords(a.duration_s)}${until}.`;
    case 'community_mute':
      return `You are muted in every space of the community for ${durationWords(a.duration_s)}${until}.`;
    case 'community_ban':
      return a.duration_s === null
        ? 'You cannot take part in the community any more. This ban has no end date.'
        : `You cannot take part in the community for ${durationWords(a.duration_s)}${until}.`;
    case 'age_hold':
      return 'We paused your access to the community while we check your age.';
    case 'gif_block':
      return 'The GIF was removed.';
    default:
      return null;
  }
}

function contentNoun(n: CmNotice): string {
  const k = n.content?.kind;
  if (k === 'post') return 'post';
  if (k === 'comment') return 'comment';
  if (k === 'gif') return 'GIF';
  return 'message';
}

function placeOf(n: CmNotice): string {
  const k = n.content?.kind;
  if (k === 'message' && n.channel && n.space) return ` in #${n.channel.slug} of ${SPACE_WORD(n)}`;
  if (k === 'comment' && n.space) return ` on a post in ${SPACE_WORD(n)}`;
  if (n.space) return ` in ${SPACE_WORD(n)}`;
  return '';
}

/** The headline: what happened, in one sentence. */
export function titleOf(n: CmNotice, many = 1): string {
  const acts = n.what.map((w) => w.action as ModAction);
  const removed = acts.includes('hide') || acts.includes('delete');
  if (acts.includes('gif_block')) {
    return many > 1 ? `We removed a GIF from ${many} of your messages and comments.` : `We removed a GIF from your ${contentNoun(n) === 'GIF' ? 'message' : contentNoun(n)}${placeOf(n)}.`;
  }
  if (removed) return `We removed your ${contentNoun(n)}${placeOf(n)}.`;
  if (acts.includes('community_ban')) return 'Your community access is suspended.';
  if (acts.includes('ban')) return `You cannot take part in ${SPACE_WORD(n)}.`;
  if (acts.includes('community_mute')) return 'You are muted in the community.';
  if (acts.includes('mute')) return `You are muted in ${SPACE_WORD(n)}.`;
  if (acts.includes('age_hold')) return 'Your access is paused.';
  if (acts.includes('warn')) return `You received a warning${n.space ? ` in ${SPACE_WORD(n)}` : ''}.`;
  return 'A moderator took action.';
}

export const HOW_TEXT: Record<CmNotice['how'], string> = {
  moderator: 'A moderator decided.',
  filter_then_moderator: 'Our filter held it, then a moderator decided.',
  auto_reports: 'Hidden automatically after 3 reports, waiting for a moderator.',
};

/** DSA art. 17(3)(c), AUTOMOD-1: a decision that was taken, or started, by automated means says so, in the "How we decided" part next to the reason. */
export const AUTOMATED_LINE = 'This decision was taken by automated means.';
export const FILTER_STEP_LINE = 'Holding it was decided by automated means. A moderator made the final decision.';
/** An appeal against an automated decision is read by a person. */
export const APPEAL_BY_PERSON_LINE = 'A person reads every appeal. It is never decided by a machine.';

/** True when a machine took the decision (an auto-hide, a filter hide) or took the first step (a filter hold a moderator then decided). */
export const isAutomated = (n: CmNotice): boolean => n.automated || n.how === 'auto_reports' || n.how === 'filter_then_moderator';

function howLines(n: CmNotice): string[] {
  if (n.how === 'filter_then_moderator' && !n.automated) return [HOW_TEXT[n.how], FILTER_STEP_LINE];
  return isAutomated(n) ? [HOW_TEXT[n.how], AUTOMATED_LINE] : [HOW_TEXT[n.how]];
}

function optionsLines(n: CmNotice): string[] {
  const a = n.appeal;
  const out: string[] = [];
  switch (a.state) {
    case 'open':
      out.push(`${APPEAL_WINDOW_LINE}, until ${formatDayUtc(a.until)}.`, a.owner_decision ? `${OWNER_DECISION_LINE} One appeal per notice.` : 'Another moderator reviews it within 7 days. One appeal per notice.');
      if (isAutomated(n)) out.push(APPEAL_BY_PERSON_LINE);
      break;
    case 'sent':
      out.push(`Appeal sent${a.sent_at ? ` on ${formatDayUtc(a.sent_at)}` : ''}.`, a.owner_decision ? 'The site owner took this decision. The owner will review it again within 7 days.' : 'Another moderator will review it within 7 days.');
      break;
    case 'upheld':
      out.push('We kept the decision.', a.owner_decision ? 'The site owner reviewed your appeal again.' : 'Your appeal was reviewed by another moderator.');
      if (a.note) out.push(a.note);
      if (n.active_until) out.push(`Your restriction ends on ${formatUtc(n.active_until)}.`);
      break;
    case 'reversed':
      out.push(a.owner_decision ? 'The site owner reviewed your appeal again. We reversed the decision.' : 'Your appeal was reviewed by another moderator. We reversed the decision.');
      if (n.content) out.push(`Your ${n.content.kind === 'gif' ? 'GIF' : n.content.kind} is back.`);
      if (n.what.some((w) => w.ends_at !== null || w.action === 'mute' || w.action === 'ban')) out.push('Your restriction was lifted. Sorry for the trouble.');
      else out.push('Sorry for the trouble.');
      break;
    case 'expired':
      out.push(`The appeal window closed on ${formatDayUtc(a.until)}.`, 'You can still read this notice. The message text was wiped.');
      break;
  }
  out.push(COURT_LINE);
  return out;
}

/** Nothing to show: a warning (or a notice with no text) has no content, only a notice whose appeal window really closed had its text wiped (fidelity review 25). */
const noContentLine = (n: CmNotice): string => (n.appeal.state === 'expired' ? 'The content was wiped after the appeal window.' : 'There is no content attached to this notice.');

function contentLines(n: CmNotice): string[] {
  const c = n.content;
  if (!c) return [noContentLine(n)];
  const lines: string[] = [];
  if (c.title) lines.push(c.title);
  if (c.gif) lines.push(`GIF removed${'alt' in c.gif && c.gif.alt ? `: ${c.gif.alt}` : ''}`);
  if (c.text) lines.push(c.text);
  if (!lines.length) lines.push(noContentLine(n));
  lines.push(RETENTION_LINE);
  return lines;
}

/** The six parts, in the order of the board. `many` is the number of items for a GIF block that touched several. */
export function buildStatement(n: CmNotice, many = 1): Statement {
  const what = n.what.map((w) => whatLine(w, n)).filter((s): s is string => s !== null);
  const rule = ruleLine(n.rule);
  const why: string[] = rule ? [rule] : ['No rule is attached to this decision.'];
  return {
    title: titleOf(n, many),
    parts: [
      { key: 'what', label: 'What we did', lines: what.length ? what : ['A moderator took action.'] },
      { key: 'why', label: 'Why', lines: why },
      { key: 'facts', label: 'The facts', lines: [n.reason] },
      { key: 'how', label: 'How we decided', lines: howLines(n) },
      { key: 'content', label: 'Your message (visible only to you)', lines: contentLines(n) },
      { key: 'options', label: 'Your options', lines: optionsLines(n) },
    ],
  };
}

/** Plain text of a statement (the email and the bell preview share it). */
export function statementText(s: Statement): string {
  return [s.title, '', ...s.parts.flatMap((p) => [p.label, ...p.lines, ''])].join('\n').trim();
}

/** The one-line text of the bell row ("A moderator removed your message. See why."). */
export function bellLine(n: CmNotice): string {
  const acts = n.what.map((w) => w.action as ModAction);
  if (acts.includes('gif_block')) return 'A moderator removed a GIF of yours. See why.';
  // Said plainly when a machine did it (DSA art. 17): "automatically", never "a moderator".
  if ((acts.includes('hide') || acts.includes('delete')) && n.automated) return `We removed your ${contentNoun(n)} automatically. See why.`;
  if (acts.includes('hide') || acts.includes('delete')) return `A moderator removed your ${contentNoun(n)}. See why.`;
  if (acts.includes('warn')) return 'You received a warning. See why.';
  return 'A moderator took action on your account. See why.';
}
