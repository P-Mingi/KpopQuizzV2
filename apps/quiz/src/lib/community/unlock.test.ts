import { describe, expect, it } from 'vitest';

import { capacityLimit, hubLoungeReady, reopenGoal, unlockGates, UNLOCK } from './unlock';

import type { UnlockInput } from './unlock';

const good: UnlockInput = { site: 'kpop', voters: 30, activeVoters: 10, plays90: 1000, moderators: 2, openSpaces: 1, wap: 0 };
const gate = (i: UnlockInput, id: 'D' | 'T' | 'S' | 'C'): boolean => unlockGates(i).gates.find((g) => g.id === id)!.ok;

describe('unlock rule (plan 5.2), one test per threshold', () => {
  it('a space with every gate green is ready', () => {
    expect(unlockGates(good).ready).toBe(true);
  });
  it('D kpop: 30 voters and 10 active', () => {
    expect(gate({ ...good, voters: 29 }, 'D')).toBe(false);
    expect(gate({ ...good, activeVoters: 9 }, 'D')).toBe(false);
    expect(gate(good, 'D')).toBe(true);
  });
  it('D anime: 20 voters and 7 active', () => {
    const a: UnlockInput = { ...good, site: 'anime', voters: 20, activeVoters: 7, plays90: 300 };
    expect(gate(a, 'D')).toBe(true);
    expect(gate({ ...a, voters: 19 }, 'D')).toBe(false);
    expect(gate({ ...a, activeVoters: 6 }, 'D')).toBe(false);
  });
  it('T: 1,000 plays on kpop, 300 on anime', () => {
    expect(gate({ ...good, plays90: 999 }, 'T')).toBe(false);
    expect(gate({ ...good, site: 'anime', plays90: 300 }, 'T')).toBe(true);
    expect(gate({ ...good, site: 'anime', plays90: 299 }, 'T')).toBe(false);
  });
  it('S: 2 moderators, the owner not counted', () => {
    expect(gate({ ...good, moderators: 1 }, 'S')).toBe(false);
    expect(gate({ ...good, moderators: 2 }, 'S')).toBe(true);
  });
  it('C: open fandom spaces under 2 + floor(WAP / 25)', () => {
    expect(capacityLimit(0)).toBe(2);
    expect(capacityLimit(24)).toBe(2);
    expect(capacityLimit(25)).toBe(3);
    expect(capacityLimit(100)).toBe(6);
    expect(gate({ ...good, openSpaces: 1, wap: 0 }, 'C')).toBe(true);
    expect(gate({ ...good, openSpaces: 2, wap: 0 }, 'C')).toBe(false);
    expect(gate({ ...good, openSpaces: 2, wap: 25 }, 'C')).toBe(true);
  });
  it('one gate down is not ready, and the text carries the real number', () => {
    const r = unlockGates({ ...good, voters: 18 });
    expect(r.ready).toBe(false);
    expect(r.gates[0].text).toContain('Votes: 18 of 30');
  });
  it('windows of the plan', () => {
    expect(UNLOCK).toMatchObject({ votersWindowDays: 60, activeWindowDays: 14, playsWindowDays: 90 });
  });
});

describe('Bunnyverse Lounge and reopen goal', () => {
  it('opens when both site Lounges have WAP 40+ two weeks in a row, or 50 votes with 2 moderators', () => {
    expect(hubLoungeReady({ kpopLoungeWap: [40, 40], animeLoungeWap: [41, 60], hubVotes: 0, moderators: 0 })).toEqual({ ready: true, by: 'activity' });
    expect(hubLoungeReady({ kpopLoungeWap: [40, 39], animeLoungeWap: [41, 60], hubVotes: 0, moderators: 0 }).ready).toBe(false);
    expect(hubLoungeReady({ kpopLoungeWap: [0, 0], animeLoungeWap: [0, 0], hubVotes: 50, moderators: 2 })).toEqual({ ready: true, by: 'votes' });
    expect(hubLoungeReady({ kpopLoungeWap: [0, 0], animeLoungeWap: [0, 0], hubVotes: 50, moderators: 1 }).ready).toBe(false);
    expect(hubLoungeReady({ kpopLoungeWap: [0, 0], animeLoungeWap: [0, 0], hubVotes: 49, moderators: 2 }).ready).toBe(false);
  });
  it('the reopen goal is 60% of the vote threshold', () => {
    expect(reopenGoal('kpop')).toBe(18);
    expect(reopenGoal('anime')).toBe(12);
  });
});
