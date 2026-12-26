import { NextResponse } from 'next/server';

import { safeReturnTo } from '@/lib/auth/return-to';
import { NOTICE_COOKIE, NOTICE_OPTIONS, suspensionNotice } from '@/lib/auth/suspension-notice';
import { handleWorldCallback } from '@/lib/passport/signin';
import { SITE_ID } from '@/lib/site/registry';
import { createServerClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest): Promise<NextResponse> {
  // Bunnyverse (owner, 2026-10-28): the hub and anime builds land Google and Discord through the shared world handler
  // (OAuth sessions only, the membership stamp, the basePath of the build). The kpop build runs the code below, unchanged.
  if (SITE_ID !== 'kpop') return handleWorldCallback(request);

  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  // Same-site paths only: anything else (another host, a scheme) becomes '/'.
  const returnTo = safeReturnTo(searchParams.get('returnTo'));

  // AD-4: a suspended sign-in is refused by Auth itself (ban_duration), which comes back here with no code: same page as before.
  if (searchParams.get('error_code') === 'user_banned') {
    return NextResponse.redirect(new URL('/banned', request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const supabase = await createServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error('Auth callback error:', error.message);
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Check if profile exists
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, banned_at')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile) {
    // No profile yet - send to onboarding
    const onboardingUrl = new URL('/onboarding', request.url);
    onboardingUrl.searchParams.set('returnTo', returnTo);
    return NextResponse.redirect(onboardingUrl);
  }

  // Check if user is banned
  if (profile.banned_at) {
    await supabase.auth.signOut();
    const res = NextResponse.redirect(new URL('/banned', request.url));
    const notice = await suspensionNotice(user.id, profile.banned_at as string);
    if (notice) res.cookies.set(NOTICE_COOKIE, notice, NOTICE_OPTIONS);
    return res;
  }

  // Profile exists - redirect to intended destination
  return NextResponse.redirect(new URL(returnTo, request.url));
}
