// CM-2: the three AM04 functions (and, from CM-5, the six AM05 cover functions) that are not in the typed contract yet (`CmRpcMap` mirrors the SQL files of the repo, and AM04 is applied by the
// owner outside them): cm_coverage, cm_duty_set and cm_automod_sweep. Service role only, server only. Same errors as `cmRpc` (`mapCmError`:
// a missing function is `not_live`). Tests inject a caller with `useEngineRpc`; the fake store has none of them, so without one the answer is `not_live`.

import { CmError } from '../types';

import { fakeCommunityIfWanted, mapCmError } from './rpc';

export type EngineRpcName = 'cm_coverage' | 'cm_duty_set' | 'cm_automod_sweep'
  // CM-5 (AM05-covers.sql, applied by the owner outside the repo files): the cover photos of posts.
  | 'cm_cover_precheck' | 'cm_cover_register' | 'cm_cover_withdraw' | 'cm_cover_retract' | 'cm_cover_queue' | 'cm_cover_review' | 'cm_cover_expire' | 'cm_cover_purged';
export type EngineRpc = (name: EngineRpcName, args: Record<string, unknown>) => Promise<unknown>;

let injected: EngineRpc | null = null;
/** A test replaces the caller (null restores the real one). Never used by production code. */
export function useEngineRpc(fn: EngineRpc | null): void { injected = fn; }

export async function engineRpc(name: EngineRpcName, args: Record<string, unknown> = {}): Promise<unknown> {
  if (injected) return injected(name, args);
  if (await fakeCommunityIfWanted()) throw new CmError('not_live');
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient() as unknown as { rpc: (n: string, a: unknown) => PromiseLike<{ data: unknown; error: { message?: string | null; details?: string | null; hint?: string | null; code?: string | null } | null }> };
  const { data, error } = await db.rpc(name, args);
  if (error) throw mapCmError(error);
  return data;
}
