import { ActionForm, Hidden, Submit } from '@/components/admin/insta/ActionForm';
import { CHIP, H2, HINT, PANEL } from '@/components/admin/insta/ui';
import { sourceLabel } from '@/lib/insta/ideas';
import { instaDb, instaLive, listIdeas } from '@/lib/insta/store';

import { acceptIdeaAction, dismissIdeaAction, refreshIdeasAction } from '../actions';
import { notFound } from 'next/navigation';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';

export const dynamic = 'force-dynamic';

const when = (iso: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : 'sans date');
const host = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'lien'; } };

async function IdeasPageBody(): Promise<React.ReactElement> {
  const db = instaDb();
  if (!(await instaLive(db))) return <p className="text-sm text-secondary">Rien à afficher tant que le SQL 001 n&apos;est pas appliqué.</p>;
  const ideas = await listIdeas(db, 'new', 100);
  return (
    <section aria-labelledby="ideas-h" className="flex flex-col gap-3">
      <h2 id="ideas-h" className={H2}>Idées d&apos;articles</h2>
      <p className={HINT}>
        Un titre, un lien, une date : jamais le texte ni la photo de la source. Accepter une idée crée un brouillon d&apos;article vide que vous écrivez vous-même (ou avec « Brouillon IA »).
        Flux autorisés : YG Life (RSS), hello82 (Atom) et GDELT (<a href="https://www.gdeltproject.org" rel="noopener noreferrer" className="underline">gdeltproject.org</a>, source citée).
      </p>
      <ActionForm action={refreshIdeasAction} className="flex flex-wrap items-center gap-3">
        <Submit>Actualiser les flux</Submit>
      </ActionForm>
      {ideas.length === 0 ? (
        <p className={HINT}>Aucune idée à traiter pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {ideas.map((i) => (
            <li key={i.id} className={PANEL}>
              <p className="text-base font-semibold text-primary">{i.source_title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className={CHIP}>{sourceLabel(i.source)}</span>
                <span className={HINT}>{when(i.source_date)}</span>
                <a href={i.source_url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary underline">{host(i.source_url)} (nouvel onglet)</a>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionForm action={acceptIdeaAction} className="flex items-start gap-2">
                  <Hidden name="ideaId" value={i.id} />
                  <Submit variant="primary">Accepter : créer un brouillon</Submit>
                </ActionForm>
                <ActionForm action={dismissIdeaAction} className="flex items-start gap-2">
                  <Hidden name="ideaId" value={i.id} />
                  <Submit>Écarter</Submit>
                </ActionForm>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function IdeasPage(): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <IdeasPageBody />
    </Shell>
  );
}
