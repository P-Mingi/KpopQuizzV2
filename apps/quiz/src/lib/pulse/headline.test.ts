import { describe, expect, it } from 'vitest';

import { approved, carryApproval, emptyHeadline, headlineCandidates } from './headline';
import { citationText, leftOut, methodSentences } from './text';

import type { PulseSong } from './speed';

const song = (title: string, ms: number, rate: number, listens = 1273): PulseSong => ({ title, artist: 'A', groupSlug: null, ms, rate, listens });
const fast = song('BAD', 1687, 0.9, 1000);
const red = song('REDRED', 1790, 0.965);
const hard = song('Slow', 4000, 0.41, 250);

describe('headline candidates', () => {
  it('takes every number from the data and claims no speed for a song that is not first', () => {
    const c = headlineCandidates([fast, red], hard);
    expect(c.map((x) => x.text)).toEqual(['Players name BAD in 1.7 seconds', 'REDRED gets named right 96.5% of the time', 'Only 41.0% of answers name Slow']);
    expect(c[1]!.lead).toBe('96.5% of answers get the title right, over 1,273 listens in our blind test.');
    expect(c.filter((x) => x.kind === 'speed').map((x) => x.text).join()).not.toContain('REDRED');
    expect(c.map((x) => `${x.text} ${x.lead}`).join()).not.toMatch(/fastest|hardest|best|most/i);
  });

  it('writes nothing without figures', () => {
    expect(headlineCandidates([], null)).toEqual([]);
  });

  it('shows no title before approval', () => {
    expect(approved(emptyHeadline(headlineCandidates([fast], null)))).toBeNull();
    expect(approved(undefined)).toBeNull();
  });

  it('keeps the approval only when the same text comes out again', () => {
    const c = headlineCandidates([fast, red], null);
    const prev = { ...emptyHeadline(c), approvedId: c[0]!.id, approvedText: c[0]!.text, approvedAt: '2027-01-01T10:00:00Z' };
    const kept = carryApproval(prev, headlineCandidates([fast, red], null));
    expect(approved(kept)?.text).toBe('Players name BAD in 1.7 seconds');
    expect(kept.approvedAt).toBe('2027-01-01T10:00:00Z');
    const changed = carryApproval(prev, headlineCandidates([{ ...fast, ms: 1900 }, red], null));
    expect(approved(changed)).toBeNull();
    expect(changed.droppedText).toBe('Players name BAD in 1.7 seconds');
    expect(carryApproval(changed, headlineCandidates([red], null)).droppedText).toBe('Players name BAD in 1.7 seconds');
  });
});

describe('method and citation', () => {
  const m = { answers: 148649, from: '2026-12-01', to: '2026-12-24', minListens: 200, minVotes: 500, minDuels: 60 };

  it('states the count, the days and both sets of thresholds, and never what fans think', () => {
    const text = methodSentences(m).join(' ');
    expect(text).toContain('148,649 title answers in our blind test on kpopquiz.org, from 1 to 24 December 2026.');
    expect(text).toContain('200 listens or more');
    expect(text).toContain('500 valid votes or more');
    expect(text).toContain('60 duels or more');
    expect(text).toContain('most picked in our duels');
    expect(text).not.toMatch(/fans think/i);
    expect(text).not.toContain('left out');
    expect(leftOut({ ...m, minRate: 0.35, held: 0 })).toBe('Songs under 35% right answers are left out.');
    expect(leftOut({ ...m, minRate: 0.35, held: 1 })).toBe('Songs under 35% right answers, and 1 song held for a check of its clip, are left out.');
    expect(methodSentences({ ...m, minRate: 0.35, held: 2 })).toContain('Songs under 35% right answers, and 2 songs held for a check of their clip, are left out.');
    expect(citationText('December 2026', m)).toBe('Source: K-pop Pulse, December 2026, kpopquiz.org. Based on 148,649 blind test answers.');
  });
});
