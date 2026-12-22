import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ackMail, digestMail, digestUnsubToken, digestUnsubValid, noticeLinkMail, noticeMail, p0AlertMail, sendAlert, sendDigestTo, sendTo, sendToAddress, useMailPort } from './email';

import type { Mail, MailPort } from './email';
import type { CmNotice } from '../contract.types';

const sent: Array<{ to: string; mail: Mail }> = [];
const port: MailPort = {
  emailOf: async (id) => (id === 'u1' ? 'fan@example.test' : null),
  staffEmails: async () => ['owner@example.test', 'mod@example.test'],
  send: async (to, mail) => { sent.push({ to, mail }); return true; },
};
beforeEach(() => { sent.length = 0; useMailPort(port); });
afterEach(() => { useMailPort(null); vi.unstubAllEnvs(); });

const notice: CmNotice = {
  id: 77, at: '2026-11-23T18:40:00.000Z', site_id: 'kpop', space: { id: 1, slug: 'stray-kids', name: 'STAY' }, channel: { id: 2, slug: 'general' },
  what: [{ action: 'mute', duration_s: 86400, ends_at: '2026-11-24T18:40:00.000Z' }], rule: 'R5', reason: 'A fan war.', how: 'moderator',
  content: { kind: 'message', text: 'secret words', gif: null }, appeal: { state: 'open', can_appeal: true, until: '2027-05-23T00:00:00.000Z', appeal_id: null, sent_at: null, decided_at: null, note: null },
  active_until: '2026-11-24T18:40:00.000Z', lifted: false, automated: false,
};

describe('safety mails with NET_COMMUNITY, the digest with NET_COMMUNITY_EMAIL too (CM-1b MOD1)', () => {
  it('sends nothing when the flags are off', async () => {
    expect(await sendTo('u1', noticeLinkMail(1, notice.at, 'https://kpopquiz.org', 'KpopQuiz'))).toBe(false);
    expect(await sendToAddress('fan@example.test', ackMail('KpopQuiz', 'received', 'N-2612-0001'))).toBe(false);
    expect(await sendAlert({ kind: 'p0', space_name: 'STAY', ref: 'x' }, 'https://kpopquiz.org', 'KpopQuiz')).toBe(0);
    expect(await sendDigestTo('u1', noticeLinkMail(1, notice.at, 'https://kpopquiz.org', 'KpopQuiz'))).toBe(false);
    expect(sent).toHaveLength(0);
  });
  it('NET_COMMUNITY alone: the P0 alert, the notice and the art. 16 mail leave, the digest does not', async () => {
    vi.stubEnv('NET_COMMUNITY', '1');
    expect(await sendAlert({ kind: 'p0', space_name: 'STAY', ref: 'x' }, 'https://kpopquiz.org', 'KpopQuiz')).toBe(2);
    expect(await sendTo('u1', noticeLinkMail(1, notice.at, 'https://kpopquiz.org', 'KpopQuiz'))).toBe(true);
    expect(await sendToAddress('notifier@example.test', ackMail('KpopQuiz', 'received', 'N-2612-0001'))).toBe(true);
    expect(await sendDigestTo('u1', noticeLinkMail(1, notice.at, 'https://kpopquiz.org', 'KpopQuiz'))).toBe(false);
    expect(sent.map((s) => s.to)).toEqual(['owner@example.test', 'mod@example.test', 'fan@example.test', 'notifier@example.test']);
  });
  it('sends to the fan and the staff when both flags are on, and not to an unknown fan', async () => {
    vi.stubEnv('NET_COMMUNITY', '1');
    vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
    expect(await sendTo('u1', ackMail('KpopQuiz', 'received', 'https://x.test/a'))).toBe(true);
    expect(await sendTo('nobody', ackMail('KpopQuiz', 'received', 'x'))).toBe(false);
    expect(await sendAlert({ kind: 'p0', space_name: 'STAY', ref: 'x' }, 'https://kpopquiz.org', 'KpopQuiz')).toBe(2);
    expect(await sendDigestTo('u1', noticeLinkMail(1, notice.at, 'https://kpopquiz.org', 'KpopQuiz'))).toBe(true);
    expect(sent.map((s) => s.to)).toEqual(['fan@example.test', 'owner@example.test', 'mod@example.test', 'fan@example.test']);
  });
});

