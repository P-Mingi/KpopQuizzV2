import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { ApplyAside, ApplyFormView, ApplyNoticeCard } from './apply-form';
import {
  alreadyAppliedView, applyBodyOf, applyResult, canSubmit, declinedView, emptyDraft, hasErrors, ineligibleView, nextSituation, submittedView, validateDraft, withdrawnView,
} from './apply-model';
import { APPLY_SITUATIONS, HANDBOOK_SITUATIONS, MODERATOR_CODE } from './moderator-code';
import { BANNED_CHARS, html, textOf } from './safety-fixtures';

import type { ApplyDraft } from './apply-model';

const SPACES = [{ target: 'stray-kids', label: 'STAY space' }, { target: 'bts', label: 'BTS space' }, { target: 'k-pop-lounge', label: 'K-pop Lounge' }];
const form = (draft: Partial<ApplyDraft> = {}, extra: Record<string, unknown> = {}): string =>
  html(createElement(ApplyFormView, { draft: { ...emptyDraft('stray-kids', 'Europe/Paris'), ...draft }, errors: null, spaces: SPACES, sending: false, error: null, idPrefix: 'ma', onChange: () => {}, onSubmit: () => {}, ...extra }));

describe('S24 application: state 1, the form', () => {
  it('has every field of the board with its exact label', () => {
    const t = textOf(form());
    for (const s of ['Space', 'Your time zone', 'Hours a week (2 or more)', 'Languages you read well', 'Why do you want to help?', 'Three situations from the handbook', 'I am 18 or older', 'I accept the Moderator Code', 'Read the Moderator Code', 'Submit']) expect(t).toContain(s);
    expect(t).toContain('STAY space');
    expect(t).toContain('Europe/Paris (');
    expect(t).toContain('0 / 300');
    for (const l of ['English', 'French', 'Spanish', 'Indonesian', 'Portuguese', 'Korean']) expect(t).toContain(l);
  });
  it('three situations out of the five of the handbook, each with an answer box', () => {
    const m = form();
    expect(HANDBOOK_SITUATIONS).toHaveLength(5);
    expect((m.match(/<textarea id="ma-a\d"/g) ?? []).length).toBe(APPLY_SITUATIONS);
    const t = textOf(m);
    expect(t).toContain('A post says a member is dating someone. What do you do?');
    expect(t).toContain("A fan posts an idol's flight number. What do you do?");
    expect(t).toContain('A fan shares their Instagram with someone who asks for it. What do you do?');
  });
  it('the Moderator Code is a details element with the seven promises, both boxes start unticked, Submit waits for both', () => {
    const m = form();
    expect(m).toContain('<details');
    for (const c of MODERATOR_CODE) expect(textOf(m)).toContain(c);
    expect(MODERATOR_CODE).toHaveLength(7);
    expect((m.match(/type="checkbox"/g) ?? []).length).toBe(2);
    expect(m).not.toMatch(/type="checkbox"[^>]*checked/);
    expect(m).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Submit<\/button>/);
    expect(textOf(m)).toContain('Tick both boxes to submit.');
    const ready = form({ adult: true, code: true });
    expect(ready).not.toMatch(/<button type="submit"[^>]*disabled/);
    expect(textOf(ready)).toContain('Ready to send.');
  });
  it('languages are toggle buttons with aria-pressed and 44 px touch targets', () => {
    const m = form({ languages: ['English', 'French'] });
    expect((m.match(/aria-pressed="true"/g) ?? []).length).toBe(2);
    expect(m).toContain('min-h-[44px]');
  });
  it('field errors are alerts tied to their field', () => {
    const e = validateDraft({ ...emptyDraft('', ''), languages: [], hours: '1' }, SPACES.map((s) => s.target));
    expect(hasErrors(e)).toBe(true);
    const m = form({ target: '', timezone: '', hours: '1', languages: [] }, { errors: e });
    const t = textOf(m);
    for (const s of ['Pick a space.', 'Write 2 or more hours a week.', 'Pick at least one language.', 'Tell us why in a few words.', 'Answer this situation in a few words.']) expect(t).toContain(s);
    expect(m).toContain('aria-invalid="true"');
  });
  it('the aside lists the criteria and the next steps', () => {
    const t = textOf(html(createElement(ApplyAside)));
    expect(t).toContain('18 or older (you confirm it below)');
    expect(t).toContain('At most 2 spaces');
    expect(t).toContain('1. Mingi reads it within 7 days.');
    expect(t).toContain('4. 30 days of probation with lighter tools.');
  });
});

