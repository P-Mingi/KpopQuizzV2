// AD-1: the journal of the admin's writes, read only: the last 200 lines, newest first. Read with the service key after the guards.
import { JournalList } from '@/components/admin/panel/journal-list';
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { readJournal } from '@/lib/admin/journal';
import { parseSite } from '@/lib/admin/site';

export const dynamic = 'force-dynamic';

interface Props { searchParams?: Promise<{ site?: string | string[] }> }

export default async function HubAdminJournalPage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const site = parseSite((await searchParams)?.site);
  const journal = await readJournal(site, 200);
  return (
    <PanelShell prefix={prefix} site={site} section="journal" path="/journal" title="Journal">
      <p className="bva-m">Les 200 dernières actions, sans email ni texte de joueur.</p>
      <Box><JournalList journal={journal} /></Box>
    </PanelShell>
  );
}
