'use client';

// COMMUNITY-1, lane C (CMC). The browser side of the community routes: the base path of the build ('' on kpop and hub, '/anime' on
// the anime build), JSON calls that never throw, and the error body of CONTRACT.md section 5.

import type { CmErrorBody } from './contract.types';

const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

export const apiUrl = (path: string): string => `${BASE_PATH}${path}`;
/** An app path as a browser path (for window.location after a join). */
export const appHref = (path: string): string => `${BASE_PATH}${path}`;

export type CallResult<T> = { ok: true; data: T } | { ok: false; status: number; error: CmErrorBody & { message?: string | null; spans?: Array<{ start: number; end: number }> } };

export async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<CallResult<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      method,
      credentials: 'same-origin',
      ...(body !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as unknown;
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, status: res.status, error: ((data ?? {}) as CmErrorBody) };
  } catch {
    return { ok: false, status: 0, error: { error: 'internal' } };
  }
}

/** What the fan reads for an error code (plain sentences; the route's own `message` wins for a filter block). */
export function errorText(e: CmErrorBody & { message?: string | null }): string {
  if (e.message) return e.message;
  switch (e.error) {
    case 'unauthenticated': return 'Sign in to do this.';
    case 'not_member': return 'Join this space first.';
    case 'rate_limited': return 'You are going too fast. Try again in a moment.';
    case 'post_locked': return 'Comments are closed on this post.';
    case 'space_resting': return 'This space is resting. Everything stays readable.';
    case 'muted': return 'You are muted here for now.';
    case 'space_banned':
    case 'community_banned': return 'You cannot take part right now.';
    case 'title_invalid': return 'Titles need 8 to 120 characters.';
    case 'flair_invalid': return 'Pick one flair.';
    case 'blog_too_short': return `Blog posts need 150 words.`;
    case 'too_long': return 'This is too long.';
    case 'poll_locked': return 'Polls unlock for trusted members.';
    case 'edit_window': return 'The time to edit this has passed.';
    case 'blocked': return 'You cannot do this here.';
    case 'invite_invalid': return 'This code does not work. Check it or ask the person who sent it.';
    case 'invite_required': return 'This space is in beta. Have an invite code?';
    case 'under_age': return 'This part of the site is not open to your account yet.';
    case 'vote_limit': return 'You have 0 votes left. Withdraw one of your 3 votes to vote for another space.';
    case 'not_eligible': return 'You can vote once your account is 7 days old.';
    case 'limit_reached': return 'A space can have 1 open event room.';
    default: return 'Something went wrong. Try again.';
  }
}
