// AD-3: the figures per game over 7 or 28 complete days, against the period before, from the daily table only, with a CSV.
import { Change, dropWords, number } from '@/components/admin/panel/figure';
import { LineChart } from '@/components/admin/panel/line-chart';
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { first, parseSite } from '@/lib/admin/site';
import { loadStats, PERIODS, statsCsv, type Period } from '@/lib/admin/stats';
import { createServiceRoleClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface Props { searchParams?: Promise<{ site?: string | string[]; jours?: string | string[] }> }

export default async function HubAdminStatsPage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const params = await searchParams;
  const site = parseSite(params?.site);
  const days: Period = first(params?.jours) === '28' ? 28 : 7;
  const stats = await loadStats(createServiceRoleClient(), { days, site });
  const href = (n: number): string => `${prefix}/statistiques?jours=${n}${site ? `&site=${site}` : ''}`;

  return (
    <PanelShell prefix={prefix} site={site} section="statistiques" path="/statistiques" title="Statistiques">
      <p className="bva-m">{days} jours complets (UTC) comparés aux {days} jours d&apos;avant. Aujourd&apos;hui est partiel (calculé chaque nuit).</p>
      <nav aria-label="Période" className="bva-sites">
        {PERIODS.map((n) => <a key={n} href={href(n)} aria-current={n === days ? 'true' : undefined}>{n} jours</a>)}
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${statsCsv(stats)}`)}`} download={`statistiques-${days}-jours-${stats.yesterday}.csv`}>Exporter en CSV</a>
      </nav>
      {stats.state === 'missing' ? <p>La table des chiffres par jour n&apos;est pas encore créée.</p> : null}
      {stats.state === 'error' ? <p>Impossible de lire les chiffres pour le moment.</p> : null}
      {stats.drops.length > 0 ? (
        <Box>
          <h2>Baisses fortes</h2>
          <ul>{stats.drops.map((d) => <li key={`${d.label}-${d.site}`}>{dropWords(d)}</li>)}</ul>
        </Box>
      ) : null}
      {stats.games.map((g) => (
        <Box key={g.game.key}>
          <h2>{g.game.label}{g.game.sites === null && site ? ' (tous les sites)' : ''}</h2>
          <p>
            <b className="bva-big">{number(g.total)}</b> <Change change={g.change} />{' '}
            <span className="bva-m">avant : {number(g.before)} · aujourd&apos;hui : {number(g.today)}</span>
          </p>
          <LineChart points={g.points} label={g.game.label} />
        </Box>
      ))}
      <Box><p className="bva-m">Visiteurs et revenus publicitaires ne sont pas estimés ici : voyez Vercel et AdSense depuis l&apos;accueil.</p></Box>
    </PanelShell>
  );
}
