// CM-7: GET /api/community/realtime. A browser asks before it opens a private topic; the answer is the guard's (lib/community/server/realtime-guard.ts).
// { open: true } or { open: false, retry_after_s }. A refusal is not an error: the room polls by seq, so the fan keeps reading. Flag off: 404 (route()).

import { originOk } from '@/lib/passport/api-util';
import type { NetOriginEnv } from '@/lib/site/registry';

import { CmError } from '../types';

import { cmUser } from './rpc';

import { realtimeGuard } from './realtime-guard';

import type { RouteCtx } from './route';

export type OnboardedReader = (userId: string, site: RouteCtx<undefined>['site']) => Promise<boolean>;
// The same fact the posting gate reads: cm_viewer_state.onboarded of the signed in viewer. A failed read is "no" (fail closed, the room polls).
const defaultOnboarded: OnboardedReader = async (userId, site) => (await cmUser(userId).call('cm_viewer_state', { p_site: site })).onboarded === true;
let onboarded: OnboardedReader = defaultOnboarded;
/** A test replaces the reader (null restores it). Never used by production code. */
export function useOnboardedReader(r: OnboardedReader | null): void { onboarded = r ?? defaultOnboarded; }

export async function ticketHandler(c: RouteCtx<undefined>): Promise<{ open: boolean; retry_after_s: number }> {
  if (!originOk(c.req, c.site, process.env as NetOriginEnv)) throw new CmError('bad_origin');
  if (!c.user) throw new CmError('unauthenticated');
  // Bounded before the database read, so a refused account cannot load the database by calling again and again.
  if (!realtimeGuard().admitAttempt(c.user.id)) return { open: false, retry_after_s: 60 };
  let ok = false;
  try { ok = await onboarded(c.user.id, c.site); } catch { ok = false; }
  // Not onboarded: refused before the guard, so it never counts in the instance cap.
  if (!ok) return { open: false, retry_after_s: 60 };
  return realtimeGuard().admitOpen(c.user.id);
}
