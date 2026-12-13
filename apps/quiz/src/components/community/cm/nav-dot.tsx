'use client';

// COMMUNITY-1, lane C (CMC). The dot on the Community nav item and tab (plan 3.3, board S02 callout f): there is an unread mention or reply in a space of this
// site. A dot, never a count. One read of /api/community/me per page (the same route as every island), nothing for a guest: with no session cookie there is no request at all. Loaded as its own chunk
// and only with NEXT_PUBLIC_NET_COMMUNITY on, so a build with the flag off ships and renders nothing of it.

import { useEffect, useState } from 'react';

import { hasAuthCookie } from '@/lib/auth/use-me';
import { call } from '@/lib/community/client';

import type { CmViewerState } from '@/lib/community/contract.types';

let cached: boolean | null = null;
let inflight: Promise<boolean> | null = null;

/** Whether a space of the site has an unread mention. Exported for the tests. */
export function read(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached);
  // No session cookie, no call (CM-1b OPS5): a guest costs no function invocation. The cookie is the one lib/auth/use-me.ts already reads.
  if (!hasAuthCookie()) return Promise.resolve(false);
  inflight ??= call<CmViewerState & { signed_in?: boolean }>('GET', '/api/community/me').then((r) => {
    cached = r.ok && r.data.signed_in !== false && Array.isArray(r.data.spaces) ? r.data.spaces.some((s) => s.unread_dot) : false;
    return cached;
  });
  return inflight;
}

export default function CommunityDot(): React.ReactElement | null {
  const [on, setOn] = useState(false);
  useEffect(() => { let live = true; void read().then((v) => { if (live) setOn(v); }); return () => { live = false; }; }, []);
  return on ? <span className="cm-dot" role="img" aria-label="New replies" style={{ marginLeft: 6 }} /> : null;
}
