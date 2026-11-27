// COMMUNITY-1, lane C (CMC). `/community/{space}/mod/[[...tab]]` (requests O4 and U2 #1 of lane D): mounts lane D's `ModSpace`. force-dynamic and noindex are set by the
// route file. A 404 for anyone who is not staff of the space (global staff count); a moderator at aal1 gets the page with the read-only banner (every mod route
// answers 404 to aal1, so nothing is fetched). The tab is the first segment of the optional catch-all, an unknown one is a 404.

import { notFound } from 'next/navigation';

import { UxPage } from '@/components/ux-v1/page';
import { cmUser } from '@/lib/community/server/rpc';
import { verifiedUser } from '@/lib/community/server/session';

import { ModSpace } from '../mod/mod-space';
import { isModTab } from '../mod/mod-tabs';

import type { StaffRole } from '@/lib/community/permissions';
import type { SiteId } from '@/lib/site/types';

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
  return (
    <UxPage width="wide" className="cm-page">
      <ModSpace
        space={found.space} channels={found.channels} viewer={{ id: u.id, handle, role }} aal={u.aal === 'aal2' ? 2 : 1}
        {...(tab[0] && isModTab(tab[0]) ? { tab: tab[0] } : {})} basePath={`/community/${slug}/mod`} mfaHref="/community/two-step"
      />
    </UxPage>
  );
}
