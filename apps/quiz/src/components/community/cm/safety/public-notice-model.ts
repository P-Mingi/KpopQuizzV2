// S37 public notice form (DSA art. 16): the pure part. What the fan fills, what is checked on the page, the body of `fanApi.notice` and
// what each answer turns into. The server checks again (route `postNotice`); this file only keeps the fan from a wasted round trip.

import { ANIME_NAME, HUB_DOMAIN, KPOP_DOMAIN } from '@/lib/community/site-names';
import { errorText } from '@/lib/community/mod-errors';

import type { ApiResult } from '@/lib/community/mod-client';
import type { NoticeFormBody } from '@/lib/community/contract.types';
import type { ReportReason } from '@/lib/community/types';

export const EXPLANATION_MAX = 1000;
/** The route refuses an explanation under 10 characters. */
export const EXPLANATION_MIN = 10;

export type NoticeKind = 'rules' | 'illegal';

export const KIND_OPTIONS: ReadonlyArray<{ id: NoticeKind; title: string; sub: string }> = [
  { id: 'rules', title: 'It breaks the community rules', sub: 'R1 to R10, for example fan wars, private life or spam' },
  { id: 'illegal', title: 'It is illegal content', sub: 'For example copyright, threats or a child at risk' },
];

export const NOT_SURE = 'unsure';

/** The rule picker: the code and the words of the board (the longer rule titles are cut to what a picker can hold). */
export const RULE_OPTIONS: ReadonlyArray<{ code: string; text: string }> = [
  { code: 'R1', text: 'R1 Be kind' },
  { code: 'R2', text: 'R2 Talk about the work, not the private life' },
  { code: 'R3', text: 'R3 Nothing sasaeng' },
  { code: 'R4', text: 'R4 Nothing sexual about real people' },
  { code: 'R5', text: 'R5 No fan wars' },
  { code: 'R6', text: 'R6 Keep it here' },
  { code: 'R7', text: 'R7 Only share what is yours to share' },
  { code: 'R8', text: 'R8 Tag spoilers' },
  { code: 'R9', text: 'R9 No spam' },
  { code: 'R10', text: "R10 Respect the moderators' calls" },
  { code: NOT_SURE, text: 'I am not sure' },
];

export const LAW_OPTIONS: ReadonlyArray<{ code: string; text: string; reason: ReportReason }> = [
  { code: 'copyright', text: 'Copyright', reason: 'illegal' },
  { code: 'threat', text: 'Threat or violence', reason: 'illegal' },
  { code: 'minor', text: 'Sexual content involving a minor', reason: 'minor_risk' },
  { code: 'hate', text: 'Hate speech', reason: 'hate' },
  { code: 'privacy', text: 'Privacy or personal data', reason: 'illegal' },
  { code: 'other', text: 'Something else', reason: 'illegal' },
];

const RULE_REASON: Record<string, ReportReason> = {
  R1: 'insult', R2: 'private_life', R3: 'sasaeng', R4: 'sexual', R5: 'insult', R6: 'other', R7: 'lyrics', R8: 'spoiler', R9: 'spam', R10: 'other',
};

export interface NoticeDraft {
  url: string;
  kind: NoticeKind;
  rule: string;
  law: string;
  explanation: string;
  name: string;
  email: string;
  goodFaith: boolean;
  /** The honeypot `website`: a person never sees it, a bot fills it. */
  website: string;
}

export const emptyNotice = (url = ''): NoticeDraft => ({ url, kind: 'rules', rule: NOT_SURE, law: 'copyright', explanation: '', name: '', email: '', goodFaith: false, website: '' });

