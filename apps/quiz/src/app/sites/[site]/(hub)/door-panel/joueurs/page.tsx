// AD-4: the players: search by pseudo, then one player's page (?id=, since [site] allows no other dynamic segment value): the account,
// its figures, its suspensions, the export. Account deletion keeps its own circuit.
import { number } from '@/components/admin/panel/figure';
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { LiftForm, SuspendForm } from '@/components/admin/panel/player-forms';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { findPlayers, loadPlayer, type Player } from '@/lib/admin/players';
import { first, parseSite } from '@/lib/admin/site';
import { withBasePath } from '@/lib/site/base-path';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { liftAction, suspendAction } from './actions';

export const dynamic = 'force-dynamic';

const date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const when = (iso: string): string => `${date.format(new Date(iso))} UTC`;

interface Props { searchParams?: Promise<{ site?: string | string[]; q?: string | string[]; id?: string | string[] }> }

export default async function HubAdminPlayersPage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const params = await searchParams;
  const site = parseSite(params?.site);
  const q = first(params?.q) ?? '';
  const id = first(params?.id);
  const db = createServiceRoleClient();
  const player = id ? await loadPlayer(db, id) : null;
  const found = id ? null : await findPlayers(db, q);

  return (
    <PanelShell prefix={prefix} site={site} section="joueurs" path="/joueurs" title={player ? player.profile.username : 'Joueurs'}>
      {player ? <PlayerView player={player} back={`${prefix}/joueurs`} /> : (
        <>
          <Box>
            <form action={`${prefix}/joueurs`} method="get">
              <input type="search" name="q" defaultValue={q} placeholder="Pseudo" aria-label="Chercher un pseudo" maxLength={50} autoComplete="off" />
              <button type="submit">Chercher</button>
            </form>
          </Box>
          {id ? <p>Ce compte n&apos;existe pas.</p> : null}
          {found?.failed ? <p role="status">La recherche a échoué. Réessayez.</p> : null}
          {found && found.players.length > 0 ? (
            <Box>
              <ul>
                {found.players.map((p) => (
                  <li key={p.id}>
                    <span><b>{p.username}</b><span className="bva-m">{[p.display_name, `inscrit le ${when(p.created_at)}`, p.banned_at ? 'bloqué' : null].filter(Boolean).join(' · ')}</span></span>
                    <a href={`${prefix}/joueurs?id=${p.id}`}>Fiche</a>
                  </li>
                ))}
              </ul>
            </Box>
          ) : q.length >= 2 && found && !found.failed ? <p>Aucun joueur avec ce pseudo.</p> : <p className="bva-m">Tapez au moins deux caractères.</p>}
        </>
      )}
    </PanelShell>
  );
}

function PlayerView({ player, back }: { player: Player; back: string }): React.ReactElement {
  const { profile, suspensions } = player;
  const open = suspensions?.find((s) => s.lifted_at === null) ?? null;
  return (
    <>
      <p><a href={back}>Retour aux joueurs</a></p>
      <Box>
        <p className="bva-m">Inscrit le {when(profile.created_at)}</p>
        <ul>
          <li><b>Parties jouées</b><span>{number(player.plays)}</span></li>
          <li><b>Quiz créés</b><span>{number(player.quizzes)} (en ligne : {number(player.online)})</span></li>
          <li><b>Signalements envoyés</b><span>{number(player.reports)}</span></li>
          <li><b>Profil public</b><a href={player.publicUrl} target="_blank" rel="noreferrer">Ouvrir</a></li>
        </ul>
      </Box>
      <Box>
        <h2>Suspension</h2>
        {suspensions === null ? <p>Les suspensions ne sont pas lisibles pour le moment.</p> : open ? (
          <>
            <p>Suspendu depuis le {when(open.starts_at)}, {open.ends_at ? `jusqu'au ${when(open.ends_at)}` : 'sans fin'}.</p>
            <p>Motif : {open.reason}</p>
            <LiftForm id={profile.id} action={liftAction} />
          </>
        ) : profile.banned_at ? (
          <p>Banni depuis le {when(profile.banned_at)} par l&apos;ancien bouton, sans durée. Il ne se lève pas depuis cet écran.</p>
        ) : <SuspendForm id={profile.id} action={suspendAction} />}
        {(suspensions ?? []).some((s) => s.lifted_at !== null) ? (
          <ul>
            {(suspensions ?? []).filter((s) => s.lifted_at !== null).map((s) => (
              <li key={s.id}><span><b>{s.reason}</b><span className="bva-m">du {when(s.starts_at)} au {when(s.lifted_at!)}{s.lift_kind === 'expired' ? ', arrivée à son terme' : ', levée à la main'}</span></span></li>
            ))}
          </ul>
        ) : null}
      </Box>
      <Box>
        <h2>Données</h2>
        <p><a href={withBasePath(`/api/admin/user/${profile.id}/export`)} download>Exporter ses données (JSON)</a></p>
        <p className="bva-m">La suppression du compte garde son circuit actuel.</p>
      </Box>
    </>
  );
}
