// AD-7 bis: Système. The four Discord rooms: on or off, and a test message. The webhooks live on kpopquiz and are never read here;
// the test asks kpopquiz with the shared key. The automatic tasks come with AD-7.
import { DiscordRoomForm } from '@/components/admin/panel/discord-rooms-form';
import { Box, PanelShell } from '@/components/admin/panel/panel-shell';
import { relaySecret } from '@/lib/admin/discord-relay';
import { ROOM_LABELS } from '@/lib/admin/discord-rooms';
import { requireAdminDoor } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { parseSite } from '@/lib/admin/site';
import { readSwitches, ROOMS } from '@/lib/admin/switches';

import { switchRoomAction, testRoomAction } from './actions';

export const dynamic = 'force-dynamic';

interface Props { searchParams?: Promise<{ site?: string | string[] }> }

export default async function HubAdminSystemePage({ searchParams }: Props): Promise<React.ReactElement> {
  const { prefix } = await requireAdminDoor();
  await requireAdmin();
  const site = parseSite((await searchParams)?.site);
  const switches = await readSwitches();
  const relay = relaySecret() !== null;
  return (
    <PanelShell prefix={prefix} site={site} section="systeme" path="/systeme" title="Système">
      <Box>
        <h2>Alertes Discord</h2>
        <p className="bva-m">Le rapport du matin part chaque jour à 07:12 UTC.</p>
        {switches.state === 'missing' ? <p>La table des interrupteurs n&apos;est pas encore créée : tous les salons sont activés.</p> : null}
        {switches.state === 'error' ? <p>Impossible de lire les interrupteurs pour le moment.</p> : null}
        {relay ? null : <p>Bouton de test : non configuré (la clé commune manque sur ce site).</p>}
        <ul>
          {ROOMS.map((room) => (
            <DiscordRoomForm key={room} room={room} label={ROOM_LABELS[room]} on={switches.on[room]} canTest={relay} switchAction={switchRoomAction} testAction={testRoomAction} />
          ))}
        </ul>
      </Box>
      <Box><p className="bva-m">Les tâches automatiques et les fonctions du site ne sont pas encore disponibles ici.</p></Box>
    </PanelShell>
  );
}
