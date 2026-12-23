'use client';

// CM-SP01: useSpacesPulse(site), the hook the Spaces hub reads its real counts with. One fetch per page load, then at most one a minute while the tab is
// visible. It returns the validated PulseResult, or null while loading and after any error (no number is ever made up). The user id is never sent: the route reads the session.

import { useEffect, useSyncExternalStore } from 'react';

import { apiUrl } from './client';
import { createPulseStore, PULSE_MIN_MS, PULSE_PATH } from './spaces-pulse-store';

import type { PulseResult } from './spaces-pulse.types';
import type { PulseStore } from './spaces-pulse-store';

const stores = new Map<string, PulseStore>();

function storeFor(site: string): PulseStore {
  let s = stores.get(site);
  if (!s) {
    s = createPulseStore({
      fetchJson: async () => {
        const res = await fetch(apiUrl(PULSE_PATH), { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
        if (!res.ok) throw new Error('pulse ' + res.status);
        return res.json() as Promise<unknown>;
      },
      now: () => Date.now(),
      visible: () => typeof document === 'undefined' || document.visibilityState === 'visible',
    });
    stores.set(site, s);
  }
  return s;
}

const OFF_SUBSCRIBE = (): (() => void) => () => {};
const OFF_GET = (): PulseResult | null => null;

/** `enabled` false (a guest): no fetch at all, null. */
export function useSpacesPulse(site: string, enabled = true): PulseResult | null {
  const store = storeFor(site);
  const value = useSyncExternalStore(enabled ? store.subscribe : OFF_SUBSCRIBE, enabled ? store.get : OFF_GET, OFF_GET);
  useEffect(() => {
    if (!enabled) return;
    const tick = (): void => { void store.refresh(); };
    const id = window.setInterval(tick, PULSE_MIN_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [store, enabled]);
  return enabled ? value : null;
}
