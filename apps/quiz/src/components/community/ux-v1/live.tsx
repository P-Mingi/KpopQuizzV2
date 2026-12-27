'use client';

import { createContext, useContext, useEffect, useState } from 'react';

import { HappeningRows } from './happening-rows';

import type { HappeningRow } from '@/lib/ux-v1/p8/types';

// COUTS-1: what moves on /community between two renders of the page. The page is ISR (10 minutes); "Happening now", the split of today's debate and
// the ages of the posts are brought up to date by the browser: ONE read of GET /api/ux-v1/p8/live per visit, kept a minute by the CDN, shared by the
// desktop rail and the phone box. Until it answers, or when it fails, the page keeps the rows of its server HTML. Pages without the provider (the
// other sites) keep the server rows too.

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

export interface CommunityLive { happening: HappeningRow[]; debate: { date: string; votes: [number, number] } | null }

const Live = createContext<CommunityLive | null>(null);

export function CommunityLiveProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [live, setLive] = useState<CommunityLive | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`${BASE_PATH}/api/ux-v1/p8/live`)
      .then((r) => (r.ok ? (r.json() as Promise<CommunityLive>) : null))
      .then((d) => { if (!off && d && Array.isArray(d.happening)) setLive(d); })
      .catch(() => undefined);
    return () => { off = true; };
  }, []);
  return <Live.Provider value={live}>{children}</Live.Provider>;
}

export function useCommunityLive(): CommunityLive | null {
  return useContext(Live);
}

/** The server's rows, then the latest ones, as many as the block shows. */
export function LiveHappeningRows({ rows }: { rows: HappeningRow[] }): React.ReactElement {
  const live = useCommunityLive();
  return <HappeningRows rows={live && live.happening.length > 0 ? live.happening.slice(0, rows.length) : rows} />;
}
