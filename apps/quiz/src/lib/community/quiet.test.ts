import { describe, expect, it } from 'vitest';

import { isQuietWindow, QUIET, quietState, QUIET_SUGGESTIONS, REST_BANNER } from './quiet';

describe('quiet and rest (plan 5.3)', () => {
  it('a 28-day window is quiet under 40 items or under 6 posters', () => {
    expect(QUIET.windowDays).toBe(28);
    expect(isQuietWindow(39, 20)).toBe(true);
    expect(isQuietWindow(40, 6)).toBe(false);
    expect(isQuietWindow(500, 5)).toBe(true);
    expect(isQuietWindow(40, 5)).toBe(true);
  });
  it('one window notifies the space admins, two propose a rest to the owner', () => {
    expect(quietState(0)).toBe('active');
    expect(quietState(1)).toBe('quiet');
    expect(quietState(2)).toBe('rest_proposal');
  });
  it('three suggestions, a banner with the group name', () => {
    expect(QUIET_SUGGESTIONS).toHaveLength(3);
    expect(REST_BANNER('Stray Kids')).toBe('This space is resting. Talk about Stray Kids in the K-pop Lounge.');
  });
});
