import { NextResponse } from 'next/server';

import { SITE_ID } from '@/lib/site/registry';
import { journaled } from '@/lib/admin/journal';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { changedQuizOf } from '@/lib/seo/changed-quiz';
import { onQuizChanged } from '@/lib/seo/quiz-freshness';
import { forSite } from '@/lib/site/scope';

import type { NextRequest } from 'next/server';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;

  const adminDb = createServiceRoleClient();

  // Run O1: only a quiz of the build's site (a no-op on kpop with SITE_SCOPE off).
  const { data: removed, error: quizError } = await forSite(adminDb
    .from('quizzes')
    .update({ status: 'removed', updated_at: new Date().toISOString() }))
    .eq('id', id)
    .select('slug, groups(slug)')
    .maybeSingle();

  if (quizError) {
    return NextResponse.json({ error: 'Failed to remove quiz' }, { status: 500 });
  }

  // The quiz page answers 404 now, and its hub, /new and the sitemap drop it now (P1b): the row of a quiz is cached under its
  // own tag, so without this the page stays served until its cache entry is an hour old.
  const quiz = changedQuizOf(removed);
  if (quiz) onQuizChanged('removed', quiz.slug, [quiz.groupSlug]);

  await forSite(adminDb
    .from('reports')
    .update({ status: 'resolved' }))
    .eq('quiz_id', id)
    .eq('status', 'pending');

  return journaled(NextResponse.json({ success: true }), gate.user.id, { action: 'quiz.remove', type: 'quiz', id, site: SITE_ID });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
