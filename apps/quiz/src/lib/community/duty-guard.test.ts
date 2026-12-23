import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDutySender, DUTY_HIDDEN_MAX_MS, DUTY_REFRESH_MS, DUTY_SESSION_MS, dutyStartExpired, restoreDutyStart, startDutyLoop } from './duty-loop';

// CM-2b (kq-security M3 and L1): a forgotten tab must not keep the network "staffed", and an "off" click is never dropped.
const MIN = 60_000;
let clock = 0;
let hidden = false;
const now = (): number => clock;
const advance = (ms: number): void => { clock += ms; vi.advanceTimersByTime(ms); };

beforeEach(() => { vi.useFakeTimers(); clock = 1_000_000; hidden = false; });
afterEach(() => { vi.useRealTimers(); });

describe('no refresh while the tab is hidden (M3a)', () => {
  it('skips the ticks while hidden and resumes when the tab is visible again within 10 minutes', () => {
    const tick = vi.fn();
    const stop = startDutyLoop(tick, DUTY_REFRESH_MS, { now, isHidden: () => hidden });
    hidden = true; stop.visibilityChanged();
    advance(DUTY_REFRESH_MS);
    expect(tick).not.toHaveBeenCalled();
    hidden = false; stop.visibilityChanged();
    advance(DUTY_REFRESH_MS);
    expect(tick).toHaveBeenCalledTimes(1);
    stop();
  });
  it('ends the duty once the tab has been hidden for more than 10 minutes, with no refresh', () => {
    const tick = vi.fn(); const onEnd = vi.fn();
    const stop = startDutyLoop(tick, DUTY_REFRESH_MS, { now, isHidden: () => hidden, onEnd });
    hidden = true; stop.visibilityChanged();
    advance(DUTY_REFRESH_MS * 2);
    expect(onEnd).not.toHaveBeenCalled();
    advance(DUTY_REFRESH_MS);
    expect(onEnd).toHaveBeenCalledWith('hidden');
    expect(tick).not.toHaveBeenCalled();
    hidden = false;
    advance(DUTY_REFRESH_MS * 4);
    expect(tick).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('ends on the return of the tab when it was hidden for more than 10 minutes (frozen timers), without a refresh', () => {
    const tick = vi.fn(); const onEnd = vi.fn();
    const stop = startDutyLoop(tick, DUTY_REFRESH_MS, { now, isHidden: () => hidden, onEnd });
    hidden = true; stop.visibilityChanged();
    clock += DUTY_HIDDEN_MAX_MS + 1; // the timers did not run
    hidden = false; stop.visibilityChanged();
    expect(onEnd).toHaveBeenCalledWith('hidden');
    advance(DUTY_REFRESH_MS * 2);
    expect(tick).not.toHaveBeenCalled();
  });
  it('a visible tab keeps refreshing every 5 minutes', () => {
    const tick = vi.fn();
    startDutyLoop(tick, DUTY_REFRESH_MS, { now, isHidden: () => false });
    advance(DUTY_REFRESH_MS * 3);
    expect(tick).toHaveBeenCalledTimes(3);
  });
});

describe('a duty session lasts 2 hours from the last click on (M3b)', () => {
  it('refreshes until 2 hours, then ends once with "session" and stops refreshing', () => {
    const tick = vi.fn(); const onEnd = vi.fn();
    startDutyLoop(tick, DUTY_REFRESH_MS, { now, startedAt: clock, onEnd });
    advance(DUTY_SESSION_MS - MIN);
    expect(onEnd).not.toHaveBeenCalled();
    const before = tick.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    advance(DUTY_REFRESH_MS);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith('session');
    advance(DUTY_SESSION_MS);
    expect(tick.mock.calls.length).toBe(before);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('counts from startedAt, not from the start of the loop (a restored session is shorter)', () => {
    const onEnd = vi.fn();
    startDutyLoop(vi.fn(), DUTY_REFRESH_MS, { now, startedAt: clock - (DUTY_SESSION_MS - 6 * MIN), onEnd });
    advance(DUTY_REFRESH_MS);
    expect(onEnd).not.toHaveBeenCalled();
    advance(DUTY_REFRESH_MS);
    expect(onEnd).toHaveBeenCalledWith('session');
  });
});

describe('a reload restores "on" only for a recent click (M3c)', () => {
  const t = 10 * DUTY_SESSION_MS;
  it('restores a click under 2 hours old and gives its time', () => {
    expect(restoreDutyStart(String(t - MIN), t)).toBe(t - MIN);
    expect(restoreDutyStart(String(t - DUTY_SESSION_MS + 1), t)).toBe(t - DUTY_SESSION_MS + 1);
  });
  it('shows off for a click of 2 hours or more, a future time, the old "1", garbage or nothing', () => {
    expect(restoreDutyStart(String(t - DUTY_SESSION_MS), t)).toBeNull();
    expect(restoreDutyStart(String(t + MIN), t)).toBeNull();
    expect(restoreDutyStart('1', t)).toBeNull();
    expect(restoreDutyStart('abc', t)).toBeNull();
    expect(restoreDutyStart('-5', t)).toBeNull();
    expect(restoreDutyStart(null, t)).toBeNull();
  });
  it('says "expired" only when something old was stored', () => {
    expect(dutyStartExpired(String(t - DUTY_SESSION_MS), t)).toBe(true);
    expect(dutyStartExpired(String(t - MIN), t)).toBe(false);
    expect(dutyStartExpired(null, t)).toBe(false);
  });
});

describe('an off click always goes out (L1)', () => {
  const deferred = (): { promise: Promise<boolean>; resolve: (v: boolean) => void } => {
    let resolve!: (v: boolean) => void;
    const promise = new Promise<boolean>((r) => { resolve = r; });
    return { promise, resolve };
  };
  beforeEach(() => { vi.useRealTimers(); });
  it('queues "off" behind a refresh in flight and sends it after', async () => {
    const calls: boolean[] = []; const gates: Array<ReturnType<typeof deferred>> = [];
    const sender = createDutySender((v: boolean) => { calls.push(v); const g = deferred(); gates.push(g); return g.promise; }, () => undefined);
    sender.refresh();
    sender.intent(false);
    expect(calls).toEqual([true]);
    gates[0]!.resolve(true);
    await vi.waitFor(() => { expect(calls).toEqual([true, false]); });
  });
  it('drops a refresh while a call is in flight, but not a click', async () => {
    const calls: boolean[] = []; const gates: Array<ReturnType<typeof deferred>> = [];
    const sender = createDutySender((v: boolean) => { calls.push(v); const g = deferred(); gates.push(g); return g.promise; }, () => undefined);
    sender.intent(true);
    sender.refresh();
    expect(calls).toEqual([true]);
    gates[0]!.resolve(true);
    await Promise.resolve(); await Promise.resolve();
    expect(calls).toEqual([true]);
  });
  it('the last click wins when several are queued', async () => {
    const calls: boolean[] = []; const gates: Array<ReturnType<typeof deferred>> = [];
    const sender = createDutySender((v: boolean) => { calls.push(v); const g = deferred(); gates.push(g); return g.promise; }, () => undefined);
    sender.intent(true);
    sender.intent(false);
    sender.intent(true);
    sender.intent(false);
    gates[0]!.resolve(true);
    await vi.waitFor(() => { expect(calls).toEqual([true, false]); });
  });
  it('still sends the queued click when the call in flight fails', async () => {
    const calls: boolean[] = [];
    const sender = createDutySender(async (v: boolean) => { calls.push(v); if (calls.length === 1) throw new Error('network'); return true; }, () => undefined);
    sender.intent(true);
    sender.intent(false);
    await vi.waitFor(() => { expect(calls).toEqual([true, false]); });
  });
});
