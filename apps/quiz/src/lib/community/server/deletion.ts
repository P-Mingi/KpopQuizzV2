// COMMUNITY-1, lane C (CMC). Under 13 (owner decision O-2): the community is locked and the EXISTING passport deletion starts, with
// its 7-day cancel window and its neutral notice. No new deletion path: the same `passport_request_deletion` RPC and signOut as
// `lib/passport/deletion/account.ts`, called by the onboarding route when `cm_onboard` answers `start_deletion`.
// Never logged: an address, a username, a user id.

import { defer } from '@/lib/passport/api-util';
import { sendDeletionNotice } from '@/lib/passport/email/notice';
import { signOut } from '@/lib/passport/signout';

import type { SiteId } from '@/lib/site/types';

export interface DeletionStart { runAfter: string }

/**
 * Records the deletion request (keep quizzes: off, the account of a child under 13 keeps nothing), signs the fan out of every
 * device, and sends the neutral notice. Returns the date the deletion runs, or null when it could not be recorded (the route
 * still answers: the fan is locked either way, and support sees the log line).
 */
export async function startUnder13Deletion(userId: string, site: SiteId): Promise<DeletionStart | null> {
  const { createServerClient, createServiceRoleClient } = await import('@/lib/supabase/server');
  const { data, error } = await createServiceRoleClient().rpc('passport_request_deletion', { p_user: userId, p_from_site: site, p_keep_quizzes: false });
  if (error || typeof data !== 'string') {
    console.info(`[community] under13 deletion not recorded ${site}`);
    return null;
  }
  const runAfter = new Date(data).toISOString();
  // The address is read BEFORE the sign-out: a global sign-out clears the session that `getUser` reads (security review F6), the same order as the passport flow.
  const email = (await (await createServerClient()).auth.getUser().catch(() => null))?.data.user?.email ?? null;
  try {
    await signOut(await createServerClient(), 'global', site);
  } catch {
    console.info(`[community] under13 signout failed ${site}`);
  }
  if (email) defer(() => sendDeletionNotice(email, runAfter, undefined, undefined, site));
  console.info(`[community] under13 deletion started ${site}`);
  return { runAfter };
}
