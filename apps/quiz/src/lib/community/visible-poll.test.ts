// CM-1b CMB10: the poll of the moderation queue sleeps while the tab is hidden.
import { describe, expect, it, vi } from 'vitest';

import { pollWhileVisible } from './visible-poll';

describe('pollWhileVisible', () => {
  it('runs on every tick while visible, never while hidden, and once when the tab comes back', () => {
    vi.useFakeTimers();
    const listeners = new Set<() => void>();
    const doc = {
      visibilityState: 'visible',
      addEventListener: (_t: 'visibilitychange', fn: () => void) => void listeners.add(fn),
      removeEventListener: (_t: 'visibilitychange', fn: () => void) => void listeners.delete(fn),
    };
    const timers = { setInterval: (fn: () => void, ms: number) => window_setInterval(fn, ms), clearInterval: (id: number) => clearInterval(id) };
    const run = vi.fn();
    const stop = pollWhileVisible(run, 60000, doc, timers);
    vi.advanceTimersByTime(60000);
    expect(run).toHaveBeenCalledTimes(1);
    doc.visibilityState = 'hidden';
    listeners.forEach((fn) => fn()); // the tab going to the background asks for nothing
    vi.advanceTimersByTime(60000 * 5);
    expect(run).toHaveBeenCalledTimes(1);
    doc.visibilityState = 'visible';
    listeners.forEach((fn) => fn());
    expect(run).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60000);
    expect(run).toHaveBeenCalledTimes(3);
    stop();
    expect(listeners.size).toBe(0);
    vi.advanceTimersByTime(60000 * 3);
    expect(run).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });
});

const window_setInterval = (fn: () => void, ms: number): number => setInterval(fn, ms) as unknown as number;
