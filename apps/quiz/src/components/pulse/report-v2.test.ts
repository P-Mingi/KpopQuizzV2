import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { pulseDatasetBase, pulseTitle } from '@/lib/pulse/dataset-ld';
import { TITLE_MAX, TITLE_SUFFIX, emptyHeadline, headlineCandidates } from '@/lib/pulse/headline';

import { PulseReportV2 } from './report-v2';
import { PulseReportView } from './report-view';

import type { PulsePayload } from '@/lib/pulse/compute';

const old: PulsePayload = {
  month: '2026-11', monthLabel: 'November 2026', windowStart: '2026-11-01T00:00:00.000Z', windowEnd: '2026-12-01T00:00:00.000Z', generatedAt: '2026-12-01T06:00:00.000Z',
  fandom: { name: 'BTS', slug: 'bts', plays: 10, sentence: 's' }, mostPlayed: [], duel: null, debate: null,
  community: { plays: 10, quizzesCreated: 1, newFans: 2 }, recognition: null, citations: [],
};
const speed = [
  { title: 'BAD', artist: 'ATEEZ', groupSlug: 'ateez', ms: 1687, rate: 0.9, listens: 1000 },
  { title: 'REDRED', artist: 'Cortis', groupSlug: null, ms: 1790, rate: 0.965, listens: 1273 },
];
const v2: PulsePayload = {
  ...old, month: '2026-12', monthLabel: 'December 2026', version: 2, speed, hard: speed[0]!,
  picks: [{ group: 'BTS', groupSlug: 'bts', title: 'Butter', share: 0.71, duels: 100, wins: 71, votes: 900 }],
  method: { answers: 148649, from: '2026-12-01', to: '2026-12-24', minListens: 200, minVotes: 500, minDuels: 60 },
  headline: emptyHeadline(headlineCandidates(speed, speed[0]!)),
};
const html = (p: PulsePayload): string => renderToStaticMarkup(createElement(PulseReportV2, { payload: p }));

describe('the version 2 report', () => {
  it('shows both rankings as tables, the method and the source, and no embed button', () => {
    const out = html(v2);
    expect(out.match(/<table/g)).toHaveLength(2);
    expect(out).toContain('1.69 s');
    expect(out).toContain('71%');
    expect(out).toContain('How we count');
    expect(out).toContain('148,649 title answers in our blind test');
    expect(out).toContain('Copy the citation');
    expect(out).toContain('Get the chart');
    expect(out).not.toMatch(/embed|add the chart|<img|<canvas|fans think/i);
    expect(out.match(/<h1/g)).toHaveLength(1);
  });

  it('keeps a neutral title until one is approved, then uses it in the H1, title and dataset', () => {
    expect(html(v2)).toContain('K-pop Pulse: December 2026</h1>');
    expect(html(v2)).not.toContain('Players name BAD');
    expect(pulseTitle(v2)).toBe('K-pop Pulse: December 2026');
    const c = v2.headline!.candidates[0]!;
    const approved = { ...v2, headline: { ...v2.headline!, approvedId: c.id, approvedText: c.text } };
    expect(html(approved)).toContain(`${c.text}</h1>`);
    expect(pulseTitle(approved)).toBe(c.text);
    expect(pulseDatasetBase(approved).description).toContain(c.text);
    for (const p of [v2, approved]) expect(pulseDatasetBase(p).description.length).toBeLessThanOrEqual(160);
  });

  it('links a group by its own name when its hub is live, and says what is left out', () => {
    const hubs = new Map([['bts', { href: '/bts-quiz', name: 'BTS' }], ['ateez', { href: '/ateez-quiz', name: 'ATEEZ' }]]);
    const held = { ...v2, method: { ...v2.method!, minRate: 0.35, held: 2 } };
    const out = renderToStaticMarkup(createElement(PulseReportV2, { payload: held, hubs }));
    expect(out.match(/<a href="\/bts-quiz">BTS<\/a>/g)).toHaveLength(1);
    expect(out).toContain('<a href="/bts-quiz">Play the BTS quiz</a>');
    expect(out).toContain('<a href="/ateez-quiz">Play the ATEEZ quiz</a>');
    expect(out).toContain('Songs under 35% right answers, and 2 songs held for a check of their clip, are left out.');
    expect(out).toContain('The songs players name fastest');
    expect(out).toContain('The song most picked in our duels, group by group');
    expect(out).not.toContain('Cortis</a>');
    expect(html(v2)).not.toMatch(/-quiz"|Play the/);
  });

  it('keeps the description between 120 and 160 characters for any month and approvable headline', () => {
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    for (const month of months) {
      const monthLabel = `${month} 2027`;
      expect(pulseDatasetBase({ ...v2, monthLabel }).description.length, monthLabel).toSatisfy((n: number) => n >= 120 && n <= 160);
      for (let len = 20; len <= TITLE_MAX - TITLE_SUFFIX.length; len += 1) {
        const text = 'x'.repeat(len);
        const headline = { ...v2.headline!, candidates: [{ id: 'a', kind: 'rate' as const, text, lead: '' }], approvedId: 'a', approvedText: text };
        const d = pulseDatasetBase({ ...v2, monthLabel, headline }).description;
        expect(d.length >= 120 && d.length <= 160, `${monthLabel} ${len}: ${d.length}`).toBe(true);
        expect(d).toContain(text);
      }
    }
  });

  it('leaves a report of the old format to the old view, which still renders', () => {
    expect(renderToStaticMarkup(createElement(PulseReportView, { payload: old }))).toContain('BTS');
    expect(pulseTitle(old)).toBe('K-pop Pulse: November 2026');
  });
});
