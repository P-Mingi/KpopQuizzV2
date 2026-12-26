import { NextResponse } from 'next/server';

import { SITE_ID } from '@/lib/site/registry';
import { journaled } from '@/lib/admin/journal';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { forSite } from '@/lib/site/scope';

import type { NextRequest } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const validDifficulties = ['easy', 'medium', 'hard'];

  if (typeof input.difficulty !== 'string' || !validDifficulties.includes(input.difficulty)) {
    return NextResponse.json({ error: 'Invalid difficulty' }, { status: 400 });
  }

  const adminDb = createServiceRoleClient();

  // Run O1: only a quiz of the build's site (a no-op on kpop with SITE_SCOPE off).
  const { error } = await forSite(adminDb
    .from('quizzes')
    .update({ difficulty: input.difficulty, updated_at: new Date().toISOString() }))
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'Failed to update difficulty' }, { status: 500 });
  }

  return journaled(NextResponse.json({ success: true }), gate.user.id, { action: 'quiz.difficulty', type: 'quiz', id, site: SITE_ID });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
