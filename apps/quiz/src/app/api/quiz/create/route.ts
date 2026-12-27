import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { createServerClient, createServiceRoleClient } from '@/lib/supabase/server';
import { generateSlug } from '@/lib/utils';
import { avoidHubSlug } from '@/lib/seo/hub-slugs';
import { COMMUNITY_FEATURES_ENABLED } from '@/lib/features';
import { onQuizChanged } from '@/lib/seo/quiz-freshness';
import { validateQuestions } from '@/lib/quiz-validation';
import { sanitizeCreatorNote } from '@/lib/quiz/creator-note';
import { awardXpForSite } from '@/lib/passport/xp';
import { insertQuizForSite } from '@/lib/quiz/site-insert';
import { SITE_ID } from '@/lib/site/registry';
import { forSite, withSite } from '@/lib/site/scope';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const supabase = await createServerClient();

  // 1. Auth check
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 2. Parse body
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

  // 3. Validate
  const errors: string[] = [];

  // Title
  if (typeof input.title !== 'string' || input.title.trim().length < 5) {
    errors.push('Title must be at least 5 characters');
  }
  if (typeof input.title === 'string' && input.title.length > 100) {
    errors.push('Title must be at most 100 characters');
  }

  // Quiz type
  const validTypes = ['multiple_choice', 'true_false', 'guess_from_clues', 'image', 'intruder'];
  if (typeof input.quiz_type !== 'string' || !validTypes.includes(input.quiz_type)) {
    errors.push('Invalid quiz type');
  }

  // Difficulty
  const validDifficulties = ['easy', 'medium', 'hard'];
  if (input.difficulty !== undefined && (typeof input.difficulty !== 'string' || !validDifficulties.includes(input.difficulty))) {
    errors.push('Invalid difficulty');
  }

  // Language (Q-B2) - optional, must be in the allowed set (mirrors migration 116)
  const validLanguages = ['en', 'ko', 'tr', 'pt', 'es', 'id', 'ja', 'fr', 'de', 'other'];
  if (input.language !== undefined && (typeof input.language !== 'string' || !validLanguages.includes(input.language))) {
    errors.push('Invalid language');
  }

  // Group
  if (input.group_id === undefined && (typeof input.group_name !== 'string' || input.group_name.trim().length < 2)) {
    errors.push('A group must be selected or typed');
  }

  // Questions
  if (!Array.isArray(input.questions)) {
    errors.push('Questions must be an array');
  } else {
    const qErrors = validateQuestions(input.questions, input.quiz_type as string);
    errors.push(...qErrors);
  }

  // Settings
  if (typeof input.settings !== 'object' || input.settings === null) {
    errors.push('Settings are required');
  }

  if (errors.length > 0) {
    return NextResponse.json({
      error: 'Validation error',
      details: errors,
      received_quiz_type: input.quiz_type,
      received_group_id: input.group_id,
      received_group_name: input.group_name,
    }, { status: 400 });
  }

  // 4. Resolve group
  let groupId: number;

  if (typeof input.group_id === 'number') {
    groupId = input.group_id;
    // Run O1: a build that is not kpop only files a quiz under a group of its own site (kpop: unchanged).
    if (SITE_ID !== 'kpop') {
      const { data: ownGroup } = await forSite(supabase.from('groups').select('id').eq('id', groupId)).maybeSingle();
      if (!ownGroup) return NextResponse.json({ error: 'Unknown group' }, { status: 400 });
    }
  } else {
    const groupName = (input.group_name as string).trim();

    // Check if group already exists (case-insensitive)
    const { data: existingGroup } = await forSite(supabase
      .from('groups')
      .select('id'))
      .ilike('name', groupName)
      .maybeSingle();

    if (existingGroup) {
      groupId = existingGroup.id;
    } else {
      // Create custom group
      let groupSlug = groupName
        .toLowerCase()
        .replace(/[()]/g, '')
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);

      // Ensure slug uniqueness
      const { data: slugCheck } = await supabase
        .from('groups')
        .select('id')
        .eq('slug', groupSlug)
        .maybeSingle();

      if (slugCheck) {
        let suffix = 2;
        while (true) {
          const candidate = `${groupSlug}-${suffix}`;
          const { data: check } = await supabase
            .from('groups')
            .select('id')
            .eq('slug', candidate)
            .maybeSingle();
          if (!check) {
            groupSlug = candidate;
            break;
          }
          suffix++;
        }
      }

      const { data: newGroup, error: groupError } = await supabase
        .from('groups')
        .insert(withSite({
          name: groupName,
          slug: groupSlug,
          fandom_name: 'fan',
          display_color: '#F1EFE8',
          text_color: '#444441',
          is_custom: true,
          needs_review: true,
          created_by_user: true,
        }))
        .select('id')
        .single();

      if (groupError) {
        console.error('Failed to create group:', groupError);
        return NextResponse.json({ error: 'Failed to create group' }, { status: 500 });
      }
      groupId = newGroup.id;
    }
  }

  // The group's slug: the hub the new quiz is listed on (revalidated after publish)
  // and the base of the slug of a title with no Latin letter.
  const { data: groupRow } = await supabase.from('groups').select('slug').eq('id', groupId).maybeSingle();
  const groupSlug = (groupRow as { slug: string } | null)?.slug ?? null;

  // 5. Generate unique slug
  const title = (input.title as string).trim();
  let slug = generateSlug(title);
  // A title with no Latin letter (Korean, Japanese) has no slug of its own: name the
  // URL after the group ("bts-fan-quiz", then "-2"...), never "quiz-<timestamp>".
  if (!slug) slug = `${groupSlug ?? 'kpop'}-fan-quiz`;
  // SEO Mission 2 (rulebook 1.6): never "{group}-quiz", "{group}-test" or "{group}-trivia",
  // the URLs of the hubs' query ("BTS quiz" gives bts-fan-quiz). A failed group read counts
  // as a group: the slug then only gains "-fan", it never takes a hub's name.
  slug = await avoidHubSlug(slug, async (candidate) => {
    if (candidate === groupSlug) return true;
    const { data, error } = await supabase.from('groups').select('id').eq('slug', candidate).maybeSingle();
    return Boolean(data) || Boolean(error);
  });

  const { data: slugCheck } = await supabase
    .from('quizzes')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();

  if (slugCheck) {
    // Append number suffix
    let suffix = 2;
    let candidateSlug = `${slug}-${suffix}`;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { data: check } = await supabase
        .from('quizzes')
        .select('id')
        .eq('slug', candidateSlug)
        .maybeSingle();
      if (!check) {
        slug = candidateSlug;
        break;
      }
      suffix++;
      candidateSlug = `${slug}-${suffix}`;
    }
  }

  // Optional manual cover override. When present, it wins over the
  // auto-populate logic in create_quiz_bypass (see migration 048).
  let manualCoverUrl: string | null = null;
  if (typeof input.cover_image_url === 'string' && input.cover_image_url.trim().length > 0) {
    // SEO-2 P1 (A7-04): a file of public/idols (no recorded source) is never stored as a cover.
    manualCoverUrl = recordedPhotoOrNull(input.cover_image_url.trim());
  }

  // 6. Insert quiz via RPC to bypass PostgREST schema cache constraint validation.
  //    The RPC is SECURITY DEFINER + "bypass" semantics, so it runs through the
  //    service-role client and EXECUTE is revoked from anon/authenticated. All
  //    auth + validation above (steps 1-5) gates who can reach this call.
  //    creator_id is taken from the verified session, not from client input.
  // SEO indexguard PART 4: sanitize the optional creator note at the write boundary
  // (strip HTML, collapse whitespace, cap length) before it lands in settings jsonb.
  // It is rendered on the page + folded into <meta description>, so it must be clean.
  const rawSettings = input.settings as Record<string, unknown>;
  const cleanNote = sanitizeCreatorNote(rawSettings.creator_note);
  const settings: Record<string, unknown> = { ...rawSettings };
  if (cleanNote) settings.creator_note = cleanNote; else delete settings.creator_note;

  const admin = createServiceRoleClient();
  const quizData = {
    creator_id: user.id,
    group_id: groupId,
    title,
    slug,
    quiz_type: input.quiz_type as string,
    difficulty: (input.difficulty as string) || 'medium',
    language: (input.language as string) || 'en',
    questions: input.questions,
    settings,
    question_count: (input.questions as unknown[]).length,
    cover_image_url: manualCoverUrl,
  };
  // Run O1: kpop keeps the rpc as it is; another site inserts the row itself, with its site_id and its spoiler level
  // (the rpc cannot name a site, and trg_quizzes_site_guard compares the quiz's site with the group's).
  const { data: quizResult, error: quizError } = SITE_ID === 'kpop'
    ? await admin.rpc('create_quiz_bypass', { p_data: quizData })
    : await insertQuizForSite(admin, SITE_ID, quizData);

  if (quizError) {
    console.error('Failed to create quiz:', quizError);
    return NextResponse.json({ error: 'Failed to create quiz', detail: quizError.message, code: quizError.code }, { status: 500 });
  }

  const quiz = quizResult as { id: string; slug: string };

  // SEO: the new quiz is on /new, its hub and the sitemap now, and IndexNow hears
  // of it once the response is sent (lib/seo/quiz-freshness.ts). Never blocks.
  onQuizChanged('published', quiz.slug, [groupSlug]);
  // The creator's passport lists it now too: /u/<username> is static for an hour. A failure never touches the publish.
  try {
    const { data: creator } = await admin.from('profiles').select('username').eq('id', user.id).maybeSingle();
    const name = (creator as { username?: string | null } | null)?.username;
    if (name) revalidatePath(`/u/${name}`);
  } catch (err) {
    console.error('[quiz/create] passport refresh failed:', err instanceof Error ? err.message : err);
  }

  // M1.11 - fan out a followed_new_quiz notification to the creator's followers.
  // Flag-gated here (the env kill-switch lives in TS); the actual fan-out is one
  // set-based, capped, de-duped SQL statement (no per-follower round trips). Never
  // blocks creation.
  if (COMMUNITY_FEATURES_ENABLED) {
    try {
      await admin.rpc('fanout_followed_new_quiz', {
        p_creator_id: user.id, p_quiz_id: quiz.id, p_quiz_title: title, p_quiz_slug: quiz.slug,
      });
    } catch (err) {
      console.error('followed_new_quiz fan-out failed:', err);
    }
  }

  // H9 - basic NSFW / cover moderation. Every *user-uploaded* cover (one living
  // in the public upload bucket) is queued into the EXISTING report/admin-removal
  // pipeline so a human reviews it - "moderated, not unmoderated". Group default
  // covers are trusted and skipped. We deliberately avoid a client-side ML model
  // (nsfwjs/tensorflow) here so the perf-sensitive creation funnel stays lean:
  // no multi-MB model in the bundle or fetched on upload. The admin dashboard
  // already surfaces pending reports, and the auto-flag trigger (>=5) still applies.
  // Q-B6: also covers user-uploaded PER-QUESTION images (image + intruder types),
  // which land in the same quiz-images bucket via /api/quiz/upload-image. One
  // report per quiz is enough for a human to review all of its uploaded images.
  const coverIsUserUpload = !!manualCoverUrl && manualCoverUrl.includes('/quiz-images/');
  const questionsHaveUserImage =
    (input.quiz_type === 'image' || input.quiz_type === 'intruder') &&
    JSON.stringify(input.questions ?? []).includes('/quiz-images/');
  if (coverIsUserUpload || questionsHaveUserImage) {
    const { error: modError } = await supabase.from('reports').insert(withSite({
      quiz_id: quiz.id,
      reporter_id: null,
      reason: 'other',
      details: '[Auto] User-uploaded image(s) queued for moderation review.',
    }));
    if (modError) console.error('Image moderation queue insert failed:', modError.message);
  }

  // Award XP for creating a quiz. The same profile read powers the post-publish
  // creator-progress nudge (Q-B4): total_quizzes_created is post-increment here
  // (the insert trigger already ran), and total_plays_received drives the
  // plays-based Creator tier countdown once a creator is past 10 quizzes.
  let creatorStats: { quizzes_created: number; plays_received: number } | null = null;
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('total_quizzes_created, total_plays_received')
      .eq('id', user.id)
      .single();

    if (profile) {
      creatorStats = {
        quizzes_created: profile.total_quizzes_created ?? 0,
        plays_received: profile.total_plays_received ?? 0,
      };
    }

    const isFirst = profile && profile.total_quizzes_created <= 1;
    const xpAmount = isFirst ? 75 : 25; // 25 base + 50 first-time bonus
    // award_xp is server-only post-revoke - service role bypasses the grant
    // check. xpAmount is computed here from validated DB state, never trusted
    // from the client. Run O1: kpop calls award_xp with these very arguments,
    // another site adds to its own world_memberships.xp (award_world_xp).
    await awardXpForSite(SITE_ID, user.id, xpAmount, 'create', admin);
  } catch (err) {
    // XP award is non-critical, don't fail the request
    console.error('Failed to award XP:', err);
  }

  return NextResponse.json({ id: quiz.id, slug: quiz.slug, creator_stats: creatorStats });
}
