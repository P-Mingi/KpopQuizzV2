// Fixtures of the safety tests (not a test file). Invented handles and sentences only (plan 14.1), no real person.

import { renderToStaticMarkup } from 'react-dom/server';

import { buildStatement } from '@/lib/community/server/notices';

import type { CmNotice } from '@/lib/community/contract.types';
import type { ReactElement } from 'react';

export const html = (el: ReactElement): string => renderToStaticMarkup(el);

/** Text of the markup: tags out, entities of the few characters we use decoded, spaces folded. */
export const textOf = (markup: string): string =>
  markup.replace(/<\/?(?:time|span|b|a|em|strong|i)\b[^>]*>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

export const BANNED_CHARS = /[\u2013\u2014\u2026]|\p{Extended_Pictographic}/u;

export const NOTICE: CmNotice = {
  id: 123,
  at: '2026-11-23T18:40:00.000Z',
  site_id: 'kpop',
  space: { id: 1, slug: 'stray-kids', name: 'STAY' },
  channel: { id: 5, slug: 'general' },
  what: [{ action: 'hide', duration_s: null, ends_at: null }, { action: 'mute', duration_s: 86400, ends_at: '2026-11-24T18:40:00.000Z' }],
  rule: 'R2',
  reason: 'Your message said that a member was dating someone.',
  how: 'moderator',
  content: { kind: 'message', text: "[a message about a member's private life]", gif: null },
  appeal: { state: 'open', can_appeal: true, until: '2027-05-23T18:40:00.000Z', appeal_id: null, sent_at: null, decided_at: null, note: null },
  active_until: '2026-11-24T18:40:00.000Z',
  lifted: false,
  automated: false,
};

export const withAppeal = (a: Partial<CmNotice['appeal']>, rest: Partial<CmNotice> = {}): CmNotice => ({ ...NOTICE, ...rest, appeal: { ...NOTICE.appeal, ...a } });

export const statementOf = (n: CmNotice): ReturnType<typeof buildStatement> => buildStatement(n);