describe('S24 application: validation and body', () => {
  const full: ApplyDraft = { ...emptyDraft('stray-kids', 'Europe/Paris'), hours: '3', why: 'I like helping new fans.', answers: ['Hide it and say why.', 'Hide it now, tell Mingi.', 'Hide it and warn them.'], adult: true, code: true };
  it('a full draft has no error and builds the body of POST /api/community/apply', () => {
    expect(hasErrors(validateDraft(full, ['stray-kids']))).toBe(false);
    expect(canSubmit(full)).toBe(true);
    const b = applyBodyOf(full);
    expect(b).toMatchObject({ target: 'stray-kids', timezone: 'Europe/Paris', hours: 3, languages: ['English'], adult: true, code_accepted: true });
    expect(b.answers).toEqual(['[dating] Hide it and say why.', '[flight] Hide it now, tell Mingi.', '[instagram] Hide it and warn them.']);
    expect(b.answers.every((a) => a.length <= 500)).toBe(true);
  });
  it('hours under 2, an empty why and a short answer are refused; a target outside the list too', () => {
    expect(validateDraft({ ...full, hours: '1' }, ['stray-kids']).hours).toBeTruthy();
    expect(validateDraft({ ...full, hours: '2.5' }, ['stray-kids']).hours).toBeTruthy();
    expect(validateDraft({ ...full, why: '  ' }, ['stray-kids']).why).toBeTruthy();
    expect(validateDraft({ ...full, answers: ['short', full.answers[1]!, full.answers[2]!] }, ['stray-kids']).answers[0]).toBeTruthy();
    expect(validateDraft(full, ['bts']).target).toBeTruthy();
  });
  it('the situation button gives another one of the five, never one already shown', () => {
    const shown = ['dating', 'flight', 'instagram'];
    const n = nextSituation(shown, 0);
    expect(['fanwar', 'selfharm']).toContain(n);
    expect(nextSituation(shown, 2)).not.toBe('dating');
  });
});

