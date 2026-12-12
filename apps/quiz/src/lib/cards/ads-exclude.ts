// ADS-READY-1 (lane B, review fix 6): no ad for an admin and no ad for a Team account (spec rule that applies everywhere). One answer for the three places that
// decide: readAdsContext (the binder banner and the rewarded button are not drawn), the ad ticket route (no ticket, same error as ads off) and any later one.
import { isListedAdminId } from '@/lib/admin/list';
import { isEditorialUser } from '@/lib/editorial/accounts';

/** True for a listed admin, second factor or not, and for an active Team (editorial) account. Owner decision of 2026-12-08 (ADS-READY-1 point 9): no admin
 * ever sees an ad, because an admin's click on an ad is an invalid click for Google; the bare list is read for this one answer only (no ad), never to grant
 * anything (admin-lock.static.test.ts allows this read and pins its form). A signed out visitor gets ads as before. A failed list read or Team lookup counts
 * as "no ad" (fail closed). */
export async function adsOffFor(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try { if (isListedAdminId(userId)) return true; } catch { return true; }
  try { return await isEditorialUser(userId); } catch { return true; }
}
