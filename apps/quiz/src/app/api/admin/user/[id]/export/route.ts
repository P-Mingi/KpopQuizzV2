// AD-4: the data of one account as a JSON download, for a player who asks. Admin only, journaled, never cached.
import { NextResponse } from 'next/server';

import { adminNotFound, ADMIN_RESPONSE_HEADERS, requireAdmin } from '@/lib/admin/guard';
import { logAdminAction } from '@/lib/admin/journal';
import { exportAccount } from '@/lib/admin/players';
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  const data = await exportAccount(createServiceRoleClient(), id);
  if (!data) return adminNotFound();
  await logAdminAction(gate.user.id, { action: 'user.export', type: 'user', id });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { ...ADMIN_RESPONSE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Referrer-Policy': 'no-referrer', 'Content-Disposition': `attachment; filename="compte-${id}.json"` },
  });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const POST = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
