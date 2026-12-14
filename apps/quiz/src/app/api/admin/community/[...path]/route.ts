import { requireAdmin } from '@/lib/admin/guard';
import { adminDispatch } from '@/lib/community/server/admin-handlers';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 6.5): the owner console API. Every method runs the admin lock first (404 for everyone but a listed admin at aal2), then
// the dispatcher, which checks the Origin of a write and answers the contract's errors. One handler per method so the lock test reads it.
export const dynamic = 'force-dynamic';

interface P { params: Promise<{ path: string[] }> }

export async function GET(req: NextRequest, { params }: P): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return adminDispatch('GET', req, (await params).path, gate.user.id);
}

export async function POST(req: NextRequest, { params }: P): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return adminDispatch('POST', req, (await params).path, gate.user.id);
}

export async function PATCH(req: NextRequest, { params }: P): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return adminDispatch('PATCH', req, (await params).path, gate.user.id);
}

export async function DELETE(req: NextRequest, { params }: P): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return adminDispatch('DELETE', req, (await params).path, gate.user.id);
}

export async function PUT(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

export async function HEAD(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return new Response(null, { status: 404 });
}

export async function OPTIONS(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return new Response(null, { status: 404 });
}
