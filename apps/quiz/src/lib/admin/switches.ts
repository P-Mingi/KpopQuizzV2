// AD-7 bis: the on/off switches of the four Discord rooms (public.admin_settings, docs/pending-migrations/admin/AD7bis-settings.sql),
// read and written with the service key. A missing table, a missing row or a failed read is "on": a switch can only silence a room
// on purpose, never by accident. A write only after requireAdmin.
import { createServiceRoleClient } from '@/lib/supabase/server';

export const ROOMS = ['urgent', 'queue', 'partners', 'daily'] as const;
export type Room = (typeof ROOMS)[number];

export const isRoom = (v: unknown): v is Room => (ROOMS as readonly unknown[]).includes(v);

const keyOf = (room: Room): string => `discord.${room}`;
const missing = (code: string | undefined): boolean => code === '42P01' || code === 'PGRST205';

export interface Switches {
  readonly state: 'ok' | 'missing' | 'error';
  readonly on: Readonly<Record<Room, boolean>>;
}

export async function readSwitches(): Promise<Switches> {
  const on: Record<Room, boolean> = { urgent: true, queue: true, partners: true, daily: true };
  try {
    const { data, error } = await createServiceRoleClient().from('admin_settings').select('key, enabled').in('key', ROOMS.map(keyOf));
    if (error) return { state: missing(error.code) ? 'missing' : 'error', on };
    for (const row of (data ?? []) as { key: string; enabled: boolean }[]) {
      const room = ROOMS.find((r) => keyOf(r) === row.key);
      if (room) on[room] = row.enabled !== false;
    }
    return { state: 'ok', on };
  } catch {
    return { state: 'error', on };
  }
}

export async function isSwitchOn(room: Room): Promise<boolean> {
  return (await readSwitches()).on[room];
}

export async function setSwitch(room: Room, enabled: boolean, adminId: string): Promise<'ok' | 'missing' | 'error'> {
  try {
    const { error } = await createServiceRoleClient().from('admin_settings')
      .upsert({ key: keyOf(room), enabled, updated_at: new Date().toISOString(), updated_by: adminId }, { onConflict: 'key' });
    return !error ? 'ok' : missing(error.code) ? 'missing' : 'error';
  } catch {
    return 'error';
  }
}
