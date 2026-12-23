// CM-2 (D5): the 5 minute refresh of "I'm on duty" while the console page is open. The database counts a moderator as present for 15 minutes after the
// last sign, so three missed refreshes in a row still keep the state; closing the page lets it run out by itself. Plain functions: tests drive them with fake
// timers and an injected clock and visibility.
//
// CM-2b (kq-security M3, L1): coverage is network-wide, so a forgotten tab must not keep it "staffed" for ever.
//  - no refresh while the tab is hidden, and the duty ends once the tab has been hidden for more than 10 minutes;
//  - a duty session lasts 2 hours from the last click "on", then it ends and asks for a new click;
//  - a reload restores "on" only while the last click is under 2 hours old;
//  - an "off" click always goes out: it waits for the call in flight, and the last click wins.

/** The page tells the database again this often. */
export const DUTY_REFRESH_MS = 5 * 60 * 1000;
/** A duty session ends this long after the last click "on". */
export const DUTY_SESSION_MS = 2 * 60 * 60 * 1000;
/** A tab hidden for longer than this stops being on duty. */
export const DUTY_HIDDEN_MAX_MS = 10 * 60 * 1000;

export type DutyEndReason = 'session' | 'hidden';

export interface DutyLoopOptions {
  /** The clock (ms). Default: Date.now. */
  now?: () => number;
  /** True while the tab is hidden. Default: never hidden. */
  isHidden?: () => boolean;
  /** When the last click "on" happened. Without it the 2 hour cap is not applied. */
  startedAt?: number;
  sessionMs?: number;
  hiddenMaxMs?: number;
  /** Called once when the loop ends by itself. The loop is already stopped. */
  onEnd?: (reason: DutyEndReason) => void;
}

/** Stops the loop. `visibilityChanged` is to be called on each visibilitychange of the page. */
export type DutyLoopHandle = (() => void) & { visibilityChanged: () => void };

/** Calls `tick` every `everyMs` until the returned function is called, or until the loop ends by itself (see the options). The first call is the caller's own (the click), not made here. */
export function startDutyLoop(tick: () => void, everyMs: number = DUTY_REFRESH_MS, options: DutyLoopOptions = {}): DutyLoopHandle {
  const now = options.now ?? Date.now;
  const isHidden = options.isHidden ?? ((): boolean => false);
  const sessionMs = options.sessionMs ?? DUTY_SESSION_MS;
  const hiddenMaxMs = options.hiddenMaxMs ?? DUTY_HIDDEN_MAX_MS;
  let hiddenSince: number | null = isHidden() ? now() : null;
  let done = false;

  const stop = ((): void => { done = true; clearInterval(id); }) as DutyLoopHandle;
  const end = (reason: DutyEndReason): void => {
    if (done) return;
    stop();
    options.onEnd?.(reason);
  };
  const sessionOver = (t: number): boolean => options.startedAt !== undefined && t - options.startedAt >= sessionMs;

  const id = setInterval(() => {
    if (done) return;
    const t = now();
    if (sessionOver(t)) { end('session'); return; }
    if (isHidden()) {
      if (hiddenSince === null) hiddenSince = t;
      if (t - hiddenSince > hiddenMaxMs) end('hidden');
      return; // no refresh while hidden
    }
    if (hiddenSince !== null && t - hiddenSince > hiddenMaxMs) { end('hidden'); return; }
    hiddenSince = null;
    tick();
  }, everyMs);

  stop.visibilityChanged = (): void => {
    if (done) return;
    const t = now();
    if (isHidden()) { if (hiddenSince === null) hiddenSince = t; return; }
    if (hiddenSince !== null && t - hiddenSince > hiddenMaxMs) { end('hidden'); return; }
    hiddenSince = null;
    if (sessionOver(t)) end('session');
  };
  return stop;
}

/** What a stored "last click on" says after a reload: the click time while it is under 2 hours old, else null (off). Anything else, including the old "1", is off. */
export function restoreDutyStart(stored: string | null, nowMs: number, sessionMs: number = DUTY_SESSION_MS): number | null {
  if (stored === null || !/^\d{1,16}$/.test(stored)) return null;
  const at = Number(stored);
  if (!Number.isSafeInteger(at) || at > nowMs || nowMs - at >= sessionMs) return null;
  return at;
}

/** True when a stored click is there but too old (or unreadable): the page says the duty ended. */
export function dutyStartExpired(stored: string | null, nowMs: number, sessionMs: number = DUTY_SESSION_MS): boolean {
  return stored !== null && restoreDutyStart(stored, nowMs, sessionMs) === null;
}

export interface DutySender {
  /** A refresh of "on": dropped while a call is in flight (the next one comes in 5 minutes). */
  refresh: () => void;
  /** A click or an end of duty: always goes out, after the call in flight. The last one wins. */
  intent: (value: boolean) => void;
}

/** One call at a time. Refreshes are dropped while busy; clicks are queued, only the last queued one is sent. */
export function createDutySender<R>(call: (value: boolean) => Promise<R>, onSettled: (result: R) => void): DutySender {
  let busy = false;
  let queued: boolean | null = null;
  const run = async (value: boolean): Promise<void> => {
    busy = true;
    try {
      onSettled(await call(value));
    } catch { /* a failed call is the caller's to show: onSettled has no result then */ }
    busy = false;
    if (queued !== null) { const next = queued; queued = null; await run(next); }
  };
  return {
    refresh: () => { if (!busy) void run(true); },
    intent: (value) => { if (busy) queued = value; else void run(value); },
  };
}
