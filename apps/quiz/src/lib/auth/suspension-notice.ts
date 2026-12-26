// AD-4: what a suspended player is told on /banned. The sign-in callback reads the open suspension with the service key (the table is
// closed to players) and hands it over in a short httpOnly cookie of that one page, never in the address. An older ban says nothing more.
import { createServiceRoleClient } from '@/lib/supabase/server';

export const NOTICE_COOKIE = 'bv-suspension';
export const NOTICE_OPTIONS = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/banned', maxAge: 600 } as const;

export interface Notice { readonly reason: string; readonly until: string | null }

export async function suspensionNotice(userId: string, bannedAt: string): Promise<string | null> {
  try {
    const { data, error } = await createServiceRoleClient().from('account_suspensions')
      .select('reason, starts_at, ends_at').eq('user_id', userId).is('lifted_at', null).maybeSingle();
    const row = data as { reason: string; starts_at: string; ends_at: string | null } | null;
    if (error || !row || Date.parse(row.starts_at) !== Date.parse(bannedAt)) return null;
    return JSON.stringify({ reason: row.reason, until: row.ends_at });
  } catch {
    return null;
  }
}

export function parseNotice(value: string | undefined): Notice | null {
  if (!value) return null;
  try {
    const n = JSON.parse(value) as Partial<Notice>;
    if (typeof n.reason !== 'string' || n.reason.length > 300) return null;
    return { reason: n.reason, until: typeof n.until === 'string' && !Number.isNaN(Date.parse(n.until)) ? n.until : null };
  } catch {
    return null;
  }
}
