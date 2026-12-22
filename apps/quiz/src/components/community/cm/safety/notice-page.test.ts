import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { AppealFormView } from './appeal-form';
import { NoticeView } from './notice-page';
import { appealTextView, APPEAL_MAX, noticeView, ruleHref } from './notice-model';
import { BANNED_CHARS, html, NOTICE, statementOf, textOf, withAppeal } from './safety-fixtures';
import { formatDateTime, splitUtcStamps } from './time';
import { StatementLine } from './local-time';

import type { CmNotice } from '@/lib/community/contract.types';

const view = (n: CmNotice, chatOn = true): ReturnType<typeof noticeView> => noticeView(n, statementOf(n), 'UTC', chatOn);
const page = (n: CmNotice, extra: Record<string, unknown> = {}): string => html(createElement(NoticeView, { view: view(n), ...extra }));

describe('S21 notice page: the eight states', () => {
  it('1 and 2 open: the six parts, the rule link, the appeal window, the court line, questions', () => {
    const m = page(NOTICE);
    const t = textOf(m);
    expect(t).toContain('Moderation notice · 23 Nov 2026 · only you can see this page');
    expect(t).toContain('We removed your message in #general of STAY space.');
    for (const label of ['What we did', 'Why', 'The facts', 'How we decided', 'Your message (visible only to you)', 'Your options']) expect(t).toContain(label);
    expect(t).toContain('Removed.');
    expect(t).toContain('You are muted in STAY space for 24 hours, until 24 Nov 2026, 18:40 UTC.');
    expect(t).toContain('Rule R2: talk about the work, not the private life.');
    expect(m).toContain('href="/community/rules#r2"');
    expect(t).toContain('Your message said that a member was dating someone.');
    expect(t).toContain('A moderator decided.');
    expect(t).toContain("[a message about a member's private life]");
    expect(t).toContain('Visible only to you. Kept 6 months for your appeal, then wiped. While an appeal is open, the text stays until it is decided.');
    expect(t).toContain('Appeal within 6 months, until 23 May 2027.');
    expect(t).toContain('You can also go to court in your country.');
    expect(t).toContain('Questions? Read the rules or contact us.');
    expect(m).toContain('href="/contact"');
    expect(m).toContain('data-state="open"');
    expect(t).not.toMatch(/moderator [A-Z][a-z]+ decided/);
    expect(t).not.toMatch(BANNED_CHARS);
  });
  it('the statement UTC stamps are real <time> elements, the reader time follows once the zone is known', () => {
    const line = 'You are muted in STAY space for 24 hours, until 24 Nov 2026, 18:40 UTC.';
    expect(splitUtcStamps(line)).toEqual([{ text: 'You are muted in STAY space for 24 hours, until ' }, { utc: '24 Nov 2026, 18:40 UTC', iso: '2026-11-24T18:40:00.000Z' }, { text: '.' }]);
    const plain = html(createElement(StatementLine, { line }));
    expect(plain).toContain('<time dateTime="2026-11-24T18:40:00.000Z">24 Nov 2026, 18:40 UTC</time>');
    expect(plain).not.toContain('your time');
    const local = html(createElement(StatementLine, { line, timeZone: 'Europe/Paris' }));
    expect(textOf(local)).toContain('24 Nov 2026, 18:40 UTC (your time: 24 Nov, 19:40)');
    expect(formatDateTime('2026-11-24T18:40:00.000Z', 'Asia/Seoul')).toBe('25 Nov, 03:40');
  });
  it('4 appeal sent: the options row changes and the form is gone', () => {
    const n = withAppeal({ state: 'sent', can_appeal: false, appeal_id: 7, sent_at: '2026-11-23T19:00:00.000Z' });
    const v = view(n);
    expect(v.state).toBe('sent');
    expect(v.canAppeal).toBe(false);
    expect(v.questions).toBe(false);
    const t = textOf(page(n));
    expect(t).toContain('Appeal sent on 23 Nov 2026.');
    expect(t).toContain('Another moderator will review it within 7 days.');
    expect(t).toContain('You can also go to court in your country.');
  });
  it('5 upheld: "Your appeal", the decision, the note, the end of the restriction, Decided', () => {
    const n = withAppeal({ state: 'upheld', can_appeal: false, appeal_id: 7, sent_at: '2026-11-23T19:00:00.000Z', decided_at: '2026-11-25T10:00:00.000Z', note: "The message was about a member's private life, so rule R2 applies." });
    const v = view(n);
    expect(v.parts[5]!.label).toBe('Your appeal');
    expect(v.decided?.label).toBe('Decided 25 Nov');
    const t = textOf(page(n));
    expect(t).toContain('We kept the decision.');
    expect(t).toContain('Your appeal was reviewed by another moderator.');
    expect(t).toContain("The message was about a member's private life, so rule R2 applies.");
    expect(t).toContain('Your restriction ends on 24 Nov 2026, 18:40 UTC');
    expect(t).toContain('Decided 25 Nov');
  });
  it('6 reversed: content restored, sanction lifted, link to the room', () => {
    const n = withAppeal({ state: 'reversed', can_appeal: false, appeal_id: 7, decided_at: '2026-11-25T10:00:00.000Z' }, { lifted: true, active_until: null });
    const v = view(n);
    expect(v.restore).toEqual({ href: '/community/stray-kids/chat/general', label: 'See your message in #general' });
    const m = page(n);
    const t = textOf(m);
    expect(t).toContain('We reversed the decision.');
    expect(t).toContain('Your message is back.');
    expect(t).toContain('Your restriction was lifted. Sorry for the trouble.');
    expect(t).toContain('See your message in #general');
    expect(m).toContain('href="/community/stray-kids/chat/general"');
  });
  it('CM-1b CMB10: 6 reversed with the chat off links to the space, never to "your message in #room"; fail closed without the flag', () => {
    const n = withAppeal({ state: 'reversed', can_appeal: false, appeal_id: 7, decided_at: '2026-11-25T10:00:00.000Z' }, { lifted: true, active_until: null });
    for (const v of [view(n, false), noticeView(n, statementOf(n))]) {
      expect(v.restore?.href).toBe('/community/stray-kids');
      expect(v.restore?.label).not.toContain('See your message');
      expect(v.restore?.label).not.toContain('#general');
    }
    expect(view(n, true).restore?.label).toBe('See your message in #general');
  });
  it('7 expired: the window closed, the text wiped, no form', () => {
    const n = withAppeal({ state: 'expired', can_appeal: false, until: '2027-05-23T18:40:00.000Z' }, { content: null });
    const v = view(n);
    expect(v.canAppeal).toBe(false);
    const t = textOf(page(n));
    expect(t).toContain('The appeal window closed on 23 May 2027.');
    expect(t).toContain('You can still read this notice. The message text was wiped.');
    expect(t).toContain('The content was wiped after the appeal window.');
    expect(v.parts[4]!.retention).toBeNull();
  });
  it('8 the three "How we decided" variants', () => {
    expect(textOf(page({ ...NOTICE, how: 'moderator' }))).toContain('A moderator decided.');
    expect(textOf(page({ ...NOTICE, how: 'filter_then_moderator' }))).toContain('Our filter held it, then a moderator decided.');
    const auto = page({ ...NOTICE, how: 'auto_reports', automated: true });
    expect(textOf(auto)).toContain('Hidden automatically after 3 reports, waiting for a moderator.');
    expect(auto).toContain('data-how="auto_reports"');
  });
  it('the rule anchors: R1 to R10, space rules, the law', () => {
    expect(ruleHref('R10')).toBe('/community/rules#r10');
    expect(ruleHref('S2')).toBe('/community/rules#space-rules');
    expect(ruleHref('LAW')).toBeNull();
    expect(ruleHref(null)).toBeNull();
  });
  it('the appeal card sits beside the notice when given', () => {
    const m = page(NOTICE, { aside: createElement('aside', { id: 'appeal' }, 'card') });
    expect(m).toContain('lg:grid-cols-');
    expect(m).toContain('<aside id="appeal">card</aside>');
  });
});

