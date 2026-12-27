import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { createServerClient } from '@/lib/supabase/server';
import { notifyNewFollower } from '@/lib/notifications';
import { isEditorialUser } from '@/lib/editorial/accounts';
import { SITE_ID } from '@/lib/site/registry';

import type { NextRequest } from 'next/server';

// Follow graph endpoint (Workstream M, M1.8). The follower is ALWAYS auth.uid(),
// never client input. GET ?username= returns the viewer's state for that profile;
// POST { username, action } follows/unfollows. Idempotent (the follows PK dedupes),
// rejects self-follow, validates the target exists. Counts are maintained by the
// DB trigger, so this route never touches follower_count directly.
export const dynamic = 'force-dynamic';
// P3 (outage of 2026-12-20): a render or a call that waits on a database that no longer answers ends at 30 s, not at the platform's 300 s.
export const maxDuration = 30;

// Run O1 (lot b, P1; apis.md section 6): on a world site the follow graph is `world_follows` of that site, and an
// editorial (Team) account neither follows nor is followed (RUN-4). kpop keeps today's `follows` and its notification.
const WORLD = SITE_ID !== 'kpop';

/**
 * The follower count is in the static HTML of /u/<username> (3 h): this one page is made again on its next visit. Only on a real change: a
 * re-follow (23505) or an unfollow that deleted nothing leaves the page as it is.
 */
function refreshPassport(username: string): void {
  try { revalidatePath(`/u/${username}`); } catch { /* outside a request there is no page to refresh */ }
}

async function resolveTarget(supabase: Awaited<ReturnType<typeof createServerClient>>, username: string): Promise<string | null> {
  const { data } = await supabase.from('profiles').select('id').eq('username', username).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const username = req.nextUrl.searchParams.get('username') ?? '';
  if (!username) return NextResponse.json({ error: 'username required' }, { status: 400 });

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ signedIn: false, isSelf: false, following: false });

  const targetId = await resolveTarget(supabase, username);
  if (!targetId) return NextResponse.json({ signedIn: true, isSelf: false, following: false });
  if (targetId === user.id) return NextResponse.json({ signedIn: true, isSelf: true, following: false });

  const { data: row } = WORLD
    ? await supabase.from('world_follows').select('follower_id').eq('site_id', SITE_ID).eq('follower_id', user.id).eq('followed_id', targetId).maybeSingle()
    : await supabase.from('follows').select('follower_id').eq('follower_id', user.id).eq('followed_id', targetId).maybeSingle();
  return NextResponse.json({ signedIn: true, isSelf: false, following: !!row });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: { username?: unknown; action?: unknown };
  try { body = (await req.json()) as typeof body; } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const username = typeof body.username === 'string' ? body.username : '';
  const action = body.action === 'follow' || body.action === 'unfollow' ? body.action : null;
  if (!username || !action) return NextResponse.json({ error: 'username and action required' }, { status: 400 });

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const targetId = await resolveTarget(supabase, username);
  if (!targetId) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  if (targetId === user.id) return NextResponse.json({ error: 'Cannot follow yourself' }, { status: 400 });
  if (WORLD && (await isEditorialUser(targetId) || await isEditorialUser(user.id))) return NextResponse.json({ error: 'Not available for this account' }, { status: 403 });

  if (WORLD) {
    if (action === 'follow') {
      const { error } = await supabase.from('world_follows').insert({ site_id: SITE_ID, follower_id: user.id, followed_id: targetId });
      if (error && error.code !== '23505') {
        console.error('[api/follow] world insert failed:', error.message);
        return NextResponse.json({ error: 'Could not follow' }, { status: 500 });
      }
      return NextResponse.json({ following: true });
    }
    const { error } = await supabase.from('world_follows').delete().eq('site_id', SITE_ID).eq('follower_id', user.id).eq('followed_id', targetId);
    if (error) {
      console.error('[api/follow] world delete failed:', error.message);
      return NextResponse.json({ error: 'Could not unfollow' }, { status: 500 });
    }
    return NextResponse.json({ following: false });
  }

  if (action === 'follow') {
    // Idempotent: the PK rejects a duplicate, which we treat as already following.
    const { error } = await supabase.from('follows').insert({ follower_id: user.id, followed_id: targetId });
    if (error && error.code !== '23505') {
      console.error('[api/follow] insert failed:', error.message);
      return NextResponse.json({ error: 'Could not follow' }, { status: 500 });
    }
    // Notify only on a genuinely new follow (a 23505 re-follow is a no-op), so a
    // refollow does not spam. One lookup + one insert on this low-frequency path.
    if (!error) {
      refreshPassport(username);
      const { data: me } = await supabase.from('profiles').select('username').eq('id', user.id).maybeSingle();
      if (me?.username) await notifyNewFollower({ followedId: targetId, followerId: user.id, followerUsername: me.username as string });
    }
    return NextResponse.json({ following: true });
  }

  const { error, count } = await supabase.from('follows').delete({ count: 'exact' }).eq('follower_id', user.id).eq('followed_id', targetId);
  if (error) {
    console.error('[api/follow] delete failed:', error.message);
    return NextResponse.json({ error: 'Could not unfollow' }, { status: 500 });
  }
  if (count !== 0) refreshPassport(username); // an unknown count refreshes: a missed refresh is worse than one more

  return NextResponse.json({ following: false });
}
