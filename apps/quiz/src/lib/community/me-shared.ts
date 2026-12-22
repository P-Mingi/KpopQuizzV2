// CM-1b CMB10: the nav dot and the viewer island both read GET /api/community/me when a page loads. They share ONE request: the first caller starts it, a second
// caller within a few seconds gets the same answer. After that window the next call is a new request (the viewer refreshes after a join, the page may change
// by navigation), so a stale answer never lives long. Only the plain route is shared; the Settings variant (?labels=1) and a refresh() call the route themselves.
import { call } from './client';

import type { CallResult } from './client';
import type { CmViewerState, MeResponse } from './contract.types';

export type MeAnswer = MeResponse & { signed_in?: boolean } & Partial<CmViewerState>;

const WINDOW_MS = 3000;
let shared: { at: number; p: Promise<CallResult<MeAnswer>> } | null = null;

/** One GET /api/community/me for everything that asks within WINDOW_MS. The caller has already checked the session cookie. */
export function sharedMe(now: number = Date.now()): Promise<CallResult<MeAnswer>> {
  if (shared && now - shared.at < WINDOW_MS) return shared.p;
  const p = call<MeAnswer>('GET', '/api/community/me');
  shared = { at: now, p };
  return p;
}

/** For the tests: forget the shared request. */
export function resetSharedMe(): void { shared = null; }
