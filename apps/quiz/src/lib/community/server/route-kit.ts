// The common order of every community write route of lane D (CONTRACT.md section 6): (1) flag, 404 when off; (2) Origin equals the
// site origin, else 403 bad_origin; (3) strict JSON shape, else 400 bad_shape; (4) verified user, else 401 unauthenticated; a staff
// route also needs aal2 and answers 404 to everyone who is not staff; (5) the route's own work (filters, RPCs); (6) the error body of
// section 5 for a CmError. Never a stack, never a message of the database. Lane D (CMD).

import { NextResponse } from 'next/server';

import { communityOn, gifsOn } from '../flags';
import { CmError } from '../types';

import { errorAnswer } from './rpc';
import { assertNotTeam, staffGate, verifiedUser } from './session';

import type { NextRequest } from 'next/server';
import type { SiteId } from '../types';

export const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { ...NO_STORE } });
}

export const flagOff = (): NextResponse => json({ error: 'flag_off' }, 404);
export const notFound = (): NextResponse => json({ error: 'not_found' }, 404);

/** The Origin header must name the request's own host; without it, the browser's Sec-Fetch-Site must say same-origin. */
export function sameSiteOrigin(req: NextRequest): boolean {
  // F17: a request with no host header is refused (an Origin cannot be compared with nothing).
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!host) return false;
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') === 'same-origin';
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function fail(err: unknown): NextResponse {
  const { status, body } = errorAnswer(err instanceof CmError ? err : new CmError('internal'));
  return json(body, status);
}

export interface Ctx<B> {
  req: NextRequest;
  userId: string;
  body: B;
}

export interface RouteSpec<B> {
  flag?: 'community' | 'gifs';
  /** Writes check the Origin; reads do not. */
  write: boolean;
  who: 'signed_in' | 'staff';
  site: SiteId;
  /** Strict parser: the typed body, or null for `400 bad_shape` (zod is not a dependency of the repo). */
  parse?: (raw: unknown) => B | null;
}

/** Runs the steps in order and answers. `fn` returns a JSON value, or a NextResponse of its own. */
export async function run<B = undefined>(req: NextRequest, spec: RouteSpec<B>, fn: (c: Ctx<B>) => Promise<unknown>): Promise<NextResponse> {
  try {
    if (spec.flag === 'gifs' ? !gifsOn() : !communityOn()) return flagOff();
    if (spec.write && !sameSiteOrigin(req)) return json({ error: 'bad_origin' }, 403);
    let body = undefined as B;
    if (spec.parse) {
      let raw: unknown;
      try {
        raw = await req.json();
      } catch {
        return json({ error: 'bad_shape' }, 400);
      }
      const p = spec.parse(raw);
      if (p === null) return json({ error: 'bad_shape' }, 400);
      body = p;
    }
    let userId: string;
    if (spec.who === 'staff') {
      const g = await staffGate(spec.site);
      if (!g.ok) return notFound();
      userId = g.userId;
    } else {
      const u = await verifiedUser();
      if (!u) return json({ error: 'unauthenticated' }, 401);
      userId = u.id;
    }
    // F9: an editorial (Team) account never writes, before any RPC (SQL refuses it too).
    if (spec.write) await assertNotTeam(userId);
    const out = await fn({ req, userId, body });
    return out instanceof NextResponse ? out : json(out);
  } catch (e) {
    return fail(e);
  }
}

/** The query string of a GET as a plain object of strings. */
export function query(req: NextRequest): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams.entries());
}

export const toInt = (v: string | undefined): number | undefined => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isInteger(n) ? n : undefined;
};
