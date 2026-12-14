import { describe, expect, it } from 'vitest';

import { ACTIVE_GOAL, MODS_GOAL, REQUEST_GOAL, VOTES_PER_FAN, reopenGoal } from './request-goals';

describe('request goals (plan 5.2)', () => {
  it('kpop 30 voters, anime 20, the hub Lounge 50; a fan has 3 votes; 2 moderators', () => {
    expect(REQUEST_GOAL).toEqual({ kpop: 30, anime: 20, hub: 50 });
    expect(VOTES_PER_FAN).toBe(3);
    expect(MODS_GOAL).toBe(2);
    expect(ACTIVE_GOAL.kpop).toBe(10);
    expect(ACTIVE_GOAL.anime).toBe(7);
  });
  it('a resting space reopens at 60 % of the vote goal (18 of 30)', () => {
    expect(reopenGoal('kpop')).toBe(18);
    expect(reopenGoal('anime')).toBe(12);
  });
});
