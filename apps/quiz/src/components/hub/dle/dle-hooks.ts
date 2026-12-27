'use client';

// Daily games step 4: the browser side of the pages of the Terrier: this device's storage, the calls to Postgres, the countdown.
import { useEffect, useMemo, useState } from 'react';

import { syncAccount } from '@/lib/dle/account-sync';
import { dleClient } from '@/lib/dle/client';
import { secondsUntilReset } from '@/lib/dle/day';
import { PREVIEW_INDEX_PATH, makePreview } from '@/lib/dle/preview';
import { createBrowserClient } from '@/lib/supabase/client';

import type { SyncResult } from '@/lib/dle/account-sync';
import type { DleClient, DleRpc } from '@/lib/dle/client';
import type { KeyStore } from '@/lib/dle/local';
import type { DlePreview } from '@/lib/dle/preview';

/** A storage for the server and for a browser that refuses one: nothing is remembered. */
const NO_STORE: KeyStore = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

export function deviceStore(): KeyStore {
  if (typeof window === 'undefined') return NO_STORE;
  try {
    return window.localStorage;
  } catch {
    return NO_STORE;
  }
}

/** The public client of the browser: its session, when there is one, is what dle_guess reads as auth.uid(). */
export function useDleClient(): DleClient {
  return useMemo(() => {
    const rpc: DleRpc = (fn, args) => createBrowserClient().rpc(fn, args) as unknown as ReturnType<DleRpc>;
    // A session that cannot be read (its refresh failed) is unknown, not signed out.
    const signedIn = async (): Promise<boolean> => {
      const { data, error } = await createBrowserClient().auth.getSession();
      if (error) throw error;
      return data.session !== null;
    };
    return dleClient(rpc, deviceStore(), signedIn);
  }, []);
}

/** STREAK-SYNC: one sync per page load, whatever the number of components that ask for it. */
let accountSync: Promise<SyncResult> | null = null;

async function runAccountSync(): Promise<SyncResult> {
  try {
    const supabase = createBrowserClient();
    const { data } = await supabase.auth.getSession();
    const rpc: DleRpc = (fn, args) => supabase.rpc(fn, args) as unknown as ReturnType<DleRpc>;
    const result = await syncAccount(rpc, deviceStore(), data.session?.user?.id ?? null);
    window.dispatchEvent(new Event('dle:history'));
    return result;
  } catch {
    return 'device_only';
  }
}

/**
 * The account's days beside the device's (lib/dle/account-sync.ts): null until the browser knows, then 'synced' (signed in, the union is on screen),
 * 'signed_out' or 'device_only' (any failure, L58 not applied yet included: the device's plays only, no error shown).
 */
export function useAccountSync(): SyncResult | null {
  const [result, setResult] = useState<SyncResult | null>(null);
  useEffect(() => {
    let alive = true;
    accountSync ??= runAccountSync();
    void accountSync.then((r) => { if (alive) setResult(r); });
    return () => { alive = false; };
  }, []);
  return result;
}

/** The seconds to the reset, ticking; null until the browser runs it (the server never prints a clock it would have to correct). */
export function useResetCountdown(): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = (): void => setLeft(secondsUntilReset(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return left;
}

/** 07:12:33, the clock of the boards. */
export function clock(seconds: number | null): string {
  if (seconds === null) return '--:--:--';
  const s = Math.max(0, seconds);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/**
 * The owner's private preview (lib/dle/preview.ts), asked for AFTER the page, only when the server said the build may offer it (PRIVATE_LAUNCH=1 on
 * the hub) and only for the Otakudle games. Anyone but the verified admin gets a 404 and the page stays what it is; nothing is kept on the device.
 */
export function useDlePreview(enabled: boolean): DlePreview | null {
  const [ids, setIds] = useState<unknown>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const base = process.env.__NEXT_ROUTER_BASEPATH || '';
    fetch(`${base}${PREVIEW_INDEX_PATH}`, { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ok?: boolean; ids?: unknown } | null) => { if (alive && j && j.ok === true) setIds(j.ids); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [enabled]);
  return useMemo(() => (enabled ? makePreview(ids, process.env.__NEXT_ROUTER_BASEPATH || '') : null), [enabled, ids]);
}
