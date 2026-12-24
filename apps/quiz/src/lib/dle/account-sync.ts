// STREAK-SYNC (owner decision of 2026-12-23): the streak of the daily games follows the account. Signed in, the page gives the guest plays of this device
// to the account once (dle_claim_device of L58), then reads the account's finished plays (dle_my_days) and keeps them beside the device's: what the page
// shows is the union of the days (local.ts readHistory). Signed out, the account's plays leave the screen. Nothing here ever throws or shows an error: before
// L58 is applied, or on any failure, the page keeps the device's plays only, as before. Pure over an rpc and a storage, so the tests run it on PGlite and a Map.
import { errorCode } from './client';
import { accountDaysOwner, clearAccountDays, claimedFor, forgetAccount, getToken, markClaimed, writeAccountDays } from './local';

import type { DleRpc } from './client';
import type { AccountDay, KeyStore } from './local';

export type SyncResult = 'synced' | 'signed_out' | 'device_only';

/** What the device keeps of an account: a sha256 of its id, never the id (a shared device, the scripts of the page). */
export async function accountKey(account: string): Promise<string> {
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dle-account:${account}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function call(rpc: DleRpc, fn: string, args: Record<string, unknown>): Promise<{ data: unknown; code: string | null }> {
  try {
    const res = await rpc(fn, args);
    return res.error ? { data: null, code: errorCode(res.error.message) } : { data: res.data, code: null };
  } catch (e) {
    return { data: null, code: errorCode((e as Error)?.message) };
  }
}

const isDay = (d: unknown): d is AccountDay => {
  const x = d as Partial<AccountDay> | null;
  return !!x && typeof x.game === 'string' && typeof x.date === 'string' && typeof x.won === 'boolean' && typeof x.guesses === 'number';
};

/**
 * One sync for the account `account` (the signed-in user id, null signed out).
 *  - signed out: the account's plays and the key of the claim leave this device ('signed_out'), so a guest play made after is claimed at the next sign-in;
 *  - signed in: the claim of the device (once per account; a device shared with another account, dle_token_taken, is never claimed and never retried), then
 *    the account's days ('synced'). Any other failure, a function that does not exist yet included, keeps the device's plays and this account's last read
 *    ('device_only'). The cached plays of another account never stay on screen.
 */
export async function syncAccount(rpc: DleRpc, store: KeyStore, account: string | null): Promise<SyncResult> {
  if (!account) {
    forgetAccount(store);
    return 'signed_out';
  }
  let key: string;
  try {
    key = await accountKey(account);
  } catch {
    clearAccountDays(store);
    return 'device_only';
  }
  // Another account's cached plays leave the screen at once, before any call.
  if (accountDaysOwner(store) !== key) clearAccountDays(store);
  if (claimedFor(store) !== key) {
    const claim = await call(rpc, 'dle_claim_device', { p_token: getToken(store) });
    if (claim.code === null || claim.code === 'dle_token_taken') markClaimed(store, key);
  }
  const days = await call(rpc, 'dle_my_days', { p_universe: null });
  // No fresh read: the device's plays and, at most, this same account's last read (another account's left above).
  if (days.code !== null || !Array.isArray(days.data)) return 'device_only';
  writeAccountDays(store, days.data.filter(isDay), key);
  return 'synced';
}
