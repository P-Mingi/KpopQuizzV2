// CM-7: GET /api/community/realtime. A browser asks before it opens a private topic; the answer is the guard's (lib/community/server/realtime-guard.ts).
// { open: true } or { open: false, retry_after_s }. A refusal is not an error: the room polls by seq, so the fan keeps reading. Flag off: 404 (route()).

import { originOk } from '@/lib/passport/api-util';
import type { NetOriginEnv } from '@/lib/site/registry';

import { CmError } from '../types';

import { realtimeGuard } from './realtime-guard';

import type { RouteCtx } from './route';

export async function ticketHandler(c: RouteCtx<undefined>): Promise<{ open: boolean; retry_after_s: number }> {
  if (!originOk(c.req, c.site, process.env as NetOriginEnv)) throw new CmError('bad_origin');
  if (!c.user) throw new CmError('unauthenticated');
  return realtimeGuard().admitOpen(c.user.id);
}
