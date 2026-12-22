import { NextResponse } from 'next/server';

import { communityOn } from '@/lib/community/flags';
import { digestUnsubValid } from '@/lib/community/server/email';
import { cmService } from '@/lib/community/server/rpc';

import type { NextRequest } from 'next/server';

// COMMUNITY-1: one-click unsubscribe of the weekly digest (RFC 8058), the daily reminders' pattern: the mail's List-Unsubscribe header
// points here with the account id and an HMAC of it; a POST from the mail client and a GET from the link both stop the digest at once.
export const dynamic = 'force-dynamic';

async function stop(req: NextRequest): Promise<boolean> {
  const url = new URL(req.url);
  const u = url.searchParams.get('u') ?? '';
  const t = url.searchParams.get('t') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(u) || t.length < 20) return false;
  if (!digestUnsubValid(u, t, process.env['REMINDER_SECRET'])) return false;
  try {
    await cmService().call('cm_set_prefs', { p_actor: u, p_digest_weekly: false });
    return true;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!communityOn()) return NextResponse.json({ error: 'flag_off' }, { status: 404 });
  return NextResponse.json({ ok: await stop(req) });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  if (!communityOn()) return NextResponse.json({ error: 'flag_off' }, { status: 404 });
  const ok = await stop(req);
  return NextResponse.redirect(new URL(`/settings?digest=${ok ? 'off' : 'invalid'}`, new URL(req.url).origin), 303);
}
