'use server';

// AD-2: "Garder", "Retirer" and their undo. A server action is a public POST endpoint: each one checks the door and the admin lock
// again, takes only well formed keys and steps, and writes journal lines.
import { revalidatePath } from 'next/cache';

import { adminDoorOfRequest } from '@/lib/admin/door-guard';
import { requireAdmin } from '@/lib/admin/guard';
import { logAdminAction } from '@/lib/admin/journal';
import { applyQueue, BATCH_MAX, undoQueue, type Outcome, type UndoStep } from '@/lib/admin/queue-actions';
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { JournalEntry } from '@/lib/admin/journal';

export interface QueueResult {
  readonly text: string;
  readonly undo: readonly UndoStep[];
}

const REFUSED: QueueResult = { text: 'Accès refusé.', undo: [] };

async function guarded(what: JournalEntry, fn: (adminId: string) => Promise<Outcome & { text: string }>): Promise<QueueResult> {
  if (!(await adminDoorOfRequest())) return REFUSED;
  const ctx = await requireAdmin('check');
  if (!ctx) return REFUSED;
  const r = await fn(ctx.user.id);
  if (r.done > 0) {
    await logAdminAction(ctx.user.id, what);
    revalidatePath('/sites/[site]/door-panel/traiter', 'page');
  }
  return { text: r.text, undo: r.undo };
}

const words = (r: Outcome, done: string): string => `${done} : ${r.done}.${r.failed > 0 ? ` Non traités (déjà changés ou erreur) : ${r.failed}.` : ''}`;

export async function keepAction(keys: string[]): Promise<QueueResult> {
  return guarded({ action: 'queue.keep' }, async (adminId) => {
    const r = await applyQueue(createServiceRoleClient(), 'keep', Array.isArray(keys) ? keys.slice(0, BATCH_MAX) : [], adminId);
    return { ...r, text: words(r, 'Gardé') };
  });
}

export async function removeAction(keys: string[]): Promise<QueueResult> {
  return guarded({ action: 'queue.remove' }, async (adminId) => {
    const r = await applyQueue(createServiceRoleClient(), 'remove', Array.isArray(keys) ? keys.slice(0, BATCH_MAX) : [], adminId);
    return { ...r, text: words(r, 'Retiré') };
  });
}

export async function undoAction(steps: UndoStep[]): Promise<QueueResult> {
  return guarded({ action: 'queue.undo' }, async (adminId) => {
    const r = await undoQueue(createServiceRoleClient(), steps, adminId);
    return { ...r, text: words(r, 'Annulé') };
  });
}
