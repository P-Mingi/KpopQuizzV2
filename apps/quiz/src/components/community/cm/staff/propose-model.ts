// "Propose a term or link" (plan 6.2: space admins and moderators propose filter terms and the link allowlist, global staff decide). Pure: the draft,
// its checks, the body of the route and the four states the form shows. Lane D (CMD).

import { CATEGORIES, LANGS } from '@/lib/community/console-view';

import type { ApiResult } from '@/lib/community/mod-client';
import type { CmFilterTermRow } from '@/lib/community/contract.types';
import type { FilterAction, FilterCategory, SiteId } from '@/lib/community/types';

export type ProposalKind = 'term' | 'link';

export interface ProposalDraft {
  kind: ProposalKind;
  term: string;
  lang: CmFilterTermRow['lang'];
  category: FilterCategory;
  action: FilterAction;
  nearName: boolean;
  domain: string;
  /** null = every site. */
  site: SiteId | null;
  note: string;
}

export const TERM_MAX = 100;
export const NOTE_MAX = 200;
export const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
/** Abuse and self-harm terms are kept by the owner: staff propose the other categories. */
export const PROPOSABLE: readonly FilterCategory[] = CATEGORIES.filter((c) => c.id !== 'lyrics').map((c) => c.id);

export const emptyProposal = (kind: ProposalKind = 'term'): ProposalDraft => ({ kind, term: '', lang: LANGS[0]!, category: 'private_life', action: 'hold', nearName: true, domain: '', site: null, note: '' });

export interface ProposalErrors { term?: string; domain?: string; note?: string }

export function validateProposal(d: ProposalDraft): ProposalErrors {
  const e: ProposalErrors = {};
  if (d.kind === 'term') {
    const t = d.term.trim();
    if (!t) e.term = 'Type the term.';
    else if (t.length > TERM_MAX) e.term = `At most ${TERM_MAX} characters.`;
  } else {
    const dom = normaliseDomain(d.domain);
    if (!dom) e.domain = 'Type a domain such as namu.wiki.';
    else if (!DOMAIN.test(dom)) e.domain = 'That is not a domain. Leave out https:// and the path.';
  }
  if (d.note.length > NOTE_MAX) e.note = `At most ${NOTE_MAX} characters.`;
  return e;
}

export const hasProposalErrors = (e: ProposalErrors): boolean => Boolean(e.term || e.domain || e.note);

/** "https://www.Namu.wiki/w/x" -> "namu.wiki". */
export function normaliseDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
}

/** What the draft is, as one key: the same proposal sent twice in a session is "already proposed". */
export const proposalKey = (d: ProposalDraft): string => (d.kind === 'term' ? `t:${d.category}:${d.term.trim().toLowerCase()}` : `l:${d.site ?? 'all'}:${normaliseDomain(d.domain)}`);

export function proposalBody(d: ProposalDraft): { kind: 'term'; term: string; lang: ProposalDraft['lang']; category: FilterCategory; action: FilterAction; near_name: boolean; note?: string } | { kind: 'link'; domain: string; site: SiteId | null; note?: string } {
  const note = d.note.trim();
  return d.kind === 'term'
    ? { kind: 'term', term: d.term.trim(), lang: d.lang, category: d.category, action: d.action, near_name: d.nearName, ...(note ? { note } : {}) }
    : { kind: 'link', domain: normaliseDomain(d.domain), site: d.site, ...(note ? { note } : {}) };
}

export type ProposalState =
  | { kind: 'sent'; text: string }
  | { kind: 'already'; text: string }
  | { kind: 'refused'; text: string }
  | { kind: 'rate_limited'; text: string }
  | { kind: 'error'; text: string };

export const PROPOSAL_TEXT = {
  sent: 'Sent. A global admin will look at it. You will see it in the log when it is decided.',
  already: 'You already proposed this. A global admin has not decided yet.',
  refused: 'You cannot propose this. Ask a space admin, or check the form.',
  rate_limited: 'Too many proposals for now. Try again later.',
  error: 'Something went wrong. Try again in a moment.',
} as const;

/** The state after a send. `seen` holds the keys already sent in this session; the server answering `duplicate` reads the same way. */
export function proposalResult(res: ApiResult<unknown>, key: string, seen: ReadonlySet<string>): ProposalState {
  if (seen.has(key)) return { kind: 'already', text: PROPOSAL_TEXT.already };
  if (res.ok) return { kind: 'sent', text: PROPOSAL_TEXT.sent };
  const c = res.error.error as string;
  if (c === 'duplicate' || c === 'already_exists') return { kind: 'already', text: PROPOSAL_TEXT.already };
  if (c === 'rate_limited') return { kind: 'rate_limited', text: PROPOSAL_TEXT.rate_limited };
  if (res.status === 403 || res.status === 404 || c === 'forbidden' || c === 'body_invalid' || c === 'bad_shape') return { kind: 'refused', text: PROPOSAL_TEXT.refused };
  return { kind: 'error', text: PROPOSAL_TEXT.error };
}
