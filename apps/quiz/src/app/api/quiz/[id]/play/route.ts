import { NextResponse } from 'next/server';

import { isUuid, setAnonCookie } from '@/lib/anon-claim';

import { createServerClient, createServiceRoleClient } from '@/lib/supabase/server';
import { notifyMilestone } from '@/lib/notifications';
import { getLevelInfo } from '@/lib/constants';
import { checkTierBadges } from '@/lib/badges/award';
import { recordTimeSample, timeSample } from '@/lib/quiz/time-stats';
import { PLAY_WINDOW_MS, allowPlay, playKey, plausibleTime, warnMissingIpSalt } from '@/lib/quiz/play-guard';
import { clientIp, ipHash } from '@/lib/passport/ticket';
import { LINK_COOKIE, recordLinkPlay } from '@/lib/creators/link-plays';
import { isUxV12 } from '@/lib/ux-v12';
import { ensureMembershipForWrite } from '@/lib/passport/membership';
import { awardXpForSite } from '@/lib/passport/xp';
import { SITE_ID } from '@/lib/site/registry';
import { forSite, siteScoped } from '@/lib/site/scope';

import type { NextRequest } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;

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

  const { score, total_questions, time_taken_seconds, max_score, per_question_times, anon_id } = body as Record<string, unknown>;

  if (typeof score !== 'number' || typeof total_questions !== 'number') {
    return NextResponse.json({ error: 'score and total_questions are required' }, { status: 400 });
  }

  // max_score is sent for guess_from_clues (questions * 3), defaults to total_questions
  const effectiveMaxScore = typeof max_score === 'number' && max_score > 0 ? max_score : total_questions;

  if (score < 0 || score > effectiveMaxScore) {
    return NextResponse.json({ error: 'Invalid score' }, { status: 400 });
  }

  const supabase = await createServerClient();
  // award_xp is server-only post-revoke. Held in a single service-role client
  // reused for every privileged call below. All XP amounts are computed here
  // from validated input (score, effectiveMaxScore, isFirstCompletion) -
  // client cannot specify amount.
  const admin = createServiceRoleClient();

  // Get player ID if authenticated (optional)
  const { data: { user } } = await supabase.auth.getUser();
  const playerId = user?.id ?? null;

  // Run O1: the quiz must belong to this build's site, else 404 before anything is recorded or awarded (record_play
  // routes by quizzes.site_id and the XP world is the build's, so a quiz of another site would mix the two worlds).
  // On the kpop build with SITE_SCOPE off no query is added and the response is today's.
  if (siteScoped()) {
    const { data: owned } = await forSite(supabase.from('quizzes').select('id').eq('id', id)).single();
    if (!owned) return NextResponse.json({ error: 'Quiz not found' }, { status: 404 });
  }

  // KQ-FIX-1 P6: 30 plays per 10 minutes per player (the user id, else the anon_id) and 300 per address (its salted hash,
  // never the raw address), in memory per instance (lib/quiz/play-guard.ts). Over either limit nothing is recorded.
  warnMissingIpSalt();
  if (!allowPlay(playKey(playerId, anon_id), ipHash(clientIp(request.headers)))) {
    return NextResponse.json(
      { error: 'Too many plays. Try again in a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(PLAY_WINDOW_MS / 1000) } },
    );
  }
  // KQ-FIX-1 P6: under 1 second per question the time is not a human run: stored as null, the play still counts.
  const timeTaken = plausibleTime(time_taken_seconds, total_questions);

  // L1 anti-farm: play XP is earned only on a user's FIRST completion of a given
  // quiz. Check for any prior plays row for this user+quiz BEFORE record_play
  // inserts this one. Replays still record (stats/percentile/badges) but earn 0
  // play XP, so quizzes cannot be farmed by replaying.
  let isFirstCompletion = true;
  if (playerId) {
    const { data: prior } = await supabase
      .from('plays')
      .select('id')
      .eq('quiz_id', id)
      .eq('player_id', playerId)
      .limit(1);
    isFirstCompletion = !prior || prior.length === 0;
  }

  // Run O1: the first write of a signed-in user on a non-kpop site makes its stamp there (no call on kpop).
  if (playerId) await ensureMembershipForWrite(supabase, SITE_ID);

  try {
    const { data, error } = await supabase.rpc('record_play', {
      p_quiz_id: id,
      p_player_id: playerId,
      p_score: score,
      p_total_questions: total_questions,
      p_time_taken_seconds: timeTaken,
    });

    if (error) {
      console.error('Failed to record play:', error);
      return NextResponse.json({ error: 'Failed to record play' }, { status: 500 });
    }

    const result = Array.isArray(data) ? data[0] : data;

    // Fetch quiz meta post-increment (used for badges, creator XP, and
    // milestone notifications - both authenticated and anonymous plays).
    const { data: quizData } = await supabase
      .from('quizzes')
      .select('difficulty, creator_id, play_count, title')
      .eq('id', id)
      .single();

    // Milestone notification (fires for ALL plays that hit a threshold,
    // regardless of whether the player was signed in).
    if (quizData && quizData.creator_id && quizData.creator_id !== playerId) {
      await notifyMilestone({
        creatorId: quizData.creator_id as string,
        quizId: id,
        quizTitle: (quizData.title as string) ?? '',
        playCount: quizData.play_count as number,
      });
    }

    // Award XP to the player if logged in
    let xpEarned = 0;
    let newXp: number | null = null;
    let leveledUp = false;
    let newLevel: number | null = null;
    let newLevelName: string | null = null;
    if (playerId) {
      // Play XP only on the first completion (anti-farm). Replays earn 0.
      if (isFirstCompletion) {
        let xpAmount = 10; // base: completed quiz
        const scorePct = score / effectiveMaxScore;
        if (scorePct >= 0.7) xpAmount += 5; // pass bonus
        if (scorePct === 1.0) xpAmount += 15; // perfect bonus
        xpEarned = xpAmount;

        // Run O1: kpop calls award_xp with today's arguments, another site award_world_xp.
        const newXpValue = await awardXpForSite(SITE_ID, playerId, xpAmount, 'play', admin);

        if (typeof newXpValue === 'number') {
          newXp = newXpValue;
          const oldXp = Math.max(0, newXpValue - xpAmount);
          const oldLevel = getLevelInfo(oldXp, SITE_ID).level;
          const newLevelInfo = getLevelInfo(newXpValue, SITE_ID);
          if (newLevelInfo.level > oldLevel) {
            leveledUp = true;
            newLevel = newLevelInfo.level;
            newLevelName = newLevelInfo.name;
          }
        }
      }

      // Check for perfect_score badge. Run O1: perfect_score, hard_mode and viral_hit are kpop badge rows (and the
      // kpop branch of trg_notify_badge_earned files a kpop notification), so only the kpop build grants them; a
      // world grants its own badges through award_world_xp and checkTierBadges.
      if (SITE_ID === 'kpop' && score === effectiveMaxScore) {
        await supabase.from('user_badges').upsert(
          { user_id: playerId, badge_id: 'perfect_score' },
          { onConflict: 'user_id,badge_id', ignoreDuplicates: true },
        );
      }

      if (quizData) {
        if (SITE_ID === 'kpop' && quizData.difficulty === 'hard' && score / effectiveMaxScore >= 0.7) {
          await supabase.from('user_badges').upsert(
            { user_id: playerId, badge_id: 'hard_mode' },
            { onConflict: 'user_id,badge_id', ignoreDuplicates: true },
          );
        }

        // Award XP to quiz creator (+1 per play, cap at 500)
        if (quizData.creator_id && quizData.creator_id !== playerId && quizData.play_count < 500) {
          await awardXpForSite(SITE_ID, quizData.creator_id as string, 1, 'play_received', admin);
        }

        // Check viral_hit badge for creator
        if (SITE_ID === 'kpop' && quizData.creator_id && quizData.play_count + 1 >= 1000) {
          await supabase.from('user_badges').upsert(
            { user_id: quizData.creator_id, badge_id: 'viral_hit' },
            { onConflict: 'user_id,badge_id', ignoreDuplicates: true },
          );
        }
      }

      // V-UPGRADE-1: grant any newly-earned tiered badges from real activity
      // (marathoner / perfectionist / ... for the player, reached for the
      // creator). Fire-and-forget so it never blocks the play response;
      // idempotent, so a race just resolves on the next play.
      void checkTierBadges(admin, playerId).catch(() => {});
      if (quizData?.creator_id && quizData.creator_id !== playerId) {
        void checkTierBadges(admin, quizData.creator_id).catch(() => {});
      }
    }

    // Save per-question times if provided (KQ-FIX-1 P6: not for a run whose total time is not plausible)
    if (Array.isArray(per_question_times) && timeTaken !== null) {
      await supabase
        .from('plays')
        .update({ per_question_times })
        .eq('id', result?.play_id);
    }

    // Update time stats cache. Written with the service role after validation: the
    // table has no public write policy (r1-rls-tighten.sql).
    const sample = timeSample(score, total_questions, timeTaken);
    if (sample) await recordTimeSample(admin, id, sample);

    // Compute pass rate
    let passRate: number | null = null;
    if (total_questions > 0) {
      const passingScore = Math.ceil(effectiveMaxScore * 0.7);
      const { count: totalPlays } = await supabase
        .from('plays')
        .select('*', { count: 'exact', head: true })
        .eq('quiz_id', id);
      const { count: passingPlays } = await supabase
        .from('plays')
        .select('*', { count: 'exact', head: true })
        .eq('quiz_id', id)
        .gte('score', passingScore);

      if (totalPlays && totalPlays > 0) {
        passRate = Math.round(((passingPlays ?? 0) / totalPlays) * 100);
      }
    }

    // W3 A1 - stamp this browser's id on the row the RPC just inserted, so the
    // player can later put their name on it. record_play() returns the new play id,
    // so this needs no DDL and no change to the RPC. Only guest rows are stamped: a
    // signed-in play already has an owner and nothing to claim. Failure here is
    // swallowed, because a play must never fail over identity plumbing.
    const claimableId = isUuid(anon_id) && !playerId && result?.play_id ? (anon_id as string) : null;
    if (claimableId) {
      const { error: stampErr } = await admin
        .from('plays')
        .update({ anon_id: claimableId })
        .eq('id', result.play_id as string)
        .is('player_id', null);
      if (stampErr) console.error('anon_id stamp failed:', stampErr.message);
    }

    // V12 (G8 request R2, AU3-003): a play that came through a creator's share link
    // (cookie set by /api/share/click) is counted once in share_link_plays. Flag off:
    // no cookie read, no query. recordLinkPlay never throws and skips another quiz,
    // an unknown code and the link's owner; the play and the response stay as they are.
    if (isUxV12()) {
      const linkCode = request.cookies.get(LINK_COOKIE)?.value;
      if (linkCode) {
        await recordLinkPlay(admin, {
          code: linkCode,
          quizId: id,
          playerId,
          anonId: isUuid(anon_id) ? (anon_id as string) : null,
          isTest: process.env.VERCEL_ENV !== 'production',
        }).catch(() => 'failed');
      }
    }

    const res = NextResponse.json({
      play_id: result?.play_id ?? null,
      // KQ-FIX-1 P7: no made-up 50 when record_play gives no percentile; the client shows a line only from 30 plays
      // (lib/quiz/beat-line.ts), and `plays` (the quiz's play count after this play) tells it the first play.
      percentile: typeof result?.percentile === 'number' ? result.percentile : null,
      plays: typeof quizData?.play_count === 'number' ? quizData.play_count : null,
      xp_earned: xpEarned,
      pass_rate: passRate,
      new_xp: newXp,
      leveled_up: leveledUp,
      new_level: newLevel,
      new_level_name: newLevelName,
    });
    // W3 A2 - proof of possession for the later claim (httpOnly, unforgeable by JS).
    if (isUuid(anon_id)) setAnonCookie(res, anon_id);
    return res;
  } catch (err) {
    console.error('Failed to record play:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
