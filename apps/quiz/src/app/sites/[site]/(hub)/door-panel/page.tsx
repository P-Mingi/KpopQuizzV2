// AD-3: the home of the panel: what waits, the falls of yesterday, yesterday's figures, the quiz plays of 28 days, the last actions.
import { Change, dropWords, number } from '@/components/admin/panel/figure';
import { JournalList } from '@/components/admin/panel/journal-list';
import { LineChart } from '@/components/admin/panel/line-chart';
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { readJournal } from '@/lib/admin/journal';
import { adminHref } from '@/lib/admin/menu';
import { CATEGORIES, loadQueue } from '@/lib/admin/queue';
import { parseSite } from '@/lib/admin/site';
import { loadPanelStats } from '@/lib/admin/stats';
import { createServiceRoleClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const HOME_GAMES = ['quiz', 'blindtest', 'inscriptions', 'publies'];

interface Props { searchParams?: Promise<{ site?: string | string[] }> }

export default async function HubAdminHomePage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const site = parseSite((await searchParams)?.site);
  const db = createServiceRoleClient();
  const [journal, week, month, queue] = await Promise.all([
    readJournal(site, 8), loadPanelStats({ days: 7, site }), loadPanelStats({ days: 28, site }), loadQueue(db, { site, cat: null, page: 1 }),
  ]);
  const waiting = CATEGORIES.flatMap((c) => (c.key === 'tout' || queue.counts[c.key] === 0 ? [] : [{ key: c.key, label: c.label, n: queue.counts[c.key] }]));
  const cards = week.games.filter((g) => HOME_GAMES.includes(g.game.key));
  const plays = month.games.find((g) => g.game.key === 'quiz');

  return (
    <PanelShell prefix={prefix} site={site} section="accueil" path="" title="Accueil">
      <Box>
        <h2>À faire</h2>
        {queue.unread.length > 0 ? <p>Non lu pour le moment : {queue.unread.join(', ')}.</p> : null}
        <ul>
          {queue.community ? <li><b>{queue.community} cas graves de la communauté</b><a href={queue.communityHref} target="_blank" rel="noreferrer">Ouvrir leur console</a></li> : null}
          {waiting.map((w) => <li key={w.key}><b>{w.n} : {w.label}</b><a href={`${adminHref(prefix, '/traiter', site)}${site ? '&' : '?'}cat=${w.key}`}>Ouvrir</a></li>)}
          {week.drops.map((d) => <li key={`${d.label}-${d.site}`}><b>Baisse : {dropWords(d)}</b><a href={adminHref(prefix, '/statistiques', site)}>Voir</a></li>)}
        </ul>
        {!queue.community && waiting.length === 0 && week.drops.length === 0 && queue.unread.length === 0 ? <p>Rien n&apos;attend.</p> : null}
      </Box>
      <Box>
        <h2>7 derniers jours complets</h2>
        {week.state !== 'ok' ? <p>Chiffres non mesurés pour le moment.</p> : null}
        <ul>
          {cards.map((g) => <li key={g.game.key}><b>{g.game.label}{g.game.sites === null && site ? ' (tous les sites)' : ''}</b><span>{number(g.total)} <Change change={g.change} /></span></li>)}
        </ul>
      </Box>
      {plays ? <Box><h2>Parties de quiz, 28 jours</h2><LineChart points={plays.points} label={plays.game.label} /></Box> : null}
      <Box>
        <h2>Ailleurs</h2>
        <ul>
          <li><span>Visiteurs, pays, sources</span><a href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">Ouvrir Vercel</a></li>
          <li><span>Revenus publicitaires</span><a href="https://adsense.google.com/" target="_blank" rel="noreferrer">Ouvrir AdSense</a></li>
        </ul>
      </Box>
      <Box>
        <h2>Vos dernières actions</h2>
        <JournalList journal={journal} />
        <ul><li><a href={adminHref(prefix, '/journal', site)}>Tout le journal</a></li></ul>
      </Box>
    </PanelShell>
  );
}
