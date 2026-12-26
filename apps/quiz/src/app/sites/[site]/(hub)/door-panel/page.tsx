// AD-1: the home of the panel. The figures and the things to do come with the next lots; today it shows the last actions.
import { JournalList } from '@/components/admin/panel/journal-list';
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { readJournal } from '@/lib/admin/journal';
import { adminHref } from '@/lib/admin/menu';
import { parseSite } from '@/lib/admin/site';

export const dynamic = 'force-dynamic';

interface Props { searchParams?: Promise<{ site?: string | string[] }> }

export default async function HubAdminHomePage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const site = parseSite((await searchParams)?.site);
  const journal = await readJournal(site, 8);
  return (
    <PanelShell prefix={prefix} site={site} section="accueil" path="" title="Accueil">
      <Box>
        <p className="bva-m">Les chiffres et la liste de ce qui attend arrivent avec les prochains lots. Les écrans actuels restent sur KpopQuiz et OtakuQuiz.</p>
      </Box>
      <Box>
        <h2>Vos dernières actions</h2>
        <JournalList journal={journal} />
        <ul><li><a href={adminHref(prefix, '/journal', site)}>Tout le journal</a></li></ul>
      </Box>
    </PanelShell>
  );
}
