// AD-1: the sections of the menu that the next lots build (AD-2 to AD-8): each says what it will hold, nothing is faked, and links the
// screen that does the work today. A folder of its own replaces its entry here when its lot arrives. Any other name is the 404.
import { notFound } from 'next/navigation';

import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { SECTIONS } from '@/lib/admin/menu';
import { todayFor } from '@/lib/admin/pending';
import { parseSite } from '@/lib/admin/site';
import { siteStaticParams } from '@/lib/site/routing';

export const dynamic = 'force-dynamic';

const BUILT: readonly string[] = ['traiter', 'statistiques', 'joueurs', 'systeme'];
const PENDING = SECTIONS.filter((s) => s.path !== '' && !BUILT.includes(s.key));

/**
 * The names are listed here, each with the build's site: on the kpop build there is no site, so the list is empty (a name without its
 * site param stops the build). The [site] layout no longer sets dynamicParams = false (2027-01-02); an unlisted name is still a 404.
 */
export function generateStaticParams(): { site: string; section: string }[] {
  return siteStaticParams().flatMap(({ site }) => PENDING.map((s) => ({ site, section: s.key })));
}

interface Props { params: Promise<{ section: string }>; searchParams?: Promise<{ site?: string | string[] }> }

export default async function HubAdminSectionPage({ params, searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const { section } = await params;
  const found = PENDING.find((s) => s.key === section);
  if (!found) notFound();
  const site = parseSite((await searchParams)?.site);
  const today = todayFor(found.key, site);
  return (
    <PanelShell prefix={prefix} site={site} section={found.key} path={found.path} title={found.label}>
      <Box>
        <p><b>Bientôt.</b> {found.note}</p>
        <p className="bva-m">{today.text}</p>
        {today.links.length > 0 ? <ul>{today.links.map((l) => <li key={l.href}><a href={l.href} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul> : null}
      </Box>
    </PanelShell>
  );
}
