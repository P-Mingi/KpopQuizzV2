import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';

import { DutyToggle } from '@/components/community/cm/mod/duty-toggle';

import { DUTY_REFRESH_MS, startDutyLoop } from './duty-loop';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('the "I\'m on duty" refresh', () => {
  it('is every 5 minutes, and a moderator stays under the 15 minutes of the database', () => {
    expect(DUTY_REFRESH_MS).toBe(300_000);
    expect(DUTY_REFRESH_MS * 3).toBeLessThanOrEqual(15 * 60_000);
  });
  it('ticks once per 5 minutes while the page is open and stops when it closes', () => {
    const tick = vi.fn();
    const stop = startDutyLoop(tick);
    vi.advanceTimersByTime(DUTY_REFRESH_MS - 1);
    expect(tick).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(1);
    expect(tick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DUTY_REFRESH_MS * 2);
    expect(tick).toHaveBeenCalledTimes(3);
    stop();
    vi.advanceTimersByTime(DUTY_REFRESH_MS * 5);
    expect(tick).toHaveBeenCalledTimes(3);
  });
});

describe('the button as rendered first (server render and first paint)', () => {
  const api = { duty: async () => ({ ok: true as const, data: { staffed: false, last_seen_at: null } }), setDuty: async () => ({ ok: true as const, data: { staffed: true, last_seen_at: null } }) };
  it('is off, labelled, pressed false, and says nothing about the team before it knows', () => {
    const html = renderToString(createElement(DutyToggle, { api }));
    expect(html).toContain("I&#x27;m on duty");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('role="status"');
    expect(html).not.toMatch(/[\u2013\u2014\u2026]/u);
  });
});
