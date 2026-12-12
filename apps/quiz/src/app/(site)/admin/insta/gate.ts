// INSTA-1 lane C: the door of the panel's server actions (pages and routes call requireAdmin themselves: the admin lock's static test reads their text). It checks BOTH the flag and the admin lock (ADMIN-1, lib/admin/guard.ts), because a layout is not re-run on a client
// navigation and a server action is a public POST endpoint: every mutation re-checks.
//   actionGate()  server actions: the flag, then requireAdmin('check') (aal2 admin or nothing); answers a refusal instead of throwing
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';
import { instaDb } from '@/lib/insta/store';

import type { Db } from '@/lib/insta/store';

export type ActionGate = { readonly ok: true; readonly adminId: string; readonly db: Db } | { readonly ok: false; readonly message: string };

export async function actionGate(): Promise<ActionGate> {
  if (!instaEnabled()) return { ok: false, message: 'Le panneau Instagram est désactivé.' };
  const ctx = await requireAdmin('check');
  if (!ctx) return { ok: false, message: 'Accès refusé.' };
  return { ok: true, adminId: ctx.user.id, db: instaDb() };
}

