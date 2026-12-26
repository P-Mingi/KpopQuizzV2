'use server';

// AD-4: suspend and lift. A server action is a public POST endpoint: each one checks the door and the admin lock again, validates its
// input and writes a journal line.
import { revalidatePath } from 'next/cache';

import { adminDoorOfRequest } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { logAdminAction } from '@/lib/admin/journal';
import { isUuid } from '@/lib/admin/players';
import { DURATIONS, liftAccount, suspendAccount, type SuspendOutcome } from '@/lib/admin/suspensions';
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { JournalEntry } from '@/lib/admin/journal';

export interface PlayerState { readonly ok: boolean; readonly text: string }

const REFUSED: PlayerState = { ok: false, text: 'Accès refusé.' };

const SAID: Readonly<Record<SuspendOutcome, string>> = {
  ok: 'Compte suspendu. Ses quiz en ligne sont retirés (les pages peuvent rester visibles jusqu\'à une heure).',
  bad_input: 'Choisissez une durée et un motif de 300 caractères au plus.',
  ok_session_kept: 'Compte suspendu, mais sa connexion en cours n\'a pas pu être coupée.',
  admin: 'Vous ne pouvez pas suspendre votre propre compte.',
  not_found: 'Ce compte n\'existe plus.',
  already_blocked: 'Ce compte est déjà bloqué : rien n\'a changé.',
  not_applied: 'La table des suspensions n\'est pas encore créée.',
  failed: 'La suspension a échoué en partie : rechargez la page et vérifiez.',
};

async function guarded(what: JournalEntry, fn: (adminId: string) => Promise<PlayerState>): Promise<PlayerState> {
  if (!(await adminDoorOfRequest())) return REFUSED;
  const ctx = await requireAdmin('check');
  if (!ctx) return REFUSED;
  const r = await fn(ctx.user.id);
  if (r.ok) {
    await logAdminAction(ctx.user.id, what);
    revalidatePath('/sites/[site]/door-panel/joueurs', 'page');
  }
  return r;
}

export async function suspendAction(_prev: PlayerState | null, fd: FormData): Promise<PlayerState> {
  const id = String(fd.get('id') ?? '');
  return guarded({ action: 'user.suspend', type: 'user', id }, async (adminId) => {
    const raw = String(fd.get('days') ?? '');
    const days = raw === 'none' ? null : DURATIONS.find((d) => String(d) === raw);
    if (!isUuid(id) || days === undefined) return { ok: false, text: SAID.bad_input };
    const outcome = await suspendAccount(createServiceRoleClient(), { userId: id, days, reason: String(fd.get('reason') ?? ''), adminId });
    return { ok: outcome === 'ok' || outcome === 'ok_session_kept', text: SAID[outcome] };
  });
}

export async function liftAction(_prev: PlayerState | null, fd: FormData): Promise<PlayerState> {
  const id = String(fd.get('id') ?? '');
  return guarded({ action: 'user.lift', type: 'user', id }, async (adminId) => {
    if (!isUuid(id)) return { ok: false, text: 'Compte inconnu.' };
    const outcome = await liftAccount(createServiceRoleClient(), id, adminId);
    return outcome === 'ok' ? { ok: true, text: 'Suspension levée. Seuls les quiz retirés par cette suspension sont remis en ligne.' }
      : { ok: false, text: outcome === 'none' ? 'Aucune suspension à lever.' : 'La levée a échoué, réessayez.' };
  });
}
