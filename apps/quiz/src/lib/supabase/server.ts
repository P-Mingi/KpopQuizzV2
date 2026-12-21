import { createServerClient as createClient } from '@supabase/ssr';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';

export async function createServerClient() {
  const cookieStore = await cookies();
  // Bunnyverse (security review, 2026-10-28): on the hub and anime builds the session cookies carry Secure over https (the
  // forwarded proto) and always on a production deployment, the rule of lib/auth/session-cookie.ts, written out here so the
  // kpop module graph stays the one of before. kpop passes no cookie option, exactly as before, and reads no header here.
  const world = (process.env.NEXT_PUBLIC_SITE_ID || 'kpop') !== 'kpop';
  const proto = world ? (await headers()).get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() : undefined;
  const secure = world && (process.env.VERCEL_ENV === 'production' || proto === 'https');

  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      ...(secure ? { cookieOptions: { secure: true } } : {}),
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            try {
              cookieStore.set(name, value, options);
            } catch {
              // set() fails in Server Components (read-only).
              // Middleware handles session refresh.
            }
          });
        },
      },
    }
  );
}

/** Service role client that bypasses RLS. Use only in admin API routes. */
export function createServiceRoleClient() {
  return createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

/**
 * How long one request of the public read client may take before it is CANCELLED (outage of 2026-12-20). The client had no limit: a
 * database that stopped answering held every render until the platform killed the function at 300 s, and the timers of the pages
 * (safeFetch 5 s, the quiz row 8 s) only stopped waiting, the request itself stayed in flight. The limit is the wait of the quiz
 * page for its row: 8 s at request time, 25 s at build (app/(site)/q/[slug]/page.tsx). It covers the whole answer, body included.
 * Three callers waited longer and are now cut at the limit: the two tries of that quiz row (the second one joined the request
 * still in flight, 16.75 s in all, about 50 s at build), the reads of app/sitemap.ts (15 s) and the hub blocks
 * (lib/site/hub/data/cache.ts, 15 s). So is every caller that sets no timer of its own: API routes, and pages or components that
 * read directly (the personality pages, the live stickers, the verse pages).
 */
export const PUBLIC_READ_TIMEOUT_MS = process.env.NEXT_PHASE === 'phase-production-build' ? 25_000 : 8_000;

// The GET and HEAD requests of the render in progress, by method, URL and headers. React shares one identical GET or HEAD between
// the components of a render, but never a request that carries a signal: with the limit alone, the pages asked the database for
// more (measured on 40 pages: 1,775 requests instead of 1,657). The same sharing is kept here, in the same scope (React's cache:
// one map per render, a new one on every call outside a render, so a route handler shares nothing, as before).
// What is kept is the answer as bytes, read inside the limit, never the Response itself: the limit's signal fires even when the
// answer has arrived and then cancels the body of that Response, so a reader that came after the limit got an error for a read
// the database had answered.
type KeptAnswer = { body: ArrayBuffer | null; status: number; statusText: string; headers: [string, string][] };
const renderRequests = cache(() => new Map<string, Promise<KeptAnswer>>());
const NO_BODY_STATUS = new Set([101, 204, 205, 304]);

/** fetch with that limit. A caller's own signal still cancels too. A cancelled request rejects, so the client answers an error, as on any network failure. */
export function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const limited = (): Promise<Response> => {
    const limit = AbortSignal.timeout(PUBLIC_READ_TIMEOUT_MS);
    return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
  };
  if (init?.signal || init?.body != null || (method !== 'GET' && method !== 'HEAD') || (typeof input !== 'string' && !(input instanceof URL))) return limited();
  const key = JSON.stringify([method, String(input), [...new Headers(init?.headers)].sort()]);
  const shared = renderRequests();
  let pending = shared.get(key);
  if (!pending) {
    pending = limited().then(async (res) => ({
      body: res.body && !NO_BODY_STATUS.has(res.status) ? await res.arrayBuffer() : null,
      status: res.status, statusText: res.statusText, headers: [...res.headers],
    }));
    shared.set(key, pending);
  }
  // Each reader gets its own answer (a body is read once).
  return pending.then((kept) => new Response(kept.body, { status: kept.status, statusText: kept.statusText, headers: kept.headers }));
}

/**
 * Cookie-free anon-key client for PUBLIC reads in server components. Use this
 * whenever the data is the same for everyone (catalog browse, public Q of the
 * day, groups list, leaderboard rows). Because it never calls cookies(), the
 * caller stays static/ISR-cacheable. RLS still applies (anon role).
 *
 * Do NOT use for user-specific reads or anything that depends on the signed-in
 * session - use createServerClient for those.
 */
export function createPublicReadClient() {
  return createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: fetchWithTimeout } },
  );
}
