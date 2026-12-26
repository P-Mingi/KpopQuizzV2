// AD-1: a task that writes and can also be started by hand by the admin (the cron routes with an admin door, the manual daily
// publish). Called after the route's own gate: the scheduled run (cron secret) records nothing, the admin's run records a line.
import { requireAdmin } from '@/lib/admin/guard';
import { logAdminAction } from '@/lib/admin/journal';
import { isCronAuthorized } from '@/lib/cron-auth';

export async function journalManualRun(req: Parameters<typeof isCronAuthorized>[0], action: string): Promise<void> {
  if (isCronAuthorized(req)) return;
  const admin = await requireAdmin('check');
  if (admin) await logAdminAction(admin.user.id, { action });
}
