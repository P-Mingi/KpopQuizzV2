import { NextResponse } from 'next/server';

import { spoilerColumnsFor } from '@/lib/quiz/site-insert';
import { SITE_ID } from '@/lib/site/registry';
import { createServerClient, createServiceRoleClient } from '@/lib/supabase/server';
import { validateQuestions } from '@/lib/quiz-validation';
import { onQuizChanged } from '@/lib/seo/quiz-freshness';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';

import type { NextRequest } from 'next/server';

/** The slug of a quiz's embedded group (PostgREST returns an object or a one-row array). */
function groupSlugOf(groups: unknown): string | null {
  const g = Array.isArray(groups) ? groups[0] : groups;
  return g && typeof g === 'object' && typeof (g as { slug?: unknown }).slug === 'string' ? (g as { slug: string }).slug : null;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Verify ownership
  const { data: existing } = await supabase
    .from('quizzes')
    .select('id, creator_id, slug, status, groups(slug)')
    .eq('id', id)
    .single();

  if (!existing || existing.creator_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (existing.status === 'removed') {
    return NextResponse.json({ error: 'Cannot edit a removed quiz' }, { status: 403 });
  }

  // Parse body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (typeof body !== 'object' || body === null) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;

  // Validate
  const errors: string[] = [];

  if (typeof input.title !== 'string' || input.title.trim().length < 5) {
    errors.push('Title must be at least 5 characters');
  }
  if (typeof input.title === 'string' && input.title.length > 100) {
    errors.push('Title must be at most 100 characters');
  }

  const validTypes = ['multiple_choice', 'true_false', 'guess_from_clues', 'image', 'intruder'];
  if (typeof input.quiz_type !== 'string' || !validTypes.includes(input.quiz_type)) {
    errors.push('Invalid quiz type');
  }

  const validDifficulties = ['easy', 'medium', 'hard'];
  if (input.difficulty !== undefined && (typeof input.difficulty !== 'string' || !validDifficulties.includes(input.difficulty))) {
    errors.push('Invalid difficulty');
  }

  if (typeof input.group_id !== 'number') {
    errors.push('A group must be selected');
  }

  if (!Array.isArray(input.questions)) {
    errors.push('Questions must be an array');
  } else {
    const qErrors = validateQuestions(input.questions, input.quiz_type as string);
    errors.push(...qErrors);
  }

  if (typeof input.settings !== 'object' || input.settings === null) {
    errors.push('Settings are required');
  }

  if (errors.length > 0) {
    return NextResponse.json({ error: 'Validation error', details: errors }, { status: 400 });
  }

  // Cover image: prefer explicit value from the body, fall back to the
  // first-question auto-populate for image/intruder types.
  let coverImageUrl: string | null = null;
  if (typeof input.cover_image_url === 'string' && input.cover_image_url.trim().length > 0) {
    coverImageUrl = input.cover_image_url.trim();
  } else if (input.quiz_type === 'image' && Array.isArray(input.questions) && input.questions.length > 0) {
    const firstQ = input.questions[0] as Record<string, unknown>;
    if (typeof firstQ.image_url === 'string') coverImageUrl = firstQ.image_url;
  } else if (input.quiz_type === 'intruder' && Array.isArray(input.questions) && input.questions.length > 0) {
    const firstQ = input.questions[0] as Record<string, unknown>;
    if (Array.isArray(firstQ.options) && firstQ.options.length > 0) {
      const firstOpt = firstQ.options[0] as Record<string, unknown>;
      if (typeof firstOpt.image_url === 'string') coverImageUrl = firstOpt.image_url;
    }
  }

  // An edit changes the questions, so a world build recomputes the spoiler level from their tags (as create does,
  // never from the client). kpopquiz.org has no such columns to write: its update payload stays as it is.
  const spoilerLevel = SITE_ID === 'kpop' ? {} : await spoilerColumnsFor(supabase, input.group_id as number, input.questions);

  // Update - do NOT change slug
  const { error: updateError } = await supabase
    .from('quizzes')
    .update({
      group_id: input.group_id as number,
      title: (input.title as string).trim(),
      quiz_type: input.quiz_type as string,
      difficulty: (input.difficulty as string) || undefined,
      questions: input.questions,
      settings: input.settings,
      // SEO-2 P1 (A7-04): a file of public/idols (the seeded image quizzes' pictures, no recorded source) is never stored as a cover.
      cover_image_url: recordedPhotoOrNull(coverImageUrl),
      ...spoilerLevel,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (updateError) {
    console.error('Failed to update quiz:', updateError);
    return NextResponse.json({ error: 'Failed to update quiz', detail: updateError.message, code: updateError.code }, { status: 500 });
  }

  // SEO: the edited quiz page and the hubs it is listed on (the old group's and, when
  // the edit moved it, the new one's) show the edit now; IndexNow hears of it.
  if (existing.status === 'published') {
    const { data: newGroup } = await supabase.from('groups').select('slug').eq('id', input.group_id as number).maybeSingle();
    onQuizChanged('edited', existing.slug, [groupSlugOf(existing.groups), (newGroup as { slug: string } | null)?.slug]);
  }

  return NextResponse.json({ success: true, slug: existing.slug });
}

/**
 * DELETE /api/quiz/[id]
 * Owner-only soft delete (status='removed'), same shape the admin remove uses.
 * Anyone else gets 403; missing auth gets 401. Removed quizzes drop out of
 * browse/sitemap/queries and 404 their slug pages.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: existing } = await supabase
    .from('quizzes')
    .select('id, creator_id, status, slug, groups(slug)')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Quiz not found' }, { status: 404 });
  }
  if (existing.creator_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (existing.status === 'removed') {
    return NextResponse.json({ success: true, alreadyRemoved: true });
  }

  // The owner check above ran on the player's session. The write runs on the service role: the only SELECT policy of
  // quizzes shows published rows, and Postgres checks it on the updated row, so a player's own update to 'removed'
  // was refused ("new row violates row-level security policy", seen on 2026-11-03). Still scoped to this creator.
  const { error: removeError } = await createServiceRoleClient()
    .from('quizzes')
    .update({ status: 'removed', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('creator_id', user.id);

  if (removeError) {
    console.error('Failed to delete own quiz:', removeError);
    return NextResponse.json({ error: 'Failed to delete quiz' }, { status: 500 });
  }

  // SEO: the quiz page answers 404 now (not after its hour of ISR), it leaves its hub,
  // /new and the sitemap, and IndexNow hears of the removal.
  onQuizChanged('removed', existing.slug, [groupSlugOf(existing.groups)]);

  return NextResponse.json({ success: true });
}
