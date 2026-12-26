import { NextResponse } from 'next/server';

import { journaled } from '@/lib/admin/journal';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { quizzesOfAccount } from '@/lib/admin/account-quizzes';
import { authBan, banDuration } from '@/lib/admin/suspensions';
import { onQuizzesChanged } from '@/lib/seo/quiz-freshness';

import type { NextRequest } from 'next/server';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;

  const adminDb = createServiceRoleClient();

  const { error: banError } = await adminDb
    .from('profiles')
    .update({ banned_at: new Date().toISOString() })
    .eq('id', id);

  if (banError) {
    return NextResponse.json({ error: 'Failed to ban user' }, { status: 500 });
  }

  // The sign-in is blocked too, with no end, so a signed-in session cannot be renewed. The answer stays the one of before.
  if (!(await authBan(adminDb, id, banDuration(null)))) console.error('admin ban: the sign-in could not be blocked');

  // Read before the write: the published quizzes of the account are the ones whose pages are live.
  const live = await quizzesOfAccount(adminDb, id, 'published');

  const { error: quizzesError } = await adminDb
    .from('quizzes')
    .update({ status: 'removed' })
    .eq('creator_id', id);

  // Their pages answer 404 now, and the hubs, /new and the sitemap drop them now (P1b): the row of a quiz is cached under
  // its own tag, so without this each page stays served until its cache entry is an hour old. Not when the update failed:
  // no page changed, and IndexNow is only told of a page that changed. The answer is the one of before either way.
  if (!quizzesError) onQuizzesChanged('removed', live);

  return journaled(NextResponse.json({ success: true }), gate.user.id, { action: 'user.ban', type: 'user', id });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
