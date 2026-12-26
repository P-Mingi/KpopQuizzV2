import { NextResponse } from 'next/server';

import { journaled } from '@/lib/admin/journal';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { quizzesOfAccount } from '@/lib/admin/account-quizzes';
import { authBan, hasOpenSuspension } from '@/lib/admin/suspensions';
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

  const { error: unbanError } = await adminDb
    .from('profiles')
    .update({ banned_at: null })
    .eq('id', id);

  if (unbanError) {
    return NextResponse.json({ error: 'Failed to unban user' }, { status: 500 });
  }

  // The sign-in opens again only when no suspension is still open on the account: that one is lifted from its own page or at its end.
  if (!(await hasOpenSuspension(adminDb, id)) && !(await authBan(adminDb, id, 'none'))) console.error('admin unban: the sign-in could not be opened');

  // Read before the write: the removed quizzes of the account are the ones this publishes again.
  const back = await quizzesOfAccount(adminDb, id, 'removed');

  const { error: quizzesError } = await adminDb
    .from('quizzes')
    .update({ status: 'published' })
    .eq('creator_id', id)
    .eq('status', 'removed');

  // Their pages are back now, with the hubs, /new and the sitemap (P1b): a "not found" read while a quiz was removed is
  // cached under the quiz's own tag, so without this each page stays a 404 until that entry is an hour old. Not when the
  // update failed: no page changed, and IndexNow is only told of a page that changed. The answer is the one of before.
  if (!quizzesError) onQuizzesChanged('published', back);

  return journaled(NextResponse.json({ success: true }), gate.user.id, { action: 'user.unban', type: 'user', id });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
