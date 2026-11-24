import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { REPORT_REASONS } from '@/lib/community/types';

import {
  canSendReport, INITIAL_REPORT, publicFormHref, reportBody, reportOutcome, REPORT_REASON_LIST, reportSheetTitle,
} from './report-model';
import { ReportPanel } from './report-sheet';
import { BANNED_CHARS, html, textOf } from './safety-fixtures';

import type { ReportPanelProps } from './report-sheet';
import type { ReportState } from './report-model';

const noop = (): void => {};
const panel = (state: Partial<ReportState>, extra: Partial<ReportPanelProps> = {}): string =>
  html(createElement(ReportPanel, { state: { ...INITIAL_REPORT, ...state }, target: 'message', idPrefix: 'rp', onReason: noop, onDetails: noop, onSend: noop, onClose: noop, ...extra }));

describe('S20 report sheet: the 13 reasons and the form (states 1 and 2)', () => {
  it('lists the 13 reasons of plan 9.3 as radios in one labelled group, none picked, Send disabled', () => {
    const m = panel({});
    expect(REPORT_REASON_LIST).toHaveLength(13);
    expect((m.match(/type="radio"/g) ?? []).length).toBe(13);
    for (const r of REPORT_REASON_LIST) expect(textOf(m)).toContain(r.text);
    expect(m).toContain('role="radiogroup"');
    expect(m).not.toMatch(/checked=""/);
    expect(m).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Send<\/button>/);
    expect(textOf(m)).toContain('What is wrong?');
    expect(textOf(m)).toContain('Details, optional');
    expect(textOf(m)).toContain('0 / 500');
    expect(textOf(m)).toContain('The fan you report never sees who reported.');
    expect(textOf(m)).toContain('Cancel');
  });
  it('a picked reason enables Send and the details counter counts', () => {
    const m = panel({ reason: 'private_life', details: 'rumour about a member' });
    expect(m).toMatch(/checked="" value="private_life"/);
    expect(m).not.toMatch(/<button type="submit"[^>]*disabled/);
    expect(textOf(m)).toContain('21 / 500');
    expect(m).toContain('maxLength="500"');
  });
  it('shows the reporter context and a redacted bar, never the reported text', () => {
    const m = panel({}, { context: { name: 'Yuna', handle: 'yuna_dive', where: 'in #general' } });
    expect(textOf(m)).toContain('Yuna @yuna_dive in #general');
    expect(m).toContain('data-redacted="true"');
  });
});

