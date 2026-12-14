import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { NoticeAside, NoticeSent, PublicNoticeFormView } from './public-notice-form';
import {
  ALLOWED_LINK, emptyNotice, errorCount, explanationOf, LAW_OPTIONS, noticeBody, noticeResult, prefillUrl, reasonOf, RULE_OPTIONS, validateNotice,
} from './public-notice-model';
import { BANNED_CHARS, html, textOf } from './safety-fixtures';

import type { NoticeDraft } from './public-notice-model';
import type { PublicNoticeFormViewProps } from './public-notice-form';

const form = (draft: Partial<NoticeDraft> = {}, p: Partial<PublicNoticeFormViewProps> = {}): string =>
  html(createElement(PublicNoticeFormView, { draft: { ...emptyNotice(), ...draft }, errors: null, sending: false, rateLimited: false, error: null, idPrefix: 'pn', onChange: () => {}, onSubmit: () => {}, ...p }));
const GOOD: NoticeDraft = { ...emptyNotice('https://kpopquiz.org/community/s/stray-kids/posts/4127'), explanation: 'This post copies a full song text from an album booklet.', goodFaith: true, rule: 'R7' };

describe('S37 public notice form', () => {
  it('1 and 2 the form: every label of the board, no sign-in needed', () => {
    const m = form({ rule: 'R7' });
    const t = textOf(m);
    for (const s of [
      'Link to the content', 'A post, comment, message or profile on kpopquiz.org, OtakuQuiz or bunnyverse.org.', 'What is wrong', 'It breaks the community rules',
      'R1 to R10, for example fan wars, private life or spam', 'It is illegal content', 'For example copyright, threats or a child at risk', 'Which rule (optional)',
      'Why it breaks the rules or the law', '0 / 1,000', 'Your name', 'Your email', 'Optional, needed if you want an answer. We never show them to the author.',
      'I believe this notice is accurate and complete', 'Send', 'We keep notices 12 months after we close them.',
    ]) expect(t).toContain(s);
    expect(RULE_OPTIONS).toHaveLength(11);
    expect(t).toContain('R7 Only share what is yours to share');
    expect(t).toContain('I am not sure');
    expect(m).toContain('maxLength="1000"');
  });
  it('the honeypot named website is out of sight, out of the tab order and hidden from assistive tech', () => {
    const m = form();
    const hp = m.match(/<div aria-hidden="true"[^>]*>(<input[^>]*name="website"[^>]*>)<\/div>/);
    expect(hp).not.toBeNull();
    expect(hp![0]).toContain('tabindex="-1"');
    expect(hp![0]).toContain('autoComplete="off"');
    expect(hp![0]).toContain('left:-10000px');
    expect(hp![0]).not.toMatch(/<label|aria-label|id=/);
    expect((m.match(/name="website"/g) ?? []).length).toBe(1);
  });
  it('6 illegal content path: the law picker and a required explanation', () => {
    const m = form({ kind: 'illegal' });
    const t = textOf(m);
    expect(t).toContain('Which law or right');
    for (const l of LAW_OPTIONS) expect(t).toContain(l.text);
    expect(t).toContain('Why it is illegal (required)');
    expect(t).toContain('Copyright notices can also go through the DMCA page. For sexual content involving a minor, name and email are not needed; we act at once.');
    expect(m).toContain('href="/dmca"');
    expect(t).not.toContain('Which rule (optional)');
  });
  it('3 validation: the count line and the three messages', () => {
    const e = validateNotice({ ...emptyNotice('https://example.com/x'), explanation: '' });
    expect(errorCount(e)).toBe(3);
    const m = form({ url: 'https://example.com/x' }, { errors: e });
    const t = textOf(m);
    expect(t).toContain('Check the 3 fields marked below.');
    expect(t).toContain('This link is not on kpopquiz.org, OtakuQuiz or bunnyverse.org.');
    expect(t).toContain('Tell us what is wrong in a few words.');
    expect(t).toContain('Tick this box to send the notice.');
    expect(m).toContain('aria-invalid="true"');
    expect(textOf(form({}, { errors: { url: 'Paste the link to the content.', explanation: 'x', goodFaith: 'y' } }))).toContain('Paste the link to the content.');
    expect(textOf(form({}, { errors: { goodFaith: 'Tick this box to send the notice.' } }))).toContain('Check the field marked below.');
  });
  it('4 rate limited: the line, the reassurance, the typed text stays', () => {
    const m = form({ explanation: 'still here' }, { rateLimited: true });
    const t = textOf(m);
    expect(t).toContain('Too many notices from this connection. Try again later.');
    expect(t).toContain('What you typed stays in the form. Send waits until the limit resets.');
    expect(t).toContain('still here');
    expect(m).toContain('role="alert"');
  });
  it('5 sent: the acknowledgement, with or without a reference', () => {
    const none = textOf(html(createElement(NoticeSent, { reference: null, onAgain: () => {} })));
    expect(none).toContain('Thanks. We got your notice.');
    expect(none).toContain('A person reviews it. If you gave an email, we send an acknowledgement now and our decision later.');
    expect(none).toContain('Back to the community');
    expect(none).toContain('Report something else');
    expect(none).not.toContain('Reference');
    expect(textOf(html(createElement(NoticeSent, { reference: 'N-2611-0042', onAgain: () => {} })))).toContain('Reference N-2611-0042. A person reviews it.');
  });
  it('the side panels: tips and what happens next', () => {
    const t = textOf(html(createElement(NoticeAside)));
    expect(t).toContain('For a message you can see in the app, the Report button on it is faster.');
    expect(t).toContain('We never tell the author who sent a notice.');
    expect(t).toContain('If someone is in danger right now, call your local emergency number first.');
    expect(t).toContain('1. A moderator or the owner reviews it. Safety cases come first.');
    expect(t).toContain('Read the community rules');
  });
  it('no state writes a dash, an ellipsis or an emoji', () => {
    for (const m of [form(), form({ kind: 'illegal' }), form({}, { rateLimited: true }), html(createElement(NoticeAside))]) expect(textOf(m)).not.toMatch(BANNED_CHARS);
  });
});

