// AD-2: À traiter. One queue for the reports, the uploaded images, the groups and the hidden texts. The serious community cases are a
// count and a link to their console, never their content.
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { QueueList } from '@/components/admin/panel/queue-list';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { CATEGORIES, loadQueue, PAGE_SIZE, type Category } from '@/lib/admin/queue';
import { first, parseSite } from '@/lib/admin/site';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { keepAction, removeAction, undoAction } from './actions';

export const dynamic = 'force-dynamic';

interface Props { searchParams?: Promise<{ site?: string | string[]; cat?: string | string[]; page?: string | string[] }> }

export default async function HubAdminQueuePage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const params = await searchParams;
  const site = parseSite(params?.site);
  const wanted = first(params?.cat);
  const cat: Category | null = CATEGORIES.some((c) => c.key === wanted && c.key !== 'tout') ? (wanted as Category) : null;
  const page = Math.max(1, Math.min(100, Number.parseInt(first(params?.page) ?? '1', 10) || 1));
  const queue = await loadQueue(createServiceRoleClient(), { site, cat, page });

  const all = Object.values(queue.counts).reduce((a, b) => a + b, 0);
  const total = cat ? queue.counts[cat] : all;
  const href = (category: string, n = 1): string => {
    const q = new URLSearchParams();
    if (site) q.set('site', site);
    if (category !== 'tout') q.set('cat', category);
    if (n > 1) q.set('page', String(n));
    return `${prefix}/traiter${q.size > 0 ? `?${q.toString()}` : ''}`;
  };

  return (
    <PanelShell prefix={prefix} site={site} section="traiter" path="/traiter" title="À traiter">
      <Box>
        <b>Cas graves de la communauté</b>
        <p>
          {queue.community === null ? 'Non mesuré.' : queue.community === 0 ? 'Aucun en attente.' : `${queue.community} en attente.`}{' '}
          <a href={queue.communityHref} target="_blank" rel="noreferrer">Ouvrir leur console</a>
        </p>
      </Box>
      <nav aria-label="Catégories" className="bva-sites">
        {CATEGORIES.map((c) => (
          <a key={c.key} href={href(c.key)} aria-current={(cat ?? 'tout') === c.key ? 'true' : undefined}>
            {c.label} {c.key === 'tout' ? all : queue.counts[c.key]}
          </a>
        ))}
      </nav>
      {queue.unread.length > 0 ? <p>Non lu pour le moment : {queue.unread.join(', ')}.</p> : null}
      {queue.truncated ? <p className="bva-m">Seuls les 1000 éléments les plus récents de chaque source sont comptés.</p> : null}
      <Box>
        {queue.items.length === 0 ? <p>Rien à traiter ici.</p>
          : <QueueList key={`${site}:${cat}:${page}`} items={queue.items} keepAction={keepAction} removeAction={removeAction} undoAction={undoAction} />}
      </Box>
      {total > PAGE_SIZE ? (
        <p className="bva-act">
          {page > 1 ? <a href={href(cat ?? 'tout', page - 1)}>Page précédente</a> : null}
          <span>Page {page} sur {Math.ceil(total / PAGE_SIZE)}</span>
          {page * PAGE_SIZE < total ? <a href={href(cat ?? 'tout', page + 1)}>Page suivante</a> : null}
        </p>
      ) : null}
    </PanelShell>
  );
}
