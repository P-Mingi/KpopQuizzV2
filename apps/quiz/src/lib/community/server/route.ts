// COMMUNITY-1, lane C (CMC). The common shell of every community route (CONTRACT.md section 6): flag, Origin, JSON shape,
// verified user, then the RPC, then the effects, then the JSON answer (the stored redacted row, or the error body).
// A missing function or table is `not_live` (503): readers fail closed.

import { NextResponse } from 'next/server';

import { originOk } from '@/lib/passport/api-util';
import { SITE_ID } from '@/lib/site/registry';

import { communityOn } from '../flags';
import { CmError } from '../types';

import { cmAnon, cmService, cmUser, errorAnswer } from './rpc';
import { parseJsonBody } from './body-checks';

import { assertNotTeam } from './session';

import type { NextRequest } from 'next/server';
import type { NetOriginEnv } from '@/lib/site/registry';
import type { SiteId } from '@/lib/site/types';
import type { CmClient } from '../contract.types';
import type { VerifiedUser } from './session';

export interface RouteCtx<B> {
  req: NextRequest;
  site: SiteId;
  /** The verified user; null for a guest on a route that allows guests. */
  user: VerifiedUser | null;
  body: B;
  params: Record<string, string>;
  /** The service role: every write RPC. */
  svc: CmClient;
  /** The reader of this viewer: `auth.uid()` when signed in, else the anon key. */
  read: CmClient;
}

export interface RouteOpts<B> {
  /** `user`: a verified user is required (401 `unauthenticated`). */
  auth: 'anyone' | 'user';
  body?: (raw: unknown) => B | null;
  /** An empty request body is accepted as `{}` (a join with no invite code). */
  optionalBody?: boolean;
  /** Overrides for tests. */
  site?: SiteId;
  env?: NetOriginEnv;
  getUser?: () => Promise<VerifiedUser | null>;
}

export function answer(status: number, body: unknown): NextResponse {
  const res = NextResponse.json(body, { status });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  return res;
}
export const fail = (code: ConstructorParameters<typeof CmError>[0], fields: ConstructorParameters<typeof CmError>[1] = {}): NextResponse => {
  const a = errorAnswer(new CmError(code, fields));
  return answer(a.status, a.body);
};

type Handler<B> = (c: RouteCtx<B>) => Promise<unknown>;
export type RouteFn = (req: NextRequest, ctx?: { params: Promise<Record<string, string>> }) => Promise<NextResponse>;

/** Builds a route handler: `export const POST = route({ auth: 'user', body: shape }, async (c) => ...)`. */
export function route<B = undefined>(opts: RouteOpts<B>, fn: Handler<B>): RouteFn {
  return async (req, ctx) => {
    if (!communityOn()) return fail('flag_off');
    const site = opts.site ?? SITE_ID;
    const method = req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      const env = opts.env ?? (process.env as NetOriginEnv);
      // A missing Origin is refused too (security review F17): a browser always sends one on a write, only a script or a stripped request does not.
      if (!req.headers.get('origin') || !originOk(req, site, env)) return fail('bad_origin');
    }
    let body = undefined as B;
    if (opts.body) {
      const text = await req.text();
      if (opts.optionalBody && text.trim() === '') {
        body = {} as B;
      } else {
        if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail('bad_shape');
        const parsed = parseJsonBody(text, opts.body);
        if (!parsed.ok) return fail('bad_shape');
        body = parsed.v;
      }
    }
    const user = await (opts.getUser ?? (await import('./session')).verifiedUser)();
    if (opts.auth === 'user' && !user) return fail('unauthenticated');
    // F9: a Team account never writes; refused before any RPC, filter hit or email (lane D's helper).
    if (user && method !== 'GET' && method !== 'HEAD') {
      try { await assertNotTeam(user.id); } catch (e) { const a = errorAnswer(e); return answer(a.status, a.body); }
    }
    const params = ctx ? await ctx.params : {};
    try {
      const out = await fn({ req, site, user, body, params, svc: cmService(), read: user ? cmUser(user.id) : cmAnon() });
      if (out instanceof NextResponse) return out;
      return answer(200, out);
    } catch (e) {
      const a = errorAnswer(e);
      return answer(a.status, a.body);
    }
  };
}

/** A positive integer path parameter, or null. */
export function idParam(v: string | undefined): number | null {
  return v !== undefined && /^[0-9]{1,12}$/.test(v) && Number(v) > 0 ? Number(v) : null;
}
