import { describe, expect, it } from 'vitest';

import { buildStatement, bellLine, durationWords, formatUtc, statementText, titleOf, whatLine } from './notices';

import type { CmNotice } from '../contract.types';
import type { ModAction } from '../types';

const base = (what: CmNotice['what'], over: Partial<CmNotice> = {}): CmNotice => ({
  id: 123, at: '2026-11-23T18:40:00.000Z', site_id: 'kpop', space: { id: 2, slug: 'stray-kids', name: 'STAY' }, channel: { id: 5, slug: 'general' }, what,
  rule: 'R2', reason: 'Your message said that a member was dating someone.', how: 'moderator',
  content: { kind: 'message', text: "[a message about a member's private life]", gif: null },
  appeal: { state: 'open', can_appeal: true, until: '2027-05-23T18:40:00.000Z', appeal_id: null, sent_at: null, decided_at: null, note: null },
  active_until: null, lifted: false, automated: false, ...over,
});
const act = (action: ModAction, duration_s: number | null = null, ends: string | null = null): CmNotice['what'][number] => ({ action, duration_s, ends_at: ends });

describe('the six parts of the statement of reasons (DSA art. 17(3)), one test per restricting action', () => {
  const six = (n: CmNotice): string[] => buildStatement(n).parts.map((p) => p.key);
  const ORDER = ['what', 'why', 'facts', 'how', 'content', 'options'];

  const cases: Array<[ModAction, CmNotice['what'], string, string]> = [
    ['hide', [act('hide')], 'We removed your message in #general of STAY space.', 'Removed.'],
    ['delete', [act('delete')], 'We removed your message in #general of STAY space.', 'Removed. The text will be deleted after the 6 months of the appeal window, or once an open appeal is decided.'],
    ['warn', [act('warn')], 'You received a warning in STAY space.', 'This is a warning. Nothing else changes.'],
    ['mute', [act('mute', 86400, '2026-11-24T18:40:00.000Z')], 'You are muted in STAY space.', 'You are muted in STAY space for 24 hours, until 24 Nov 2026, 18:40 UTC.'],
    ['ban', [act('ban', 604800, '2026-11-30T18:40:00.000Z')], 'You cannot take part in STAY space.', 'You cannot take part in STAY space for 7 days, until 30 Nov 2026, 18:40 UTC.'],
    ['community_mute', [act('community_mute', 604800, '2026-11-30T18:40:00.000Z')], 'You are muted in the community.', 'You are muted in every space of the community for 7 days, until 30 Nov 2026, 18:40 UTC.'],
    ['community_ban', [act('community_ban', null)], 'Your community access is suspended.', 'You cannot take part in the community any more. This ban has no end date.'],
    ['age_hold', [act('age_hold')], 'Your access is paused.', 'We paused your access to the community while we check your age.'],
    ['gif_block', [act('gif_block')], 'We removed a GIF from your message in #general of STAY space.', 'The GIF was removed.'],
  ];
  for (const [action, what, title, line] of cases) {
    it(`${action}: six parts, the title and the first line`, () => {
      const n = base(what);
      const s = buildStatement(n);
      expect(six(n)).toEqual(ORDER);
      expect(s.title).toBe(title);
      expect(s.parts[0].lines[0]).toBe(line);
      expect(s.parts[1].lines).toEqual(['Rule R2: talk about the work, not the private life.']);
      expect(s.parts[2].lines).toEqual([n.reason]);
      expect(s.parts[3].lines).toEqual(['A moderator decided.']);
      expect(s.parts[5].lines).toContain('You can also go to court in your country.');
      expect(statementText(s)).not.toMatch(new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2026) + ']'));
    });
  }

  it('a bundle of hide and mute reads as one decision', () => {
    const n = base([act('hide'), act('mute', 86400, '2026-11-24T18:40:00.000Z')]);
    const s = buildStatement(n);
    expect(s.title).toBe('We removed your message in #general of STAY space.');
    expect(s.parts[0].lines).toEqual(['Removed.', 'You are muted in STAY space for 24 hours, until 24 Nov 2026, 18:40 UTC.']);
  });
  it('a GIF block that touched several items', () => {
    expect(titleOf(base([act('gif_block')]), 3)).toBe('We removed a GIF from 3 of your messages and comments.');
  });
  it('posts and comments', () => {
    expect(titleOf(base([act('hide')], { content: { kind: 'post', text: null, gif: null, title: 'T' }, channel: null }))).toBe('We removed your post in STAY space.');
    expect(titleOf(base([act('hide')], { content: { kind: 'comment', text: 'x', gif: null }, channel: null }))).toBe('We removed your comment on a post in STAY space.');
  });
  it('the three ways of deciding', () => {
    expect(buildStatement(base([act('hide')], { how: 'filter_then_moderator' })).parts[3].lines[0]).toBe('Our filter held it, then a moderator decided.');
    expect(buildStatement(base([act('hide')], { how: 'auto_reports', automated: true })).parts[3].lines[0]).toBe('Hidden automatically after 3 reports, waiting for a moderator.');
  });
  it('the rule line: the law, a space rule, or none', () => {
    expect(buildStatement(base([act('hide')], { rule: 'LAW' })).parts[1].lines[0]).toBe('The law: this content was illegal.');
    expect(buildStatement(base([act('hide')], { rule: 'S1' })).parts[1].lines[0]).toBe('Space rule S1.');
    expect(buildStatement(base([act('hide')], { rule: null })).parts[1].lines[0]).toBe('No rule is attached to this decision.');
  });
  it('the options follow the appeal: open, sent, upheld, reversed, expired', () => {
    const o = (state: CmNotice['appeal']['state'], extra: Partial<CmNotice['appeal']> = {}, n: Partial<CmNotice> = {}): string => buildStatement(base([act('hide')], { appeal: { ...base([]).appeal, state, ...extra }, ...n })).parts[5].lines.join(' | ');
    expect(o('open')).toContain('Appeal within 6 months, until 23 May 2027.');
    expect(o('sent', { sent_at: '2026-11-23T19:00:00.000Z' })).toContain('Appeal sent on 23 Nov 2026.');
    expect(o('upheld', { note: 'The rumour was clear.' }, { active_until: '2026-11-24T18:40:00.000Z' })).toContain('We kept the decision.');
    expect(o('reversed')).toContain('We reversed the decision.');
    expect(o('expired')).toContain('The appeal window closed on 23 May 2027.');
  });
  it('the content part carries the retention line, a wiped one says so', () => {
    expect(buildStatement(base([act('hide')])).parts[4].lines).toContain('Visible only to you. Kept 6 months for your appeal, then wiped. While an appeal is open, the text stays until it is decided.');
    const gone = base([act('hide')], { content: null });
    expect(buildStatement({ ...gone, appeal: { ...gone.appeal, state: 'expired' } }).parts[4].lines).toEqual(['The content was wiped after the appeal window.']);
  });
  it('a notice with no content and an open appeal (a warning, a day old) never says the text was wiped (fidelity review 25)', () => {
    const lines = buildStatement(base([act('warn')], { content: null })).parts[4].lines;
    expect(lines).toEqual(['There is no content attached to this notice.']);
    expect(lines.join(' ')).not.toContain('wiped');
  });
  it('a GIF is shown as data: the alt text and "GIF removed", never a URL', () => {
    const n = base([act('gif_block')], { content: { kind: 'gif', text: null, gif: { removed: true, p: 'klipy', id: 'abc' } } });
    expect(buildStatement(n).parts[4].lines[0]).toBe('GIF removed');
  });
});

