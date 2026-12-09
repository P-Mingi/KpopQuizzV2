// ADS-READY-1 part B: is this account a Team (editorial) account, for the side ad test. It is NOT lib/editorial/accounts.ts isEditorialUser, which answers
// "no" when the UX v12 flag is off, when the table is missing or when the read fails (right for a badge, wrong for a rule that must fail closed). Here:
//   - no flag: the table is read whatever UX v12 says;
//   - table missing (SQL not applied): there is no Team account yet, so false;
//   - any other read error: throws, and the route answers "not eligible" (unknown is never "guest").
// Not cached: it runs once per tab and only for a signed in visitor.
import { createServiceRoleClient } from '@/lib/supabase/server';
import { isMissingTable } from '@/lib/ux-v1/p8/features';

export async function isTeamAccountStrict(userId: string): Promise<boolean> {
  const svc = createServiceRoleClient();
  const { data, error, status } = await svc.from('editorial_accounts').select('user_id').eq('user_id', userId).eq('active', true).limit(1);
  if (error) {
    if (isMissingTable(error, status)) return false;
    throw new Error('team_lookup_failed');
  }
  return (data ?? []).length > 0;
}
