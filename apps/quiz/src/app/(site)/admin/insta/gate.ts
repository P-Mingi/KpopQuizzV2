// INSTA-1 lane C: the three doors of the panel. Each one checks BOTH the flag and the admin lock (ADMIN-1, lib/admin/guard.ts), because a layout is not re-run on a client
// navigation and a server action is a public POST endpoint: every mutation re-checks.
//   pageGate()    pages and the layout: INSTA_ENABLED off is a 404 like any other flag-gated admin page; then requireAdmin() (404, or the MFA pages)
//   actionGate()  server actions: the flag, then requireAdmin('check') (aal2 admin or nothing); answers a refusal instead of throwing
//   routeGate()   route handlers under /admin/insta: the flag and requireAdmin('api'), the same 404 JSON for every refusal
import { notFound } from 'next/navigation';

import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';
import { instaDb } from '@/lib/insta/store';

import type { NextResponse } from 'next/server';
import type { Db } from '@/lib/insta/store';

export async function pageGate(): Promise<{ adminId: string }> {
  if (!instaEnabled()) notFound();
  const ctx = await requireAdmin();
  return { adminId: ctx.user.id };
}

export type ActionGate = { readonly ok: true; readonly adminId: string; readonly db: Db } | { readonly ok: false; readonly message: string };

export async function actionGate(): Promise<ActionGate> {
  if (!instaEnabled()) return { ok: false, message: 'Le panneau Instagram est désactivé.' };
  const ctx = await requireAdmin('check');
  if (!ctx) return { ok: false, message: 'Accès refusé.' };
  return { ok: true, adminId: ctx.user.id, db: instaDb() };
}

export type RouteGate = { readonly ok: true; readonly adminId: string; readonly db: Db } | { readonly ok: false; readonly res: NextResponse };

export async function routeGate(): Promise<RouteGate> {
  if (!instaEnabled()) return { ok: false, res: adminNotFound() };
  const gate = await requireAdmin('api');
  if (!gate.ok) return { ok: false, res: gate.res };
  return { ok: true, adminId: gate.user.id, db: instaDb() };
}
