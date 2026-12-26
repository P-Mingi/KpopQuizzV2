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
  const { data: restored, error } = await forSite(adminDb
    .from('quizzes')
    .update({ status: 'published', report_count: 0, updated_at: new Date().toISOString() }))
    .eq('id', id)
    .select('slug, groups(slug)')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'Failed to restore quiz' }, { status: 500 });
  }

  // The quiz page is back now, with its hub, /new and the sitemap (P1b): a "not found" read while the quiz was removed is
  // cached under the quiz's own tag, so without this the page stays a 404 until that entry is an hour old.
  const quiz = changedQuizOf(restored);
  if (quiz) onQuizChanged('published', quiz.slug, [quiz.groupSlug]);

  return journaled(NextResponse.json({ success: true }), gate.user.id, { action: 'quiz.restore', type: 'quiz', id, site: SITE_ID });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
