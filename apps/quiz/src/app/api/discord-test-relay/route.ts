// AD-7 bis: the receiving end of the test button of the admin panel (lib/admin/discord-relay.ts). On kpopquiz only, where the
// webhooks are. No session here: the signature of the shared key is the lock, then one test a minute per room, then a fixed text.
import { NextResponse } from 'next/server';

import { claimRun, finishRun } from '@/lib/admin/cron-lock';
import { relaySecret, verifyRelay } from '@/lib/admin/discord-relay';
import { adminNotFound } from '@/lib/admin/guard';
import { ROOM_LABELS, type TestOutcome } from '@/lib/admin/discord-rooms';
import { roomConfigured, sendToRoom } from '@/lib/community/server/discord';
import { cronForSite } from '@/lib/cron-auth';
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const answer = (outcome: TestOutcome, status = 200): Response =>
  NextResponse.json({ outcome }, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });

export async function POST(req: NextRequest): Promise<Response> {
  const skipped = cronForSite(['kpop']);
  if (skipped) return skipped;
  const secret = relaySecret();
  if (!secret) return answer('relay_not_configured', 503);

  let body: unknown = null;
  try {
    const text = await req.text();
    if (text.length <= 300) body = JSON.parse(text);
  } catch { /* refused below */ }
  const room = verifyRelay(secret, body);
  if (!room) return answer('refused', 401);
  if (!roomConfigured(room)) return answer('not_configured');

  const db = createServiceRoleClient();
  const task = `/api/discord-test/${room}`;
  const started = Date.now();
  const claim = await claimRun(db, task, new Date(started - 60_000));
  if (claim !== 'claimed') return answer(claim === 'taken' ? 'too_soon' : 'unavailable');
  const sent = await sendToRoom(room, `Test du panneau d'administration : salon « ${ROOM_LABELS[room]} ». Rien à faire.`);
  await finishRun(db, task, sent === 'sent', sent === 'sent' ? null : 'discord_failed', Date.now() - started);
  return answer(sent);
}

// Only POST exists. Any other method gets the admin 404 (Next would answer 405 and tell the route is there).
export const GET = adminNotFound;
export const HEAD = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const OPTIONS = adminNotFound;
