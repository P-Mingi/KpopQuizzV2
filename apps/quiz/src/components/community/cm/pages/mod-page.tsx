// COMMUNITY-1, lane C (CMC). `/community/{space}/mod/[[...tab]]` (requests O4 and U2 #1 of lane D): mounts lane D's `ModSpace`. force-dynamic and noindex are set by the
// route file. A 404 for anyone who is not staff of the space (global staff count); a moderator at aal1 gets the page with the read-only banner (every mod route
// answers 404 to aal1, so nothing is fetched). The tab is the first segment of the optional catch-all, an unknown one is a 404.

import { notFound } from 'next/navigation';

import { UxPage } from '@/components/ux-v1/page';
import { SIZES } from '@/lib/community/types';
import { cmService, cmUser } from '@/lib/community/server/rpc';
import { verifiedUser } from '@/lib/community/server/session';

import { ModSpace } from '../mod/mod-space';
import { isModTab } from '../mod/mod-tabs';
import type { RoomThreshold } from '../staff/staff-view';

import type { StaffRole } from '@/lib/community/permissions';
import type { SiteId } from '@/lib/site/types';

/**
 * The numbers behind "Create room" (S27 state 1): the rule it gates is an average over the window (SIZES.extraRoomWindowDays whole days), so this passes the average of
 * those days, rounded: the sum of the `cm_stats` rows of the space over the window divided by the window length (a day without a row counts as 0). The window ends
 * yesterday, the last whole day. Read with the service client for the signed-in staff member (the RPC checks the role: a moderator it refuses gets null and the button
 * stays as it was). Null when the read fails; `counted: false` when the space has no stats row in the window (no figure is printed, and Create room stays disabled as below the threshold).
 */
async function roomThresholdOf(userId: string, site: SiteId, spaceId: number): Promise<RoomThreshold | null> {
  try {
    const days = SIZES.extraRoomWindowDays;
    const to = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const r = await cmService().call('cm_stats', { p_actor: userId, p_site: site, p_space: spaceId, p_from: from, p_to: to });
    const rows = r.rows.filter((x) => x.space_id === spaceId && x.day >= from && x.day <= to);
    if (rows.length === 0) return { messages: 0, posters: 0, counted: false };
    const sum = (k: 'messages' | 'posters'): number => rows.reduce((n, x) => n + (x[k] ?? 0), 0);
    return { messages: Math.round(sum('messages') / days), posters: Math.round(sum('posters') / days) };
  } catch {
    return null;
  }
}

export async function ModPage({ site, slug, tab }: { site: SiteId; slug: string; tab: readonly string[] }): Promise<React.ReactElement> {
  const u = await verifiedUser();
  if (!u) notFound();
  if (tab.length > 1 || (tab[0] !== undefined && !isModTab(tab[0]))) notFound();
  const client = cmUser(u.id);
  let found: Awaited<ReturnType<typeof client.call<'cm_get_space'>>>;
  let state: Awaited<ReturnType<typeof client.call<'cm_viewer_state'>>>;
  try {
    [found, state] = await Promise.all([client.call('cm_get_space', { p_site: site, p_slug: slug }), client.call('cm_viewer_state', { p_site: site })]);
  } catch {
    notFound();
  }
  if (!found) notFound();
  const mine = state.spaces.find((s) => s.space_id === found.space.id);
  const role: StaffRole | null = state.staff_role ?? (mine?.role === 'space_admin' ? 'space_admin' : mine?.role === 'moderator' ? (mine.probation ? 'probation' : 'moderator') : null);
  if (!role) notFound();
  // The viewer's own handle for the header ("@name · Mod"); the public card of the member answers it.
  let handle = '';
  try {
    handle = (await client.call('cm_profile_card', { p_user: u.id }))?.author.handle ?? '';
  } catch {
    handle = '';
  }
  // The figures are read for the settings tab and for the bare address (the board's /mod?tab=settings is the bare address with a query); only for roles that may create a room.
  const mayRooms = role === 'space_admin' || role === 'global_admin' || role === 'owner';
  const roomThreshold = (tab[0] === 'settings' || tab[0] === undefined) && mayRooms && u.aal === 'aal2' ? await roomThresholdOf(u.id, site, found.space.id) : null;
  return (
    <UxPage width="wide" className="cm-page">
      <ModSpace
        space={found.space} channels={found.channels} viewer={{ id: u.id, handle, role }} aal={u.aal === 'aal2' ? 2 : 1}
        {...(tab[0] && isModTab(tab[0]) ? { tab: tab[0] } : {})} basePath={`/community/${slug}/mod`} mfaHref="/community/two-step" roomThreshold={roomThreshold}
      />
    </UxPage>
  );
}
