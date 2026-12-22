// AUTOMOD-1, DSA art. 17(3)(c): a decision taken, or started, by automated means says so, next to the reason and the appeal. The CM-1b texts stay.
import { describe, expect, it } from 'vitest';

import { APPEAL_BY_PERSON_LINE, AUTOMATED_LINE, FILTER_STEP_LINE, bellLine, buildStatement, isAutomated, statementText } from './notices';

import type { CmNotice } from '../contract.types';

const notice = (over: Partial<CmNotice> = {}): CmNotice => ({
  id: 9, at: '2026-12-14T10:00:00.000Z', site_id: 'kpop', space: { id: 2, slug: 'stray-kids', name: 'STAY' }, channel: { id: 5, slug: 'general' },
  what: [{ action: 'hide', duration_s: null, ends_at: null }], rule: 'R2', reason: 'Your message said that a member was dating someone.', how: 'moderator',
  content: { kind: 'message', text: '[a message]', gif: null },
  appeal: { state: 'open', can_appeal: true, until: '2027-06-14T10:00:00.000Z', appeal_id: null, sent_at: null, decided_at: null, note: null },
  active_until: null, lifted: false, automated: false, ...over,
});
const part = (n: CmNotice, key: string): string[] => buildStatement(n).parts.find((p) => p.key === key)!.lines;

describe('automated means in the statement of reasons', () => {
  it('an auto-hide says it was taken by automated means, in the part right after the reason, with the CM-1b line first', () => {
    const n = notice({ how: 'auto_reports', automated: true });
    expect(part(n, 'how')).toEqual(['Hidden automatically after 3 reports, waiting for a moderator.', AUTOMATED_LINE]);
    const keys = buildStatement(n).parts.map((p) => p.key);
    expect(keys.indexOf('how') - keys.indexOf('facts')).toBe(1);
    expect(part(n, 'facts')).toEqual([n.reason]);
  });

  it('a filter hold that a moderator then decided says the hold was automated and that a moderator made the final decision', () => {
    const n = notice({ how: 'filter_then_moderator' });
    expect(part(n, 'how')).toEqual(['Our filter held it, then a moderator decided.', FILTER_STEP_LINE]);
  });

  it('a filter hide taken by the system alone says it plainly', () => {
    const n = notice({ how: 'filter_then_moderator', automated: true });
    expect(part(n, 'how')).toEqual(['Our filter held it, then a moderator decided.', AUTOMATED_LINE]);
  });

  it('a decision a moderator took alone has no automated line, and the old text is the same', () => {
    const n = notice();
    expect(part(n, 'how')).toEqual(['A moderator decided.']);
    expect(isAutomated(n)).toBe(false);
    expect(part(n, 'options').join(' ')).not.toContain(APPEAL_BY_PERSON_LINE);
  });

  it('the appeal of an automated decision says a person reads it, next to the appeal window', () => {
    const lines = part(notice({ how: 'auto_reports', automated: true }), 'options');
    expect(lines[0]).toBe('Appeal within 6 months, until 14 Jun 2027.');
    expect(lines).toContain(APPEAL_BY_PERSON_LINE);
  });

  it('the plain text (email, preview) carries the automated line too', () => {
    expect(statementText(buildStatement(notice({ how: 'auto_reports', automated: true })))).toContain(AUTOMATED_LINE);
  });

  it('the bell line does not say "a moderator" when a machine removed the item', () => {
    expect(bellLine(notice({ automated: true }))).toBe('We removed your message automatically. See why.');
    expect(bellLine(notice())).toBe('A moderator removed your message. See why.');
  });
});