describe('S24 application: states 2 to 8', () => {
  const card = (v: Parameters<typeof ApplyNoticeCard>[0]['view']): string => html(createElement(ApplyNoticeCard, { view: v }));
  it('2 submitted, with Withdraw once the application id is known', () => {
    const v = submittedView({ spaceLabel: 'STAY space', appliedAt: '2026-11-23T10:00:00.000Z', applicationId: 9, tz: 'UTC' });
    expect(v.title).toBe('Thanks. Mingi reads every application. You will hear back within 7 days.');
    expect(v.body).toBe('You applied for STAY space on 23 Nov 2026.');
    expect(textOf(card(v))).toContain('Withdraw');
    expect(submittedView({ spaceLabel: 'STAY space' }).action).toBeNull();
  });
  it('3 not eligible: age, with no band and no date', () => {
    const v = ineligibleView('age');
    expect(v.title).toBe('You need to be 18 or older to moderate.');
    expect(v.body).toBe('You can still help: report what breaks the rules, and welcome new fans in #general.');
    expect(card(v)).not.toMatch(/under|13|15\b/);
  });
  it('4 account age, with and without the date', () => {
    expect(ineligibleView('account_age', { from: '2026-12-12T00:00:00.000Z', tz: 'UTC' })).toMatchObject({ title: 'Your account needs to be 30 days old.', body: 'You can apply from 12 Dec 2026.' });
    expect(ineligibleView('account_age').body).toBe('You can apply once your account is 30 days old.');
  });
  it('5 recent sanction, with the notice link', () => {
    const v = ineligibleView('sanction', { from: '2027-02-03T00:00:00.000Z', noticeId: 7, tz: 'UTC' });
    expect(v).toMatchObject({ title: 'You had a sanction in the last 90 days.', body: 'You can apply from 3 Feb 2027.', action: { label: 'See the notice', href: '/community/notices/7' } });
  });
  it('6 not enough plays', () => {
    const v = ineligibleView('plays', { played: 8 });
    expect(v).toMatchObject({ title: 'Play 20 quizzes or publish one quiz first.', body: 'You have played 8 so far.', action: { label: 'Play a quiz' } });
  });
  it('7 already applied', () => {
    const v = alreadyAppliedView({ spaceLabel: 'STAY space', appliedAt: '2026-11-20T10:00:00.000Z', answerBy: '2026-11-27T10:00:00.000Z', applicationId: 3, tz: 'UTC' });
    expect(v).toMatchObject({ title: 'You applied for STAY space on 20 Nov 2026.', body: 'We answer by 27 Nov.', action: { label: 'Withdraw' } });
    expect(alreadyAppliedView().title).toBe('You already have an application open.');
  });
  it('8 declined, kind, with the reapply date', () => {
    const v = declinedView({ from: '2027-02-21T00:00:00.000Z', tz: 'UTC' });
    expect(v.title).toBe('Thanks for applying. This time the answer is no.');
    expect(v.body).toBe("You can apply again from 21 Feb 2027. Mingi's note came by notification.");
  });
  it('withdrawn', () => {
    expect(withdrawnView().title).toBe('Your application was withdrawn.');
  });
  it('answers of the API: thanks, the eligibility reasons, the open application, offline, signed out', () => {
    expect(applyResult({ ok: true, data: { ok: true, application_id: 5 } })).toEqual({ kind: 'submitted', applicationId: 5 });
    const ne = (reason: string): ReturnType<typeof applyResult> => applyResult({ ok: false, status: 403, error: { error: 'not_eligible', reason } });
    expect(ne('age')).toMatchObject({ kind: 'notice', view: { id: 'age' } });
    expect(ne('account_age')).toMatchObject({ view: { id: 'account_age' } });
    expect(ne('sanction')).toMatchObject({ view: { id: 'sanction' } });
    expect(ne('max_spaces')).toMatchObject({ view: { id: 'max_spaces' } });
    expect(applyResult({ ok: false, status: 409, error: { error: 'application_open' } })).toMatchObject({ view: { id: 'already' } });
    expect(applyResult({ ok: false, status: 0, error: { error: 'internal' } })).toMatchObject({ kind: 'error' });
    expect(applyResult({ ok: false, status: 401, error: { error: 'unauthorized' } })).toMatchObject({ view: { id: 'signed_out' } });
    expect(applyResult({ ok: false, status: 500, error: { error: 'internal' } })).toEqual({ kind: 'error', message: 'Something went wrong. Try again in a moment.' });
    expect(applyResult({ ok: false, status: 403, error: { error: 'not_eligible', reason: 'account_age', until: '2026-12-12T00:00:00.000Z' } }, { tz: 'UTC' })).toMatchObject({ view: { body: 'You can apply from 12 Dec 2026.' } });
  });
  it('no state writes a dash, an ellipsis or an emoji', () => {
    const views = [submittedView({ spaceLabel: 'STAY space' }), ineligibleView('age'), ineligibleView('plays'), alreadyAppliedView(), declinedView(), withdrawnView()];
    for (const v of views) expect(`${v.title} ${v.body ?? ''}`).not.toMatch(BANNED_CHARS);
    expect(textOf(form())).not.toMatch(BANNED_CHARS);
  });
});
