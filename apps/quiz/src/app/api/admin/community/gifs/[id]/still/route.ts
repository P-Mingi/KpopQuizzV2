import { requireAdmin } from '@/lib/admin/guard';
import { adminGifStill } from '@/lib/community/server/admin-gifs';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 17.8): the owner sees the still of a blocked GIF (by block id), so a wrong block can be judged. no-store, noindex.
export const dynamic = 'force-dynamic';

interface P { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: P): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return adminGifStill((await params).id, gate.user.id);
}

export async function POST(): Promise<Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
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

export async function DELETE(): Promise<Response> {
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