describe('S21 appeal form (state 3 and the card)', () => {
  const form = (p: Partial<Parameters<typeof AppealFormView>[0]> = {}): string =>
    html(createElement(AppealFormView, { variant: 'card', text: '', phase: 'edit', error: null, idPrefix: 'ap', onText: () => {}, onSend: () => {}, ...p }));
  it('card: heading, 7 days line, label, counter 0 / 1,000, Send appeal disabled', () => {
    const m = form();
    const t = textOf(m);
    expect(t).toContain('Appeal this decision');
    expect(t).toContain('Another moderator reviews it within 7 days. One appeal per notice.');
    expect(t).toContain('Why should we look again?');
    expect(t).toContain('0 / 1,000');
    expect(m).toContain('maxLength="1000"');
    expect(m).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Send appeal<\/button>/);
  });
  it('sheet on the phone: the short line, Cancel, a counter of the text', () => {
    const m = form({ variant: 'sheet', text: 'x'.repeat(96), onCancel: () => {} });
    const t = textOf(m);
    expect(t).toContain('Another moderator reviews it within 7 days.');
    expect(t).not.toContain('One appeal per notice.');
    expect(t).toContain('96 / 1,000');
    expect(t).toContain('Cancel');
    expect(m).not.toMatch(/<button type="submit"[^>]*disabled/);
  });
  it('sent: the thanks panel with the notification line', () => {
    const t = textOf(form({ phase: 'sent' }));
    expect(t).toContain('Appeal sent');
    expect(t).toContain('Another moderator will review it within 7 days. You will get a notification: "Your appeal was decided."');
  });
  it('an error line is an alert and the text stays', () => {
    const m = form({ text: 'please look again', error: 'The appeal window is closed.' });
    expect(m).toContain('role="alert"');
    expect(textOf(m)).toContain('The appeal window is closed.');
    expect(textOf(m)).toContain('please look again');
  });
  it('the counter and the limit', () => {
    expect(appealTextView('').canSend).toBe(false);
    expect(appealTextView('   ').canSend).toBe(false);
    expect(appealTextView('a').canSend).toBe(true);
    expect(appealTextView('a'.repeat(APPEAL_MAX)).countLabel).toBe('1,000 / 1,000');
    expect(appealTextView('a'.repeat(APPEAL_MAX + 1)).canSend).toBe(false);
    expect(appealTextView('hello').countLabel).toBe('5 / 1,000');
  });
});

describe('CM-1b MOD3: the appeal form when the site owner took the decision', () => {
  const form = (p: Partial<Parameters<typeof AppealFormView>[0]> = {}): string =>
    textOf(html(createElement(AppealFormView, { variant: 'card', text: '', phase: 'edit', error: null, idPrefix: 'ap', onText: () => {}, onSend: () => {}, ownerDecision: true, ...p })));
  it('says the owner reviews it again, on the card, the sheet and the sent panel', () => {
    expect(form()).toContain('The site owner took this decision. The owner reviews your appeal again, within 7 days. One appeal per notice.');
    expect(form({ variant: 'sheet' })).toContain('The site owner took this decision. The owner reviews your appeal again, within 7 days.');
    expect(form({ phase: 'sent' })).toContain('The owner will review it again within 7 days.');
    expect(form()).not.toContain('Another moderator');
  });
});