describe('S37 model', () => {
  it('only a link of the three sites is accepted', () => {
    for (const u of ['https://kpopquiz.org/community/s/bts/posts/1', 'http://www.kpopquiz.org', 'https://bunnyverse.org/anime/community/x', 'https://bunnyverse.org?a=1']) expect(ALLOWED_LINK.test(u)).toBe(true);
    for (const u of ['https://evilkpopquiz.org/x', 'https://kpopquiz.org.evil.com/x', 'ftp://kpopquiz.org/x', 'kpopquiz.org/x']) expect(ALLOWED_LINK.test(u)).toBe(false);
    expect(validateNotice(emptyNotice('')).url).toBe('Paste the link to the content.');
  });
  it('a good draft has no error; a bad email is flagged; a name and email are optional', () => {
    expect(validateNotice(GOOD)).toEqual({});
    expect(validateNotice({ ...GOOD, email: 'nope' }).email).toBe('Check the email address.');
    expect(validateNotice({ ...GOOD, email: 'a@b.co' })).toEqual({});
  });
  it('the body of POST /api/community/notice: reason from the path, the rule or the law in the words, the honeypot empty', () => {
    expect(noticeBody({ ...GOOD, name: ' Mira ', email: ' m@x.co ' })).toEqual({
      url: 'https://kpopquiz.org/community/s/stray-kids/posts/4127', reason: 'lyrics', explanation: 'Rule R7. This post copies a full song text from an album booklet.', name: 'Mira', email: 'm@x.co', good_faith: true, website: '',
    });
    expect(reasonOf({ kind: 'rules', rule: 'R2', law: 'copyright' })).toBe('private_life');
    expect(reasonOf({ kind: 'rules', rule: 'unsure', law: 'copyright' })).toBe('other');
    expect(reasonOf({ kind: 'illegal', rule: 'R1', law: 'minor' })).toBe('minor_risk');
    expect(reasonOf({ kind: 'illegal', rule: 'R1', law: 'hate' })).toBe('hate');
    expect(reasonOf({ kind: 'illegal', rule: 'R1', law: 'copyright' })).toBe('illegal');
    expect(explanationOf({ kind: 'illegal', rule: 'R1', law: 'copyright', explanation: 'full scan' })).toBe('Law or right: Copyright. full scan');
    expect(explanationOf({ kind: 'rules', rule: 'unsure', law: 'copyright', explanation: 'x y z' })).toBe('x y z');
    expect(Object.keys(noticeBody(GOOD))).not.toContain('name');
  });
  it('answers of the API', () => {
    expect(noticeResult({ ok: true, data: { ok: true } })).toEqual({ kind: 'sent', reference: null });
    expect(noticeResult({ ok: true, data: { ok: true, reference: 'N-1' } as { ok: true } })).toEqual({ kind: 'sent', reference: 'N-1' });
    expect(noticeResult({ ok: false, status: 429, error: { error: 'rate_limited', retry_after: 3600 } })).toEqual({ kind: 'rate_limited' });
    expect(noticeResult({ ok: false, status: 0, error: { error: 'internal' } }).kind).toBe('error');
    expect(noticeResult({ ok: false, status: 400, error: { error: 'bad_shape' } })).toEqual({ kind: 'error', message: 'Check the form and try again.' });
  });
  it('?url= is taken only when it is a link of the three sites', () => {
    expect(prefillUrl('https://kpopquiz.org/community/x')).toBe('https://kpopquiz.org/community/x');
    expect(prefillUrl(['https://bunnyverse.org/a'])).toBe('https://bunnyverse.org/a');
    expect(prefillUrl('https://evil.example/x')).toBe('');
    expect(prefillUrl(undefined)).toBe('');
    expect(prefillUrl(`https://kpopquiz.org/${'a'.repeat(600)}`)).toBe('');
  });
});
