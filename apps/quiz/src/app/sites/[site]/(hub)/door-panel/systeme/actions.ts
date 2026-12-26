'use server';

// AD-7 bis: the switches and the test button of the Discord rooms. A server action is a public POST endpoint: each one checks the
// door and the admin lock again, takes only a room of the fixed list, and writes a journal line.
import { revalidatePath } from 'next/cache';

import { askRelay } from '@/lib/admin/discord-relay';
import { ROOM_LABELS, TEST_WORDS } from '@/lib/admin/discord-rooms';
import { adminDoorOfRequest } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { logAdminAction } from '@/lib/admin/journal';
import { isRoom, setSwitch, type Room } from '@/lib/admin/switches';

import type { JournalEntry } from '@/lib/admin/journal';

export interface RoomState {
  readonly ok: boolean;
  readonly text: string;
}

const REFUSED: RoomState = { ok: false, text: 'Accès refusé.' };

const roomOf = (fd: FormData): Room | null => {
  const v = fd.get('room');
  return isRoom(v) ? v : null;
};

async function guarded(what: JournalEntry, fn: (adminId: string) => Promise<RoomState>): Promise<RoomState> {
  if (!(await adminDoorOfRequest())) return REFUSED;
  const ctx = await requireAdmin('check');
  if (!ctx) return REFUSED;
  const r = await fn(ctx.user.id);
  if (r.ok) await logAdminAction(ctx.user.id, what);
  return r;
}

export async function switchRoomAction(_prev: RoomState | null, fd: FormData): Promise<RoomState> {
  const room = roomOf(fd);
  const on = fd.get('on') === '1';
  return guarded({ action: 'discord.switch.'.concat(on ? 'on.' : 'off.', String(room)) }, async (adminId) => {
    if (!room) return { ok: false, text: 'Salon inconnu.' };
    const saved = await setSwitch(room, on, adminId);
    if (saved !== 'ok') return { ok: false, text: saved === 'missing' ? 'Réglage impossible : la table des interrupteurs n\'est pas encore créée.' : 'Réglage non enregistré, réessayez.' };
    revalidatePath('/sites/[site]/door-panel/systeme', 'page');
    return { ok: true, text: `${ROOM_LABELS[room]} : ${on ? 'activé' : 'coupé'}.` };
  });
}

export async function testRoomAction(_prev: RoomState | null, fd: FormData): Promise<RoomState> {
  const room = roomOf(fd);
  return guarded({ action: 'discord.test.'.concat(String(room)) }, async () => {
    if (!room) return { ok: false, text: 'Salon inconnu.' };
    const outcome = await askRelay(room);
    return { ok: outcome === 'sent', text: TEST_WORDS[outcome] };
  });
}
