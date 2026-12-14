import { NextResponse } from 'next/server';

import { createServerClient, createServiceRoleClient } from '@/lib/supabase/server';
import { readAnonCookie, isUuid } from '@/lib/anon-claim';
import { isEditorialUser } from '@/lib/editorial/accounts';
import { BT_TRACKING } from '@/lib/tracking/bt-shared';
import { isNotLiveError } from '@/lib/tracking/bt-server';
import { forSite } from '@/lib/site/scope';
import { DEVICE_RUNS_LIMIT, NO_DEVICE_RUNS, summarizeDeviceRuns } from '@/lib/ux-v1/p10/device-runs';

import type { NextRequest } from 'next/server';
import type { DevicePlayRow, DeviceQuizRow } from '@/lib/ux-v1/p10/device-runs';

// W3 PART A2 - CLAIM THE RUNS THIS BROWSER MADE.
//
// Attaches unowned rows carrying THIS browser's anon_id to the signed-in caller.
// The account does not unlock the score, it only puts a name on it: the run already
// existed and still exists if the person never signs in.
//
// SECURITY, which is the whole point of this endpoint:
//   1. The anon_id is taken from the httpOnly `nq_anon` cookie, which only this
//      server sets, and only after seeing that id on a real write from this browser.
//      A body value is a claim; the cookie is proof of possession.
//   2. If the body names a DIFFERENT id than the cookie, the request is REFUSED
//      outright rather than silently falling back to the cookie. A client trying to
//      claim a stranger's id must fail loudly, not quietly succeed on its own.
//   3. Only rows whose owner column is still NULL are touched, so a run that already
//      belongs to somebody can never be re-owned.
//   4. `player_hash` is never consulted. It is sha256(ip + day): 199 hashes cover
//      more than one run, the largest covers 15, so claiming by it would hand over
//      strangers' runs made behind the same IP on the same day.
//
// Idempotent by construction: the second run finds no NULL-owner rows left for that
// id and moves nothing.
export const dynamic = 'force-dynamic';

// A browser has no legitimate reason to claim repeatedly. Cheap guard against a
// client hammering the endpoint after a successful claim.
const CLAIM_WINDOW_MS = 60_000;
const CLAIM_MAX_PER_WINDOW = 5;
const recent = new Map<string, number[]>();

