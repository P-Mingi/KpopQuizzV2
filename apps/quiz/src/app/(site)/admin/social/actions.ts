'use server';

// SOCIAL-1 S1b: every mutation of /admin/social. Each action re-checks the admin lock (requireAdmin('check'): a server action is a public POST
// endpoint and a layout is not re-run on a client navigation), validates its own input, writes through lib/social/store.ts and answers a
// French sentence. Nothing here publishes anything: SOCIAL_AUTOPUBLISH is forced off in SOCIAL-1 (lib/social/flags.ts).
import { revalidatePath, revalidateTag } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';

import { done, refused } from '@/app/(site)/admin/insta/action-types';
import { logAdminAction } from '@/lib/admin/journal';
import { requireAdmin } from '@/lib/admin/guard';
import { postedUrl, SOCIAL_TAG } from '@/lib/social/contract';
import { socialSite } from '@/lib/social/flags';
import { approveAllGuarded, approvePost, getPost, markPosted, socialDb, unapprovePost, withdrawPost } from '@/lib/social/store';

import type { JournalEntry } from '@/lib/admin/journal';
import type { ActionState } from '@/app/(site)/admin/insta/action-types';
import type { Db } from '@/lib/social/store';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const idOf = (fd: FormData): string | null => {
  const v = String(fd.get('postId') ?? '').trim().toLowerCase();
  return UUID.test(v) ? v : null;
};

type Ctx = { adminId: string; db: Db };

async function guarded(what: JournalEntry, fn: (c: Ctx) => Promise<ActionState>): Promise<ActionState> {
  if (!socialSite()) return refused('Le panneau social existe sur kpopquiz.org seulement.');
  const ctx = await requireAdmin('check');
  if (!ctx) return refused('Accès refusé.');
  try {
    const r = await fn({ adminId: ctx.user.id, db: socialDb() });
    if (r.ok) {
      await logAdminAction(ctx.user.id, what);
      revalidatePath('/admin/social');
      try { revalidateTag(SOCIAL_TAG, { expire: 0 }); } catch { /* outside a request there is no cache to expire */ }
    }
    return r;
  } catch (e) {
    unstable_rethrow(e);
    console.error('[social panel] action failed:', e instanceof Error ? e.message.slice(0, 200) : 'unknown');
    return refused('Erreur inattendue : rien n\'a été modifié de plus. Réessayez.');
  }
}

const STALE = refused('Ce post a changé entre-temps : rechargez la page.');

export async function approveAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'social.approve', type: 'post', id: fd.get('postId') }, async (c) => {
    const id = idOf(fd);
    if (!id) return refused('Post invalide.');
    const post = await getPost(c.db, id);
    if (!post) return refused('Ce post n\'existe plus.');
    const row = await approvePost(c.db, post, c.adminId);
    if (!row) return STALE;
    return done(row.status === 'manual_pending' ? 'Approuvé : à poster à la main (kit prêt).'
      : row.platform === 'pinterest' ? 'Approuvé : le Pin entre dans le flux de son tableau à son heure.'
        : 'Approuvé. Rien ne part tant que la publication auto est coupée.');
  });
}

export async function unapproveAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'social.unapprove', type: 'post', id: fd.get('postId') }, async (c) => {
    const id = idOf(fd);
    if (!id) return refused('Post invalide.');
    return (await unapprovePost(c.db, id)) ? done('Approbation annulée : le post revient à approuver.') : STALE;
  });
}

export async function withdrawAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'social.withdraw', type: 'post', id: fd.get('postId') }, async (c) => {
    const id = idOf(fd);
    if (!id) return refused('Post invalide.');
    return (await withdrawPost(c.db, id)) ? done('Retiré de la file.') : STALE;
  });
}

/** "Approuver tout ce qui est PASS": the ids of the guarded posts the owner sees (field ids, comma separated, at most 200). */
export async function approveAllAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'social.approve_all' }, async (c) => {
    const ids = String(fd.get('ids') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => UUID.test(s));
    if (ids.length === 0) return refused('Aucun post à approuver.');
    if (ids.length > 200) return refused('Trop de posts d\'un coup (200 au plus).');
    const n = await approveAllGuarded(c.db, ids, c.adminId);
    return n > 0 ? done(`${n} post${n > 1 ? 's' : ''} approuvé${n > 1 ? 's' : ''}.`) : STALE;
  });
}

/** "Marquer comme posté": the URL of the post the owner made by hand (Reddit, manual Instagram), on the platform's own host. */
export async function markPostedAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guarded({ action: 'social.mark_posted', type: 'post', id: fd.get('postId') }, async (c) => {
    const id = idOf(fd);
    if (!id) return refused('Post invalide.');
    const post = await getPost(c.db, id);
    if (!post) return refused('Ce post n\'existe plus.');
    const url = postedUrl(post.platform, String(fd.get('url') ?? ''));
    if (!url) return refused(`Collez le lien du post publié (https, sur ${post.platform === 'reddit' ? 'reddit.com' : post.platform === 'instagram' ? 'instagram.com' : 'pinterest.com'}).`);
    return (await markPosted(c.db, id, url)) ? done('Marqué comme posté.') : STALE;
  });
}
