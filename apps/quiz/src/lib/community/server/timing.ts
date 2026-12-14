// COMMUNITY-1 lane B: per-stage timing of the send path, for the load runs. Off unless `NET_COMMUNITY_TIMING=1` (a server flag, never in the
// build of a public site by default); then the answer of POST /api/community/channels/[id]/messages carries a `Server-Timing` header
// ("auth;dur=41, ctx;dur=2, filter;dur=3, mention;dur=0, rpc;dur=212, bcast;dur=87, total;dur=349"). Only stage names and milliseconds:
// no id, no text, no secret. Server only.

import { flagOn } from '@/lib/site/registry';

export interface Timer {
  /** Closes the stage that started at the previous mark (or at the start). */
  mark(stage: string): void;
  /** Adds a stage that ran in the background after the answer (it is not part of `total`). */
  later(stage: string, ms: number): void;
  header(): string | null;
}

const OFF: Timer = { mark() {}, later() {}, header: () => null };

export const timingOn = (): boolean => flagOn(process.env.NET_COMMUNITY_TIMING);

export function startTimer(): Timer {
  if (!timingOn()) return OFF;
  const t0 = performance.now();
  let last = t0;
  const parts: Array<[string, number]> = [];
  const back: Array<[string, number]> = [];
  return {
    mark(stage) { const n = performance.now(); parts.push([stage, n - last]); last = n; },
    later(stage, ms) { back.push([stage, ms]); },
    header() {
      const total = performance.now() - t0;
      return [...parts, ...back, ['total', total] as [string, number]].map(([k, v]) => `${k};dur=${Math.round(v)}`).join(', ');
    },
  };
}

/** Adds the header to an answer when the timer is on. */
export function withTiming<R extends Response>(res: R, t: Timer): R {
  const h = t.header();
  if (h) res.headers.set('Server-Timing', h);
  return res;
}