describe('small helpers', () => {
  it('formats times in UTC and durations in words', () => {
    expect(formatUtc('2026-11-24T18:40:00.000Z')).toBe('24 Nov 2026, 18:40 UTC');
    expect([durationWords(3600), durationWords(86400), durationWords(604800), durationWords(2592000), durationWords(null)]).toEqual(['1 hour', '24 hours', '7 days', '30 days', 'permanently']);
  });
  it('an action with no notice has no line', () => {
    expect(whatLine(act('restore'), base([]))).toBeNull();
  });
  it('the bell line', () => {
    expect(bellLine(base([act('hide')]))).toBe('A moderator removed your message. See why.');
    expect(bellLine(base([act('warn')]))).toBe('You received a warning. See why.');
  });
});

describe('CM-1b MOD3: an appeal against a decision of the site owner', () => {
  const lines = (n: CmNotice): string => statementText(buildStatement(n));
  it('says the owner reviews it again, at every stage, and keeps the moderator text otherwise', () => {
    const ap = (state: CmNotice['appeal']['state'], owner: boolean): CmNotice => base([act('hide')], { appeal: { state, can_appeal: state === 'open', until: '2027-05-23T18:40:00.000Z', appeal_id: null, sent_at: '2026-11-24T10:00:00.000Z', decided_at: null, note: null, owner_decision: owner } });
    expect(lines(ap('open', true))).toContain('The site owner took this decision. The owner reviews your appeal again, within 7 days. One appeal per notice.');
    expect(lines(ap('open', true))).not.toContain('Another moderator');
    expect(lines(ap('sent', true))).toContain('The site owner took this decision. The owner will review it again within 7 days.');
    expect(lines(ap('upheld', true))).toContain('The site owner reviewed your appeal again.');
    expect(lines(ap('reversed', true))).toContain('The site owner reviewed your appeal again. We reversed the decision.');
    expect(lines(ap('open', false))).toContain('Another moderator reviews it within 7 days. One appeal per notice.');
    expect(lines(ap('upheld', false))).toContain('Your appeal was reviewed by another moderator.');
  });
});
