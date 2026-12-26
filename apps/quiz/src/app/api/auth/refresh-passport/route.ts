import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';

import { createServerClient } from '@/lib/supabase/server';
import { SITE_ID } from '@/lib/site/registry';

// POST /api/auth/refresh-passport (COUTS-1): the signed-in fan asks for a fresh copy of their OWN public passport. /u/<username> is ISR for
// one hour; the owner who opens it after playing sees that its XP is behind theirs (components/profile/own-passport-refresh.tsx) and
// calls this once. Nothing is read from the body: the only page it can refresh is the caller's. kpop only, the anime passport keeps its time.
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;
/** One refresh a minute per fan and per server instance: a loop or a script cannot turn it into a stream of writes. */
const EVERY_MS = 60_000;
const last = new Map<string, number>();

export async function POST(): Promise<NextResponse> {
  if (SITE_ID !== 'kpop') return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE });
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });

  const now = Date.now();
  if (now - (last.get(user.id) ?? 0) < EVERY_MS) return NextResponse.json({ refreshed: false }, { headers: NO_STORE });
  const { data } = await supabase.from('profiles').select('username').eq('id', user.id).maybeSingle();
  const username = (data as { username: string | null } | null)?.username;
  if (!username) return NextResponse.json({ refreshed: false }, { headers: NO_STORE });
  if (last.size > 5000) last.clear();
  last.set(user.id, now);
  revalidatePath(`/u/${username}`);
  return NextResponse.json({ refreshed: true }, { headers: NO_STORE });
}