/** A link to a page of kpopquiz.org, OtakuQuiz (bunnyverse.org/anime) or bunnyverse.org. */
const escRe = (d: string): string => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const ALLOWED_LINK = new RegExp(`^https?:\\/\\/(www\\.)?(${escRe(KPOP_DOMAIN)}|${escRe(HUB_DOMAIN)})([/?#]|$)`, 'i');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LINK_EMPTY = 'Paste the link to the content.';
export const LINK_BAD = `This link is not on ${KPOP_DOMAIN}, ${ANIME_NAME} or ${HUB_DOMAIN}.`;
export const EXPLANATION_EMPTY = 'Tell us what is wrong in a few words.';
export const GOOD_FAITH_EMPTY = 'Tick this box to send the notice.';
export const EMAIL_BAD = 'Check the email address.';
export const RATE_LIMITED = 'Too many notices from this connection. Try again later.';
export const RATE_LIMITED_SUB = 'What you typed stays in the form. Send waits until the limit resets.';

export interface NoticeErrors { url?: string; explanation?: string; goodFaith?: string; email?: string }

export function validateNotice(d: NoticeDraft): NoticeErrors {
  const e: NoticeErrors = {};
  const u = d.url.trim();
  if (!u) e.url = LINK_EMPTY;
  else if (!ALLOWED_LINK.test(u)) e.url = LINK_BAD;
  if (d.explanation.trim().length < EXPLANATION_MIN) e.explanation = EXPLANATION_EMPTY;
  if (!d.goodFaith) e.goodFaith = GOOD_FAITH_EMPTY;
  if (d.email.trim() && !EMAIL.test(d.email.trim())) e.email = EMAIL_BAD;
  return e;
}

export const errorCount = (e: NoticeErrors): number => Object.keys(e).length;

/** "Check the 3 fields marked below." */
export const errorSummary = (n: number): string => (n === 1 ? 'Check the field marked below.' : `Check the ${n} fields marked below.`);

export function explanationLabel(kind: NoticeKind): string {
  return kind === 'illegal' ? 'Why it is illegal (required)' : 'Why it breaks the rules or the law';
}

/** The reason of the report row, from the path the notifier took. */
export function reasonOf(d: Pick<NoticeDraft, 'kind' | 'rule' | 'law'>): ReportReason {
  if (d.kind === 'illegal') return LAW_OPTIONS.find((l) => l.code === d.law)?.reason ?? 'illegal';
  return RULE_REASON[d.rule] ?? 'other';
}

/** The explanation the staff read: the rule or the law the notifier named, then their words. */
export function explanationOf(d: Pick<NoticeDraft, 'kind' | 'rule' | 'law' | 'explanation'>): string {
  const text = d.explanation.trim().slice(0, EXPLANATION_MAX);
  if (d.kind === 'illegal') {
    const law = LAW_OPTIONS.find((l) => l.code === d.law)?.text ?? 'Something else';
    return `Law or right: ${law}. ${text}`;
  }
  return d.rule !== NOT_SURE && RULE_REASON[d.rule] ? `Rule ${d.rule}. ${text}` : text;
}

export function noticeBody(d: NoticeDraft): NoticeFormBody {
  const name = d.name.trim();
  const email = d.email.trim();
  return {
    url: d.url.trim(),
    reason: reasonOf(d),
    explanation: explanationOf(d),
    ...(name ? { name } : {}),
    ...(email ? { email } : {}),
    good_faith: true,
    website: d.website,
  };
}

export type NoticeResult = { kind: 'sent'; reference: string | null } | { kind: 'rate_limited' } | { kind: 'error'; message: string };

export function noticeResult(res: ApiResult<{ ok: true }>): NoticeResult {
  if (res.ok) {
    const ref = (res.data as { reference?: unknown } | null)?.reference;
    return { kind: 'sent', reference: typeof ref === 'string' && ref ? ref : null };
  }
  if (res.status === 0) return { kind: 'error', message: 'You are offline. What you typed stays in the form. Try again when you are back.' };
  if (res.error.error === 'rate_limited') return { kind: 'rate_limited' };
  return { kind: 'error', message: errorText(res.error) };
}

/** Only a link of the three sites is taken from `?url=` (the Report button of the app fills it). */
export function prefillUrl(raw: string | string[] | undefined): string {
  const v = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  return v && v.length <= 500 && ALLOWED_LINK.test(v) ? v : '';
}
