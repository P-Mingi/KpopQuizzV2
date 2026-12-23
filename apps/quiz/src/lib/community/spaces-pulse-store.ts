// CM-SP01: the part of useSpacesPulse that is not React, so it can be tested. One store per page load: it asks the route once, and again no faster than every 60
// seconds, and only while the tab is visible. An error or a bad answer is null (the screen draws nothing): the last good numbers are never kept after a failure.

import { parsePulse } from './spaces-pulse-parse';

import type { PulseResult } from './spaces-pulse.types';

export const PULSE_MIN_MS = 60_000;
export const PULSE_PATH = '/api/community/spaces/pulse';

export interface PulseEnv {
  fetchJson: () => Promise<unknown>;
  now: () => number;
  visible: () => boolean;
}

export interface PulseStore {
  get: () => PulseResult | null;
  subscribe: (fn: () => void) => () => void;
  /** Asks the route when the tab is visible, nothing is in flight and the last ask was 60 seconds ago or more (or never). */
  refresh: () => Promise<void>;
  calls: () => number;
}

export function createPulseStore(env: PulseEnv): PulseStore {
  let state: PulseResult | null = null;
  let last: number | null = null;
  let inflight = false;
  let n = 0;
  const subs = new Set<() => void>();
  const emit = (): void => { for (const f of [...subs]) f(); };
  async function refresh(): Promise<void> {
    if (inflight || !env.visible()) return;
    const t = env.now();
    if (last !== null && t - last < PULSE_MIN_MS) return;
    inflight = true; last = t; n += 1;
    try { state = parsePulse(await env.fetchJson()); } catch { state = null; }
    inflight = false;
    emit();
  }
  return {
    get: () => state,
    subscribe(fn) { subs.add(fn); void refresh(); return () => { subs.delete(fn); }; },
    refresh,
    calls: () => n,
  };
}
