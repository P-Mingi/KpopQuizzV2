import { describe, expect, it } from 'vitest';

import { buildPulseDiscordMessage, buildRedditDraft } from './announce';
import { emptyHeadline, headlineCandidates } from './headline';

import type { PulsePayload } from './compute';

const long = 'A very long song title that goes on and on and on for ever '.repeat(3);
const speed = Array.from({ length: 8 }, (_, i) => ({ title: `${i} ${long}`, artist: long, groupSlug: null, ms: 1700 + i, rate: 0.9, listens: 300 }));
const picks = Array.from({ length: 8 }, (_, i) => ({ group: long, groupSlug: 'x', title: `${i} ${long}`, share: 0.7, duels: 70, wins: 49, votes: 600 }));

const payload: PulsePayload = {
  month: '2026-12', monthLabel: 'December 2026', windowStart: '2026-12-01T00:00:00.000Z', windowEnd: '2027-01-01T00:00:00.000Z', generatedAt: '2027-01-01T06:00:00.000Z',
  fandom: { name: 'BTS', slug: 'bts', plays: 10, sentence: 's' }, mostPlayed: [], duel: { prompt: 'p', winner: 'w', votes: 30, sentence: 's' }, debate: null,
  community: { plays: 10, quizzesCreated: 1, newFans: 2 }, recognition: null, citations: [],
  version: 2, speed, picks, hard: null,
  method: { answers: 1400, from: '2026-12-01', to: '2026-12-31', minListens: 200, minVotes: 500, minDuels: 60 },
  headline: emptyHeadline(headlineCandidates(speed, null)),
};

describe('the version 2 announcement', () => {
  it('fits in one Discord message with the longest titles, without the old wording', () => {
    const m = buildPulseDiscordMessage(payload);
    expect(m.content.length).toBeLessThanOrEqual(2000);
    const all = JSON.stringify([m, buildRedditDraft(payload)]);
    expect(all).not.toMatch(/led with|led the month|Fandom of the month|fans think|Duel verdict/i);
    expect(all).toContain('Most picked in our duels');
    expect(all).toContain('Songs named fastest in our blind test');
    expect(all).not.toContain('...');
    expect(all).not.toContain('\u2026');
  });

  it('carries the headline only once approved', () => {
    expect(buildRedditDraft(payload).title).toBe('K-pop Pulse, December 2026');
    const c = payload.headline!.candidates[0]!;
    const approvedPayload = { ...payload, headline: { ...payload.headline!, approvedId: c.id, approvedText: c.text } };
    expect(buildRedditDraft(approvedPayload).title).toBe(c.text);
  });
});

describe('catalog text in the announcement', () => {
  it('cannot open a spoiler block or a masked link', () => {
    const odd = [{ title: '||Hidden|| [Click](https://e.test)', artist: '*Star*', groupSlug: null, ms: 1500, rate: 0.9, listens: 300 }];
    const p = { ...payload, speed: odd, picks: [], headline: emptyHeadline(headlineCandidates(odd, null)) };
    const m = buildPulseDiscordMessage(p);
    const draft = buildRedditDraft(p).body;
    const bare = (s: string, re: RegExp): number => (s.match(re) ?? []).length;
    // The Discord post wraps the Reddit draft in one spoiler block on purpose: exactly one opening and one closing bar pair.
    expect(bare(m.content, /(?<!\\)\|\|/g)).toBe(2);
    expect(bare(draft + JSON.stringify(m.embeds), /(?<!\\)\|\|/g)).toBe(0);
    expect(bare(m.content + draft, /(?<!\\)\]\(/g)).toBe(0);
    expect(draft).toContain('\\|\\|Hidden');
  });
});

describe('an approved headline in the announcement', () => {
  it('is escaped too, so it cannot break the spoiler block', () => {
    const odd = [{ title: '||Hidden|| [Click](https://e.test)', artist: 'X', groupSlug: null, ms: 1500, rate: 0.9, listens: 300 }];
    const h = emptyHeadline(headlineCandidates(odd, null));
    const c = h.candidates[0]!;
    const p = { ...payload, speed: odd, picks: [], headline: { ...h, approvedId: c.id, approvedText: c.text } };
    const m = buildPulseDiscordMessage(p);
    const bare = (s: string, re: RegExp): number => (s.match(re) ?? []).length;
    expect(bare(m.content, /(?<!\\)\|\|/g)).toBe(2);
    expect(bare(buildRedditDraft(p).title + JSON.stringify(m.embeds), /(?<!\\)\|\|/g)).toBe(0);
  });
});
