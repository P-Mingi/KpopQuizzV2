import { ActionForm, Hidden, Submit } from '@/components/admin/insta/ActionForm';
import { CHIP, H2, HINT, PANEL } from '@/components/admin/insta/ui';
import { instaDb, instaLive } from '@/lib/insta/store';

import { resolveDisputeAction, setControversyAction } from '../actions';
import { loadBirthdays } from '../birthdays';
import { notFound } from 'next/navigation';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';

export const dynamic = 'force-dynamic';

async function BirthdaysPageBody(): Promise<React.ReactElement> {
  const db = instaDb();
  if (!(await instaLive(db))) return <p className="text-sm text-secondary">Rien à afficher tant que le SQL 001 n&apos;est pas appliqué.</p>;
  const v = await loadBirthdays(db, new Date());
  if (!v.ready) return <p className="text-sm text-secondary">La table des anniversaires n&apos;existe pas encore (SQL 002 non appliqué).</p>;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="up-h" className="flex flex-col gap-2">
        <h2 id="up-h" className={H2}>Les 14 prochains jours</h2>
        <p className={HINT}>Seulement des adultes, vivants, sans controverse, avec l&apos;accord de deux sources. Le panneau n&apos;affiche que le jour et le mois, jamais l&apos;année ni l&apos;âge.</p>
        {v.upcoming.length === 0 ? (
          <p className={HINT}>Aucun anniversaire utilisable dans les 14 prochains jours.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {v.upcoming.map((u) => (
              <li key={`${u.idolId}-${u.label}`} className="rounded-lg border border-default bg-surface p-3">
                <p className="text-base font-semibold text-primary">{u.name}{u.group ? ` (${u.group})` : ''}</p>
                <p className="text-sm text-secondary">{u.label}{u.inDays === 0 ? ', aujourd\'hui' : u.inDays === 1 ? ', demain' : `, dans ${u.inDays} jours`}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="count-h" className="flex flex-col gap-2">
        <h2 id="count-h" className={H2}>Table fermée</h2>
        <ul className="flex flex-wrap gap-2">
          <li className={CHIP}>{v.counts.total} lignes</li>
          <li className={CHIP}>{v.counts.verified} vérifiées</li>
          <li className={CHIP}>{v.counts.review} à vérifier</li>
          <li className={CHIP}>{v.counts.deceased} décédées</li>
          <li className={CHIP}>{v.counts.controversy} controverses</li>
          <li className={CHIP}>{v.counts.minors} mineures (jamais utilisées, jamais nommées ici)</li>
        </ul>
      </section>

      <section aria-labelledby="disp-h" className="flex flex-col gap-2">
        <h2 id="disp-h" className={H2}>Litiges à trancher ({v.disputes.length})</h2>
        <p className={HINT}>Les deux sources donnent une date différente. Choisissez la source à retenir ; le panneau montre le jour et le mois de chacune, jamais l&apos;année.</p>
        {v.disputes.length === 0 ? (
          <p className={HINT}>Aucun litige.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {v.disputes.map((d) => (
              <li key={d.idolId} className={PANEL}>
                <p className="text-base font-semibold text-primary">{d.name}{d.group ? ` (${d.group})` : ''}</p>
                <p className="text-sm text-secondary">
                  Wikidata : {d.wikidata ?? 'aucune'} / MusicBrainz : {d.musicbrainz ?? 'aucune'}
                  {d.sameDay ? ' (même jour et même mois : seule l\'année diffère)' : ''}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {d.canWikidata && (
                    <ActionForm action={resolveDisputeAction} className="flex items-start gap-2">
                      <Hidden name="idolId" value={d.idolId} />
                      <Hidden name="source" value="wikidata" />
                      <Submit>Retenir Wikidata</Submit>
                    </ActionForm>
                  )}
                  {d.canMusicbrainz && (
                    <ActionForm action={resolveDisputeAction} className="flex items-start gap-2">
                      <Hidden name="idolId" value={d.idolId} />
                      <Hidden name="source" value="musicbrainz" />
                      <Submit>Retenir MusicBrainz</Submit>
                    </ActionForm>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="flag-h" className="flex flex-col gap-2">
        <h2 id="flag-h" className={H2}>Drapeaux ({v.flags.length})</h2>
        {v.flags.length === 0 ? (
          <p className={HINT}>Aucun drapeau.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {v.flags.map((f) => (
              <li key={f.idolId} className="rounded-lg border border-default bg-surface p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-primary">{f.name}{f.group ? ` (${f.group})` : ''}</span>
                  {f.flags.map((x) => <span key={x} className={CHIP}>{x}</span>)}
                </div>
                {f.reason && <p className={`${HINT} mt-1`}>Raison : {f.reason}</p>}
                <ActionForm action={setControversyAction} className="mt-1 flex flex-wrap items-center gap-3">
                  <Hidden name="idolId" value={f.idolId} />
                  <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="controversy" defaultChecked={f.controversy} /> Controverse : aucun post</label>
                  <Submit>Enregistrer le drapeau</Submit>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function BirthdaysPage(): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <BirthdaysPageBody />
    </Shell>
  );
}
