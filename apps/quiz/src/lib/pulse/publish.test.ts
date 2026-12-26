import { describe, expect, it } from 'vitest';

import { emptyHeadline, headlineCandidates } from './headline';
import { overPrevious } from './publish';

import type { PulsePayload } from './compute';

const speed = [{ title: 'BAD', artist: 'ATEEZ', groupSlug: null, ms: 1700, rate: 0.9, listens: 300 }];
const payload = (generatedAt: string, plays = 10): PulsePayload => ({
  month: '2026-12', monthLabel: 'December 2026', windowStart: '', windowEnd: '', generatedAt, publishedAt: generatedAt,
  fandom: null, mostPlayed: [], duel: null, debate: null, community: { plays, quizzesCreated: 1, newFans: 2 }, recognition: null, citations: [],
  version: 2, speed, headline: emptyHeadline(headlineCandidates(speed, null)),
});

describe('overPrevious', () => {
  it('is unchanged when only the computation time moved, whatever the key order', () => {
    const stored = JSON.parse(JSON.stringify(payload('2027-01-01T06:00:00Z'))) as PulsePayload;
    const reordered = Object.fromEntries(Object.entries(stored).reverse()) as unknown as PulsePayload;
    expect(overPrevious(reordered, payload('2027-01-02T06:00:00Z')).changed).toBe(false);
  });

  it('keeps the first publication date and the approval on a real change', () => {
    const first = payload('2027-01-01T06:00:00Z');
    const c = first.headline!.candidates[0]!;
    first.headline = { ...first.headline!, approvedId: c.id, approvedText: c.text, approvedAt: 'x' };
    const r = overPrevious(first, payload('2027-01-02T06:00:00Z', 11));
    expect(r.changed).toBe(true);
    expect(r.payload.publishedAt).toBe('2027-01-01T06:00:00Z');
    expect(r.payload.headline?.approvedText).toBe(c.text);
  });

  it('replaces a report of the old format and publishes a first one', () => {
    expect(overPrevious(null, payload('a')).changed).toBe(true);
    const old = { ...payload('a'), version: undefined, speed: undefined, headline: undefined, publishedAt: undefined } as unknown as PulsePayload;
    const r = overPrevious(old, payload('b'));
    expect([r.changed, r.payload.publishedAt]).toEqual([true, 'a']);
  });
});