describe('S20 report sheet: the other states', () => {
  it('3 Done: the thank-you line and Done', () => {
    const m = panel({ phase: 'sent', reason: 'spam' });
    expect(textOf(m)).toContain('Thanks. A moderator will look at it. You will hear back if we act.');
    expect(textOf(m)).toContain('Done');
    expect(m).toContain('role="status"');
    expect(m).not.toContain('type="radio"');
  });
  it('4 Already reported: the line, See your reports, Close', () => {
    const m = panel({ phase: 'already' });
    expect(textOf(m)).toContain('You already reported this.');
    expect(m).toContain('href="/settings#community"');
    expect(textOf(m)).toContain('See your reports');
    expect(textOf(m)).toContain('Close');
  });
  it('5 Paused: the title of the sheet and the body with the public form', () => {
    expect(reportSheetTitle('paused', 'message')).toBe('You can report again in 7 days.');
    const m = panel({ phase: 'paused' });
    expect(textOf(m)).toContain('Your last 10 reports did not break the rules, so reporting is paused for a week. If someone is in danger, use the public form.');
    expect(m).toContain('href="/community/report"');
    expect(textOf(m)).toContain('Report content to us');
  });
  it('6 Error: the choice stays, the line is the board text, Send is still possible', () => {
    const m = panel({ phase: 'error', reason: 'private_life', message: 'We could not send your report. Try again.' });
    expect(textOf(m)).toContain('We could not send your report. Try again.');
    expect(m).toContain('role="alert"');
    expect(m).toMatch(/checked="" value="private_life"/);
    expect(textOf(m)).toContain('Private life or rumours about an idol');
    expect(m).not.toMatch(/<button type="submit"[^>]*disabled/);
  });
  it('offline: an alert that keeps the text and the reason', () => {
    const m = panel({ phase: 'offline', reason: 'spam', details: 'x', message: 'You are offline. Your report was not sent. Try again when you are back.' });
    expect(textOf(m)).toContain('You are offline.');
    expect(m).toMatch(/checked="" value="spam"/);
  });
  it('7 The title follows the target', () => {
    expect(reportSheetTitle('pick', 'message')).toBe('Report this message');
    expect(reportSheetTitle('pick', 'post')).toBe('Report this post');
    expect(reportSheetTitle('pick', 'comment')).toBe('Report this comment');
    expect(reportSheetTitle('pick', 'member')).toBe('Report this fan');
  });
  it('8 Signed out: the door to the public form with the link filled in', () => {
    expect(reportSheetTitle('signedout', 'message')).toBe('Report content to us');
    const m = panel({ phase: 'signedout' }, { shareUrl: 'https://kpopquiz.org/community/stray-kids/posts/4127' });
    expect(textOf(m)).toContain('No account needed. The link to this message is filled in for you.');
    expect(m).toContain('href="/community/report?url=https%3A%2F%2Fkpopquiz.org%2Fcommunity%2Fstray-kids%2Fposts%2F4127"');
    expect(textOf(m)).toContain('Open the form');
    expect(publicFormHref(null)).toBe('/community/report');
  });
  it('no state writes a dash, an ellipsis or an emoji', () => {
    for (const phase of ['pick', 'sent', 'already', 'paused', 'error', 'offline', 'signedout'] as const) expect(textOf(panel({ phase, message: 'x' }))).not.toMatch(BANNED_CHARS);
  });
});

describe('S20 report model', () => {
  it('Send needs a reason and at most 500 characters', () => {
    expect(canSendReport({ phase: 'pick', reason: null, details: '' })).toBe(false);
    expect(canSendReport({ phase: 'pick', reason: 'spam', details: 'a'.repeat(500) })).toBe(true);
    expect(canSendReport({ phase: 'pick', reason: 'spam', details: 'a'.repeat(501) })).toBe(false);
    expect(canSendReport({ phase: 'sending', reason: 'spam', details: '' })).toBe(false);
    expect(canSendReport({ phase: 'error', reason: 'spam', details: '' })).toBe(true);
  });
  it('the body carries the target, the reason, trimmed details and the space', () => {
    expect(reportBody('message', '88', { reason: 'spam', details: '  x  ' }, 4)).toEqual({ target_type: 'message', target_id: '88', reason: 'spam', details: 'x', space: 4 });
    expect(reportBody('post', '9', { reason: 'hate', details: '' })).toEqual({ target_type: 'post', target_id: '9', reason: 'hate' });
    expect(reportBody('post', '9', { reason: null, details: '' })).toBeNull();
  });
  it('every reason of the contract has a row', () => {
    expect(REPORT_REASON_LIST.map((r) => r.code)).toEqual([...REPORT_REASONS]);
  });
  it('answers of the API become phases', () => {
    expect(reportOutcome({ ok: true, data: { ok: true, report_id: 1, hidden: true } })).toEqual({ phase: 'sent', message: null, hidden: true });
    expect(reportOutcome({ ok: false, status: 409, error: { error: 'already_reported' } }).phase).toBe('already');
    expect(reportOutcome({ ok: false, status: 429, error: { error: 'report_paused' } }).phase).toBe('paused');
    expect(reportOutcome({ ok: false, status: 401, error: { error: 'unauthorized' } }).phase).toBe('signedout');
    expect(reportOutcome({ ok: false, status: 0, error: { error: 'internal' } }).phase).toBe('offline');
    expect(reportOutcome({ ok: false, status: 500, error: { error: 'internal' } })).toEqual({ phase: 'error', message: 'We could not send your report. Try again.', hidden: false });
    expect(reportOutcome({ ok: false, status: 429, error: { error: 'rate_limited' } }).message).toBe('Too many tries. Try again later.');
  });
});