describe('texts', () => {
  it('the notice mail carries the parts and the UTC line but never the content of the message', () => {
    const m = noticeMail(notice, 'https://kpopquiz.org', 'KpopQuiz');
    expect(m.subject).toBe('You are muted in STAY space');
    expect(m.text).toContain('Rule R5: no fan wars.');
    expect(m.text).toContain('https://kpopquiz.org/community/notices/77');
    expect(m.text).toContain('Sent 23 Nov 2026, 18:40 UTC.');
    expect(m.text + m.html).not.toContain('secret words');
  });
  it('the link mail points to the notice page', () => {
    const m = noticeLinkMail(77, notice.at, 'https://kpopquiz.org', 'KpopQuiz');
    expect(m.text).toContain('/community/notices/77');
    expect(m.html).not.toContain('<img');
  });
  it('the digest has a one-click unsubscribe and no tracking pixel', () => {
    const m = digestMail({ user_id: 'u1', site_ids: ['kpop'], top_posts: [{ space_id: 1, post_id: 2, title: 'Best stage of the year' }], missed_replies: 2, events: [{ id: 1, title: 'Quiz night', starts_at: '2026-11-27T18:00:00.000Z' }] }, 'https://kpopquiz.org', 'KpopQuiz', 'https://kpopquiz.org/api/community/digest/unsubscribe?u=u1&t=abc');
    expect(m.headers['List-Unsubscribe']).toContain('unsubscribe?u=u1');
    expect(m.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(m.text).toContain('2 replies are waiting for you.');
    expect(m.html).not.toMatch(/<img|pixel|track/i);
  });
  it('the unsubscribe token is an HMAC of the account id', () => {
    const t = digestUnsubToken('u1', 'secret')!;
    expect(digestUnsubValid('u1', t, 'secret')).toBe(true);
    expect(digestUnsubValid('u2', t, 'secret')).toBe(false);
    expect(digestUnsubValid('u1', t, 'other')).toBe(false);
    expect(digestUnsubToken('u1', undefined)).toBeNull();
  });
  it('an alert names the place and the kind, never fan text', () => {
    const m = p0AlertMail({ kind: 'p0', space_name: 'STAY', ref: 'report:9' }, 'https://kpopquiz.org', 'KpopQuiz');
    expect(m.subject).toBe('P0 item in STAY on KpopQuiz');
    expect(m.text).toContain('/admin/community?tab=escalations');
  });
  it('no dash, ellipsis or emoji in any mail text', () => {
    const all = [ackMail('B', 'received', 'u'), ackMail('B', 'actioned', 'u'), ackMail('B', 'dismissed', 'u'), noticeMail(notice, 'https://x', 'B'), noticeLinkMail(1, notice.at, 'https://x', 'B'), p0AlertMail({ kind: 'raid', space_name: null, ref: 'r' }, 'https://x', 'B')];
    for (const m of all) expect(m.subject + m.text + m.html).not.toMatch(new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2026) + ']|\\p{Extended_Pictographic}', 'u'));
  });
});

describe('CM-1b MOD3: the notice pointer mail names the owner case', () => {
  it('says another moderator, or the site owner when the owner took the decision', () => {
    const m = noticeLinkMail(1, '2026-11-24T10:00:00.000Z', 'https://kpopquiz.org', 'KpopQuiz');
    expect(m.text).toContain('decided within 7 days by another moderator, or by the site owner when the owner took the decision');
    expect(m.html).toContain('or by the site owner when the owner took the decision');
  });
});
