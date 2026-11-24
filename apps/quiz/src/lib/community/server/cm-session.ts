// COMMUNITY-1, lane C (CMC). The verified user of a community request (plan 11.14 `session.ts`).
// `getUser()` asks the auth server, never `getSession()` alone. Server only; tests mock this module.

export type AuthLevel = 'aal1' | 'aal2';

export interface CmUser { id: string; email: string | null; confirmed: boolean; lastSignInAt: string | null }

/** The signed-in user of the request, or null. A failure to reach auth is "not signed in" (fail closed). */
export async function verifiedUser(): Promise<CmUser | null> {
  try {
    const { createServerClient } = await import('@/lib/supabase/server');
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    return { id: user.id, email: user.email ?? null, confirmed: Boolean(user.email_confirmed_at), lastSignInAt: user.last_sign_in_at ?? null };
  } catch {
    return null;
  }
}

/** Staff routes need aal2 (lane D); kept here so the level is read in one place. */
export async function authLevel(): Promise<AuthLevel> {
  try {
    const { createServerClient } = await import('@/lib/supabase/server');
    const supabase = await createServerClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return data?.currentLevel === 'aal2' ? 'aal2' : 'aal1';
  } catch {
    return 'aal1';
  }
}
