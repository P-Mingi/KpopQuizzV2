// CM-SP01: GET /api/community/spaces/pulse. The counts of the Spaces hub (unread, mention, people active) and the circle of friends and Team who are online.
// Flag off: 404 (route()). Signed out: 401. The user is the verified session's, never a query or a body field; the site is the build's. A foreign Origin is refused
// when one is sent. The database function is called with the service role (cm_spaces_pulse is granted to service_role only) and its answer is validated and clamped.

import { originOk } from '@/lib/passport/api-util';
import type { NetOriginEnv } from '@/lib/site/registry';

import { parsePulse } from '../spaces-pulse-parse';
import { CmError } from '../types';

import { cmService } from './rpc';

import type { PulseResult } from '../spaces-pulse.types';
import type { RouteCtx } from './route';

export type PulseRpc = (args: { p_user: string; p_site: string }) => Promise<unknown>;
let rpc: PulseRpc | null = null;
/** A test replaces the database call (null restores it). */
export function usePulseRpc(fn: PulseRpc | null): void { rpc = fn; }

/** `cm_spaces_pulse` is outside the typed RPC map on purpose (it is a private SQL file, not yet in the contract tables), so it is called through the same client untyped. */
const defaultRpc: PulseRpc = (args) => (cmService() as unknown as { call(name: string, a: unknown): Promise<unknown> }).call('cm_spaces_pulse', args);

export async function pulseHandler(c: RouteCtx<undefined>): Promise<PulseResult> {
  if (!originOk(c.req, c.site, process.env as NetOriginEnv)) throw new CmError('bad_origin');
  if (!c.user) throw new CmError('unauthenticated');
  const out = parsePulse(await (rpc ?? defaultRpc)({ p_user: c.user.id, p_site: c.site }));
  if (!out) throw new CmError('internal');
  return out;
}
