'use client';

// COMMUNITY-1, lane C (CMC). The viewer island (plan 11.7): the pages are static or ISR, everything personal comes from
// `GET /api/community/me` once per page, and only with a session cookie. `useCmViewer()` answers: loading, guest, or the viewer state.
// NEXT_PUBLIC_NET_COMMUNITY gates the fetch: with it off the island never calls the route.

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { hasAuthCookie } from '@/lib/auth/use-me';
import { call } from '@/lib/community/client';
import { communityPublicOn } from '@/lib/community/flags';
import { sharedMe } from '@/lib/community/me-shared';

import type { CmViewerState, MeResponse } from '@/lib/community/contract.types';

export type CmViewer =
  | { status: 'loading' }
  | { status: 'guest'; gifsOn: boolean; chatOn: boolean }
  | { status: 'in'; me: CmViewerState; gifsOn: boolean; chatOn: boolean };

const Ctx = createContext<CmViewer>({ status: 'loading' });
const Refresh = createContext<() => void>(() => {});

/** A space of the viewer state with the label fans read, present when the provider asked for `labels` (Settings). */
export type CmViewerSpaceLabelled = CmViewerState['spaces'][number] & { label?: string };

/** The viewer of this page: a guest with no request when there is no session cookie (CM-1b OPS5), else one GET /api/community/me. Exported for the tests. */
export async function readViewer(labels: boolean, fresh = false): Promise<CmViewer> {
  if (!hasAuthCookie()) return { status: 'guest', gifsOn: false, chatOn: false };
  // The plain read of a page load shares its request with the nav dot (CM-1b CMB10); the labels variant and a refresh() are their own request.
  const r = labels ? await call<MeResponse & { signed_in: boolean }>('GET', '/api/community/me?labels=1') : fresh ? await call<MeResponse & { signed_in: boolean }>('GET', '/api/community/me') : await sharedMe();
  if (!r.ok) return { status: 'guest', gifsOn: false, chatOn: false };
  const d = r.data;
  if (!d.signed_in) return { status: 'guest', gifsOn: d.gifs?.on === true, chatOn: d.chat_on === true };
  const { gifs, chat_on, ...me } = d;
  return { status: 'in', me: me as CmViewerState, gifsOn: gifs?.on === true, chatOn: chat_on === true };
}

export function CmViewerProvider({ children, labels = false }: { children: React.ReactNode; labels?: boolean }): React.ReactElement {
  const [viewer, setViewer] = useState<CmViewer>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!communityPublicOn()) return;
    let live = true;
    void readViewer(labels, tick > 0).then((v) => { if (live) setViewer(v); });
    return () => { live = false; };
  }, [tick, labels]);
  const refresh = useMemo(() => () => setTick((n) => n + 1), []);
  return <Refresh.Provider value={refresh}><Ctx.Provider value={viewer}>{children}</Ctx.Provider></Refresh.Provider>;
}

export const useCmViewer = (): CmViewer => useContext(Ctx);
export const useCmRefresh = (): (() => void) => useContext(Refresh);

/** The viewer's membership row of a space, or null. */
export function useMembership(spaceId: number): { member: boolean; role: string | null; tier: string | null; notif: 'mentions' | 'none' | null } {
  const v = useCmViewer();
  if (v.status !== 'in') return { member: false, role: null, tier: null, notif: null };
  const s = v.me.spaces.find((x) => x.space_id === spaceId);
  return s ? { member: true, role: s.role, tier: s.tier, notif: s.notif } : { member: false, role: null, tier: null, notif: null };
}