function underRateLimit(key: string): boolean {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t) => now - t < CLAIM_WINDOW_MS);
  hits.push(now);
  recent.set(key, hits);
  if (recent.size > 5000) recent.clear(); // bounded; this is a guard, not accounting
  return hits.length <= CLAIM_MAX_PER_WINDOW;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await createServerClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'sign_in_required' }, { status: 401 });
  }

  if (!underRateLimit(user.id)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  // V12: an editorial (team) account never acts as a fan (SYSTEM.md 5.6), so it
  // never becomes the player of a guest run: nothing is claimed, the runs stay
  // unowned. isEditorialUser() is false (and reads nothing) with the v12 flag off,
  // and false while editorial_accounts does not exist: no change until then.
  if (await isEditorialUser(user.id)) {
    return NextResponse.json({ claimed: { plays: 0, battles: 0 }, reason: 'editorial_account' });
  }

  const proven = readAnonCookie(req);
  if (!proven) {
    // Nothing to claim: this browser has never written a run with an id.
    return NextResponse.json({ claimed: { plays: 0, battles: 0 }, reason: 'no_browser_id' });
  }

  let body: { anonId?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  // THE REFUSAL. A caller naming an id that is not the one this browser proved is
  // trying to claim someone else's runs.
  if (body.anonId !== undefined && (!isUuid(body.anonId) || body.anonId.toLowerCase() !== proven.toLowerCase())) {
    return NextResponse.json(
      { error: 'anon_id_mismatch', detail: 'The browser id supplied does not match this browser.' },
      { status: 403 },
    );
  }

  const db = createServiceRoleClient();

  const { data: playRows, error: playErr } = await db
    .from('plays')
    .update({ player_id: user.id })
    .eq('anon_id', proven)
    .is('player_id', null)
    .select('id');

  const { data: battleRows, error: battleErr } = await db
    .from('battle_results')
    .update({ user_id: user.id })
    .eq('anon_id', proven)
    .is('user_id', null)
    .select('id');

  // W3b PART 3 A2: game runs, under the SAME contract. game_plays is the largest
  // remaining claim surface: 1,517 rows, 1,390 of them guest (92%), which is far more
  // anonymous than the quiz side. Same cookie-only trust, same NULL-owner filter, so
  // an owned game run can never be re-owned either.
  const { data: gameRows, error: gameErr } = await db
    .from('game_plays')
    .update({ player_id: user.id })
    .eq('anon_id', proven)
    .is('player_id', null)
    .select('id');

  if (playErr || battleErr || gameErr) {
    console.error('claim-runs failed:', playErr?.message ?? battleErr?.message ?? gameErr?.message);
    return NextResponse.json({ error: 'claim_failed' }, { status: 500 });
  }

  // V12: blindtest runs (bt_runs, docs/pending-migrations/v12-g1-bt-runs.sql), under
  // the SAME contract: the cookie-proven id only, NULL-owner rows only. Behind the
  // tracking switch, and soft: while the table is not applied, or if this one update
  // fails, the claim above still stands and the answer keeps its shape.
  let blindtests: number | undefined;
  if (BT_TRACKING) {
    const { data: btRows, error: btErr } = await db
      .from('bt_runs')
      .update({ player_id: user.id })
      .eq('anon_id', proven)
      .is('player_id', null)
      .select('id');
    if (btErr) {
      if (!isNotLiveError(btErr)) console.error('claim-runs bt_runs failed:', btErr.message);
    } else {
      blindtests = btRows?.length ?? 0;
    }
  }

  return NextResponse.json({
    claimed: {
      plays: playRows?.length ?? 0,
      battles: battleRows?.length ?? 0,
      games: gameRows?.length ?? 0,
      ...(blindtests !== undefined ? { blindtests } : {}),
    },
  });
}

// UX-1 T9: GET, read only. What a claim would move for this browser, for the guest passport's "On this device" card
// (lib/ux-v1/p10/device-runs.ts): its quiz runs on this site that still have no player. The same proof as POST: the
// httpOnly cookie only, never a body or query value, so a caller only ever sees the runs of its own browser. No cookie
// (this browser never wrote a run): an empty answer and no database read. Any failure: empty too. Private, never cached.
const PRIVATE = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest): Promise<NextResponse> {
  const proven = readAnonCookie(req);
  if (!proven) return NextResponse.json(NO_DEVICE_RUNS, { headers: PRIVATE });
  try {
    const db = createServiceRoleClient();
    const { data: rows, error } = await db
      .from('plays')
      .select('quiz_id, score, total_questions, created_at')
      .eq('anon_id', proven)
      .is('player_id', null)
      .order('created_at', { ascending: false })
      .limit(DEVICE_RUNS_LIMIT);
    if (error || !rows || rows.length === 0) return NextResponse.json(NO_DEVICE_RUNS, { headers: PRIVATE });
    const plays = rows as DevicePlayRow[];
    const ids = [...new Set(plays.map((r) => r.quiz_id))];
    const { data: quizzes, error: quizErr } = await forSite(db.from('quizzes').select('id, title, slug, quiz_type'))
      .eq('status', 'published')
      .in('id', ids);
    if (quizErr) return NextResponse.json(NO_DEVICE_RUNS, { headers: PRIVATE });
    return NextResponse.json(summarizeDeviceRuns(plays, (quizzes ?? []) as DeviceQuizRow[]), { headers: PRIVATE });
  } catch {
    return NextResponse.json(NO_DEVICE_RUNS, { headers: PRIVATE });
  }
}
