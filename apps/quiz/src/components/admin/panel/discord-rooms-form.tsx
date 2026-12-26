'use client';

// AD-7 bis: one Discord room: its state, the switch and the test button. The actions re-check the lock on the server.
import { useActionState } from 'react';

import type { RoomState } from '@/app/sites/[site]/(hub)/door-panel/systeme/actions';

type Action = (prev: RoomState | null, fd: FormData) => Promise<RoomState>;

interface Props {
  readonly room: string;
  readonly label: string;
  readonly on: boolean;
  readonly canTest: boolean;
  readonly switchAction: Action;
  readonly testAction: Action;
}

export function DiscordRoomForm({ room, label, on, canTest, switchAction, testAction }: Props): React.ReactElement {
  const [switched, toggle, toggling] = useActionState(switchAction, null);
  const [tested, test, testing] = useActionState(testAction, null);
  return (
    <li>
      <b>{label}</b>
      <span className="bva-m">{on ? 'Activé' : 'Coupé'}</span>
      {room === 'urgent' ? <p>Attention : couper ce salon coupe aussi les alertes P0, les plus graves.</p> : null}
      <form action={toggle}>
        <input type="hidden" name="room" value={room} />
        <input type="hidden" name="on" value={on ? '0' : '1'} />
        <button type="submit" disabled={toggling} aria-label={`${on ? 'Couper' : 'Activer'} : ${label}`}>{on ? 'Couper' : 'Activer'}</button>
      </form>
      <form action={test}>
        <input type="hidden" name="room" value={room} />
        <button type="submit" disabled={testing || !canTest} aria-label={`Envoyer un test : ${label}`}>Envoyer un test</button>
      </form>
      <p role="status">{[switched?.text, tested?.text].filter(Boolean).join(' ')}</p>
    </li>
  );
}
