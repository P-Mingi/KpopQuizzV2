// ADS-READY-1 part B: GET /api/ads/side-eligibility, the one place the side ad test learns who the visitor is: the country (x-vercel-ip-country) and whether the
// session is a listed admin (second factor or not: owner decision of 2026-12-08, an admin's click is an invalid click) or a Team account. Dynamic and never stored (private, no-store), so the quiz page itself reads no header and stays static. The client
// asks once per tab. NET_QUIZ_SIDE_AD=0 (or unset) makes this a 404, but a changed Vercel variable applies only to the NEXT DEPLOYMENT (a redeploy): new eligibility requests then
// get the 404, while a tab that already holds a yes keeps it until its visit ends.
import { NextResponse } from 'next/server';

import { isListedAdminId } from '@/lib/admin/list';
import { decideSideEligibility, sideServerOn } from '@/lib/ads/quiz-side-ad';
import { isTeamAccountStrict } from '@/lib/ads/quiz-side-ad-team';
import { SITE_ID } from '@/lib/site/registry';
import { createServerClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'private, no-store' } as const;

const DEAD_TOKEN_CODES = new Set(['bad_jwt', 'session_not_found', 'user_not_found', 'refresh_token_not_found', 'refresh_token_already_used']);
/** getUser said the token itself is no good (invalid, expired, unknown user): HTTP 401 or 403, or one of Supabase's codes for it. */
function isDeadToken(e: { status?: number | undefined; code?: string | undefined; name?: string | undefined }): boolean {
  return e.status === 401 || e.status === 403 || (typeof e.code === 'string' && DEAD_TOKEN_CODES.has(e.code)) || e.name === 'AuthSessionMissingError';
}

/** Who is asking. Throws when the session or its owner cannot be read (not an invalid or expired token): the caller then answers "not eligible" (fail closed). */
async function whoIs(): Promise<{ admin: boolean; team: boolean }> {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { admin: false, team: false };
  const { data: u, error } = await supabase.auth.getUser(token);
  if (error || !u.user) {
    // A token that Supabase says is invalid or expired is a guest. Any other failure (an outage, a 5xx, a network error) cannot tell an admin or a Team
    // account from a guest: it throws, and the caller answers "not eligible" (fail closed).
    if (error && !isDeadToken(error)) throw new Error('auth_unavailable');
    return { admin: false, team: false };
  }
  // Owner decision of 2026-12-08 (ADS-READY-1 point 9): no admin ever sees an ad, second factor or not, since an admin's click on an ad is an invalid click.
  // The bare list is read for that one answer only (no ad), never to grant anything: admin-lock.static.test.ts allows this read and pins its form.
  return { admin: isListedAdminId(u.user.id), team: await isTeamAccountStrict(u.user.id) };
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const env = {
    NET_QUIZ_SIDE_AD: process.env.NET_QUIZ_SIDE_AD,
    NEXT_PUBLIC_NET_QUIZ_SIDE_AD: process.env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD,
    NET_QUIZ_SIDE_AD_CONSENT_REGIONS: process.env.NET_QUIZ_SIDE_AD_CONSENT_REGIONS,
  };
  if (!sideServerOn(env, SITE_ID)) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: HEADERS });
  const country = req.headers.get('x-vercel-ip-country');
  let who: { admin: boolean; team: boolean };
  try {
    who = await whoIs();
  } catch {
    const r = decideSideEligibility(env, country, { admin: true, team: true });
    return NextResponse.json(r, { status: 200, headers: HEADERS });
  }
  return NextResponse.json(decideSideEligibility(env, country, who), { status: 200, headers: HEADERS });
}
