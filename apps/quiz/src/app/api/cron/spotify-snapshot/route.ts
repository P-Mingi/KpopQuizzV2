import { NextResponse } from 'next/server';

import { journalManualRun } from '@/lib/admin/journal-run';
import { isCronAuthorized } from '@/lib/cron-auth';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { sameOrigin } from '@/lib/entity-images/route-kit';
import { fetchFollowers, hasSpotifyCreds } from '@/lib/industry/spotify';
import { alertOps } from '@/lib/industry/alert';

import type { NextRequest } from 'next/server';

// Workstream T1.5: weekly Spotify follower snapshot. For each group with a
// spotify_artist_id, record its follower total for today. Idempotent per
// (group, day). Fail-soft: missing creds are a quiet skip (the expected pre-key
// gap); a real API/DB failure alerts ops and returns 200. Auth mirrors the
// other crons.
export const dynamic = 'force-dynamic';

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  // ADMIN-1: Bearer CRON_SECRET, or an admin that requireAdmin lets through (verified, listed, aal2) on a same-origin request: this GET writes,
  // and a Lax session cookie goes along on a link from another site. Anyone else gets the admin 404.
  if (!isCronAuthorized(req)) {
    if (!sameOrigin(req)) return adminNotFound();
    const gate = await requireAdmin('api');
    if (!gate.ok) return gate.res;
  }
  await journalManualRun(req, 'run.spotify_snapshot');

  const date = todayUtc();

  if (!hasSpotifyCreds()) {
    return NextResponse.json({ ok: true, date, skipped: 'no_spotify_creds' });
  }

  const svc = createServiceRoleClient();
  const { data: rows, error } = await svc
    .from('groups')
    .select('id, spotify_artist_id')
    .not('spotify_artist_id', 'is', null);
  if (error) {
    await alertOps('spotify-snapshot', `groups read failed: ${error.message}`);
    return NextResponse.json({ ok: false, error: 'read_failed' }, { status: 500 });
  }
  const tracked = (rows ?? []) as Array<{ id: number; spotify_artist_id: string }>;
  if (tracked.length === 0) {
    return NextResponse.json({ ok: true, date, snapshotted: 0, note: 'no groups with a spotify_artist_id' });
  }

  let result;
  try {
    result = await fetchFollowers(tracked.map((g) => g.spotify_artist_id));
  } catch (err) {
    await alertOps('spotify-snapshot', `Spotify fetch failed: ${(err as Error).message}`);
    return NextResponse.json({ ok: false, skipped: 'spotify_fetch_failed' });
  }

  const groupByArtist = new Map(tracked.map((g) => [g.spotify_artist_id, g.id]));
  const toUpsert = [...result.followers.entries()]
    .map(([artistId, followers]) => ({ group_id: groupByArtist.get(artistId), snapshot_date: date, followers }))
    .filter((r): r is { group_id: number; snapshot_date: string; followers: number } => r.group_id != null);

  if (toUpsert.length > 0) {
    const { error: upErr } = await svc.from('spotify_snapshots').upsert(toUpsert, { onConflict: 'group_id,snapshot_date' });
    if (upErr) {
      await alertOps('spotify-snapshot', `spotify_snapshots upsert failed: ${upErr.message}`);
      return NextResponse.json({ ok: false, error: 'upsert_failed' }, { status: 500 });
    }
  }

  if (result.missing.length > 0 && result.missing.length === tracked.length) {
    await alertOps('spotify-snapshot', `all ${tracked.length} artist ids returned nothing (bad creds or ids?)`);
  }

  return NextResponse.json({ ok: true, date, snapshotted: toUpsert.length, missing: result.missing.length });
}
