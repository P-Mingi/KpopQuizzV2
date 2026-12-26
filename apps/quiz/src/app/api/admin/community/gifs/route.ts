import { journaled } from '@/lib/admin/journal';
import { requireAdmin } from '@/lib/admin/guard';
import { adminGifs } from '@/lib/community/server/admin-gifs';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 17.8): the GIFs tab of the owner console: blocked GIFs, blocked search words, the test box. Admin lock first, then the flag.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return adminGifs('GET', req, gate.user.id);
}

export async function POST(req: NextRequest): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return journaled(await adminGifs('POST', req, gate.user.id), gate.user.id, { action: 'gif.add' });
}

export async function DELETE(req: NextRequest): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return journaled(await adminGifs('DELETE', req, gate.user.id), gate.user.id, { action: 'gif.delete' });
}

export async function PUT(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

export async function HEAD(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

export async function OPTIONS(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

