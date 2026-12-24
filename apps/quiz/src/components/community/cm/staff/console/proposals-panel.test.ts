// CM-7: the console section "Requests for a new space" rendered with fixtures: the fields, the two buttons, the closed list of reasons, no age anywhere.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DECLINE_REASONS, ProposalsPanel } from './proposals-panel';

const P = { id: 4, name: 'ILLIT', why: 'The newest group of the season', rules: ['Be kind', 'No spoilers'], flagged: false, status: 'pending' as const, decline_code: null, author: 'mira_reads', known: true, created_at: '2026-12-21T10:00:00Z' };

describe('ProposalsPanel', () => {
  it('lists a pending request with its text, rules, author and the Approve and Decline buttons', () => {
    const out = renderToStaticMarkup(h(ProposalsPanel, { initial: { kpop: [P, { ...P, id: 5, name: 'Ticket swap', known: false, flagged: true }], anime: [] } }));
    for (const t of ['Requests for a new space', 'ILLIT', 'The newest group of the season', 'Be kind', 'No spoilers', '@mira_reads', 'One of our groups', 'Custom name', 'The filter held a text', 'Approve', 'Decline', '2 waiting', 'No request waiting.']) expect(out).toContain(t);
    expect(out).toContain('id="space-requests"');
  });
  it('an empty queue says so on both sites', () => {
    const out = renderToStaticMarkup(h(ProposalsPanel, { initial: { kpop: [], anime: [] } }));
    expect(out.match(/No request waiting\./g)?.length).toBe(2);
  });
  it('a site whose read failed shows an error line, never "No request waiting."', () => {
    const out = renderToStaticMarkup(h(ProposalsPanel, { initial: { kpop: [P], anime: [], errors: { anime: 'You are offline.' } } }));
    expect(out).toContain('OtakuQuiz requests could not be read. You are offline.');
    expect(out.match(/No request waiting\./g)).toBeNull();
    const both = renderToStaticMarkup(h(ProposalsPanel, { initial: { kpop: [], anime: [], errors: { kpop: 'x' } } }));
    expect(both.match(/No request waiting\./g)?.length).toBe(1);
    expect(both).toContain('requests could not be read. x');
  });
  it('the reasons are the six codes of the SQL, no age word, no dash', () => {
    expect(DECLINE_REASONS.map((r) => r.code)).toEqual(['not_allowed', 'about_one_person', 'meetups', 'not_busy_yet', 'duplicate', 'other']);
    const out = renderToStaticMarkup(h(ProposalsPanel, { initial: { kpop: [P], anime: [] } })) + DECLINE_REASONS.map((r) => r.label).join(' ');
    expect(out).not.toMatch(/\b(adults?|minors?|under 18|18\+|teens?|age|born)\b/i);
    expect(out).not.toMatch(/[\u2013\u2014\u2026]/);
  });
});
