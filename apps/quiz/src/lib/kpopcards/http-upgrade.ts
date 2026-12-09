// KpopCards CARDS-UPGRADE-1: the real client of the lot's new routes (upgrade-contract.ts KpopCardsUpgradeApi): one fetch per UPGRADE_ROUTES entry, same-origin, no
// cache, the same form as http-api.ts. A keyed write sends its key in the body (`key`). Every answer is the contract's type or { error: ErrorCode }; a dropped
// connection is { error: 'server' }.
import { withBasePath } from '@/lib/site/base-path';

import { UPGRADE_ROUTES } from './upgrade-contract';

import type { ApiResult } from './contract';
import type { KpopCardsUpgradeApi } from './upgrade-contract';

type Route = (typeof UPGRADE_ROUTES)[keyof typeof UPGRADE_ROUTES];

async function call<T>(route: Route, body?: unknown): Promise<ApiResult<T>> {
  try {
    const init: RequestInit = { method: route.method, cache: 'no-store', credentials: 'same-origin' };
    if (route.method === 'POST') Object.assign(init, { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    const res = await fetch(withBasePath(route.path), init);
    const j = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok || !j) return { error: ((j?.error as never) ?? (res.status === 401 ? 'unauthorized' : res.status === 404 ? 'not_found' : 'server')) };
    return j;
  } catch {
    return { error: 'server' };
  }
}

export function createHttpUpgradeApi(): KpopCardsUpgradeApi {
  const R = UPGRADE_ROUTES;
  return {
    zone: (req) => call(R.zone, req),
    group: () => call(R.group),
    groupSet: (req) => call(R.groupSet, req),
    starterClaim: (req) => call(R.starterClaim, req),
    welcome: () => call(R.welcome),
    welcomeClaim: (req) => call(R.welcomeClaim, req),
    waitStart: (req) => call(R.waitStart, req),
    waitAnswer: (req) => call(R.waitAnswer, req),
    invite: () => call(R.invite),
    inviteSet: (req) => call(R.inviteSet, req),
    inviteAccept: (req) => call(R.inviteAccept, req),
    convertPreview: () => call(R.convertPreview),
    convert: (req) => call(R.convert, req),
    wishlist: () => call(R.wishlist),
    toploaders: (req) => call(R.toploaders, req),
    panoStar: (req) => call(R.panoStar, req),
  };
}
