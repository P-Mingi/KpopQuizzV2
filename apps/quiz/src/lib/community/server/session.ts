// Who is calling (plan 6.2: "Every staff action requires an aal2 session"; 11.1 step 2). The verified user comes from
// `supabase.auth.getUser()` (never `getSession` alone); the assurance level from the auth server's own answer on that token.
// A staff route answers 404 to everyone who is not staff at aal2 (nothing tells a visitor the route exists).
// Tests replace the whole thing with `useTestSession`. Lane D (CMD).

import { CmError } from '../types';

import { cmUser } from './rpc';

import type { SiteId } from '../types';

export interface VerifiedUser {
  id: string;
  aal: 'aal1' | 'aal2';
}

export type SessionReader = () => Promise<VerifiedUser | null>;

let override: SessionReader | null = null;
/** A test (or local development) supplies the session. Never used by production code. */
export function useTestSession(reader: SessionReader | null): void {
  override = reader;
}

async function readSupabaseSession(): Promise<VerifiedUser | null> {
  const { createServerClient } = await import('@/lib/supabase/server');
  const supabase = await createServerClient();
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return { id: data.user.id, aal: aal?.currentLevel === 'aal2' ? 'aal2' : 'aal1' };
  } catch {
    return null;
  }
}

/** The verified user of this request, or null (signed out, a forged cookie, an auth error). */
export async function verifiedUser(): Promise<VerifiedUser | null> {
  return override ? override() : readSupabaseSession();
}

export type StaffGate = { ok: true; userId: string } | { ok: false; reason: 'signed_out' | 'not_staff' | 'aal1' };

/** Signed in, staff of at least one space of this site (or global staff), and at aal2. Not staff and aal1 are both refused as 404
 *  by the route; the reason is for the page that offers "Turn on two-step sign-in" to a moderator without TOTP. */
export async function staffGate(site: SiteId): Promise<StaffGate> {
  const u = await verifiedUser();
  if (!u) return { ok: false, reason: 'signed_out' };
  let staff = false;
  try {
    staff = (await cmUser(u.id).call('cm_viewer_state', { p_site: site })).is_staff;
  } catch {
    staff = false;
  }
  if (!staff) return { ok: false, reason: 'not_staff' };
  if (u.aal !== 'aal2') return { ok: false, reason: 'aal1' };
  return { ok: true, userId: u.id };
}

// F9 (security review): the Team refusal in TypeScript. SQL refuses a Team account in the preamble of every write RPC; the routes refuse it first, so no
// RPC, filter hit or email is made on its behalf. `assertNotTeam(userId)` is called by `route-kit.run` for every write route of lane D; lanes B and C call
// the same function at the top of their write handlers (or run their writes through `run`).

export type TeamChecker = (userId: string) => Promise<boolean>;

let teamOverride: TeamChecker | null = null;
/** A test replaces the check (null restores `isEditorialUser`). */
export function useTeamChecker(c: TeamChecker | null): void {
  teamOverride = c;
}

async function defaultTeamChecker(userId: string): Promise<boolean> {
  const { isEditorialUser } = await import('@/lib/editorial/accounts');
  return isEditorialUser(userId);
}

/** Throws the `team_account` error (403) for an editorial account. A failed check never blocks a fan: SQL still refuses the Team. */
export async function assertNotTeam(userId: string): Promise<void> {
  let team = false;
  try {
    team = await (teamOverride ?? defaultTeamChecker)(userId);
  } catch {
    team = false;
  }
  if (team) throw new CmError('team_account');
}
