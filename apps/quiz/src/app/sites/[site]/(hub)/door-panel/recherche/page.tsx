// AD-1: the search over players, quizzes and groups (lib/admin/search.ts), read with the service key after the guards.
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { adminSearch, searchText } from '@/lib/admin/search';
import { first, parseSite } from '@/lib/admin/site';

export const dynamic = 'force-dynamic';

interface Props { searchParams?: Promise<{ site?: string | string[]; q?: string | string[] }> }

const KINDS = { joueur: 'Joueur', quiz: 'Quiz', groupe: 'Groupe' } as const;

export default async function HubAdminSearchPage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const params = await searchParams;
  const site = parseSite(params?.site);
  const q = searchText(first(params?.q));
  const { hits, failed } = await adminSearch(q, site);
  return (
    <PanelShell prefix={prefix} site={site} section="recherche" path="/recherche" title="Recherche" query={q}>
      <Box>
        {failed ? <p className="bva-m" role="status">Une partie de la recherche a échoué. Réessayez.</p> : null}
        {q.length < 2 ? <p className="bva-m">Tapez au moins deux caractères.</p> : null}
        {q.length >= 2 && hits.length === 0 ? <p className="bva-m">Aucun résultat.</p> : null}
        <ul>
          {hits.map((h, i) => (
            <li key={i}>
              <span>
                <b>{h.title}</b>
                <span className="bva-m">{[KINDS[h.kind], h.detail].filter(Boolean).join(' · ')}</span>
              </span>
              {h.href ? <a href={h.href} rel="noreferrer">Voir</a> : null}
            </li>
          ))}
        </ul>
      </Box>
    </PanelShell>
  );
}
