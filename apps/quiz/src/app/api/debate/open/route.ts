import { NextResponse } from 'next/server';

import { readOpenDebate } from '@/lib/result-debate/open';
import { SITE } from '@/lib/site/registry';
import { createServerClient } from '@/lib/supabase/server';

// GET /api/debate/open -> today's open debate and whether the viewer voted it, for the debate block under a quiz
// result. Read only (never ensure_daily_debate, which writes). { signedIn, voted, debate }.
// The debate tables have no site_id: they are the K-pop debate, so any other site answers `debate: null`.
// The run page asks /api/debate/open/guest for a browser with no session cookie (same answer, shared by the edge).
// A guest gets today's debate too ({ signedIn: false, voted: false, debate }): the block offers them a sign-in to vote.
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const none = (signedIn: boolean) => NextResponse.json({ signedIn, voted: false, debate: null }, { headers: NO_STORE });

export async function GET(): Promise<NextResponse> {
  if (SITE.id !== 'kpop') return none(false);
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  // cast_debate_vote only takes today's debate (UTC day): so only today's is open
  const today = new Date().toISOString().slice(0, 10);
  const debate = await readOpenDebate(today);
  if (!debate) return none(Boolean(user));

  const { data: mine } = user ? await supabase.from('debate_votes').select('side').eq('date', today).eq('user_id', user.id).maybeSingle() : { data: null };
  return NextResponse.json({
    signedIn: Boolean(user),
    voted: Boolean(mine),
    debate,
  }, { headers: NO_STORE });
}
