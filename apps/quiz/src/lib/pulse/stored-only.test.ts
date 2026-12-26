import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PulseReportV2 } from '@/components/pulse/report-v2';
import { PulseReportView } from '@/components/pulse/report-view';

import { buildPulseDiscordMessage, buildRedditDraft } from './announce';
import { pulseDatasetBase, pulseTitle } from './dataset-ld';
import { emptyHeadline, headlineCandidates } from './headline';

import type { PulsePayload } from './compute';

const speed = [{ title: 'BAD', artist: 'ATEEZ', groupSlug: 'ateez', ms: 1690, rate: 0.9, listens: 300 }];
const before: PulsePayload = {
  month: '2026-12', monthLabel: 'December 2026', windowStart: '2026-12-01T00:00:00.000Z', windowEnd: '2027-01-01T00:00:00.000Z', generatedAt: '2027-01-01T06:00:00.000Z',
  fandom: { name: 'BTS', slug: 'bts', plays: 10, sentence: 's' }, mostPlayed: [], duel: null, debate: null,
  community: { plays: 10, quizzesCreated: 1, newFans: 2 }, recognition: null, citations: [],
  version: 2, speed, hard: null, picks: [], headline: emptyHeadline(headlineCandidates(speed, null)),
  method: { answers: 300, from: '2026-12-01', to: '2026-12-31', minListens: 200, minVotes: 500, minDuels: 60 },
};
const after: PulsePayload = {
  ...before,
  fandoms: [{ rank: 1, name: 'Stored group', slug: 'stored', plays: 9, previousRank: null }],
  quizzes: [{ rank: 1, title: '||Stored title|| <script>', slug: 'stored-quiz', group: 'Stored group', groupSlug: 'stored', plays: 9 }],
  totals: { quizPlays: 987654, groupPlays: 87654 },
};

/** Everything public made from a payload today. */
const published = (p: PulsePayload): string => JSON.stringify([
  renderToStaticMarkup(createElement(PulseReportV2, { payload: p })),
  renderToStaticMarkup(createElement(PulseReportView, { payload: p })),
  pulseTitle(p), pulseDatasetBase(p), buildPulseDiscordMessage(p), buildRedditDraft(p),
]);

describe('the stored Fandoms and Quizzes figures', () => {
  it('change nothing on the page, in the metadata, or in the Discord and Reddit text', () => {
    expect(published(after)).toBe(published(before));
  });
});
