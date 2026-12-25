import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

import { journaled } from '@/lib/admin/journal';
import { adminNotFound, ADMIN_RESPONSE_HEADERS, requireAdmin } from '@/lib/admin/guard';
import { SOCIAL_TAG } from '@/lib/social/contract';
import { socialSite } from '@/lib/social/flags';
import { commitImport, draftsOf, filesOf, planImport, storeUpload } from '@/lib/social/import-server';
import { socialDb, socialLive } from '@/lib/social/store';

import type { NextRequest } from 'next/server';

// POST /api/admin/social/import (SOCIAL-1 S1c): the import of the kq-social drafts into the social queue. Admin only, same origin only,
// kpopquiz.org only. The browser never holds a key: the service role client stays on the server (lib/social/store.ts).
//   JSON { step: 'plan', drafts, files }   the dry run: the report of each draft and the pictures to send; nothing written
//   multipart { key, index, name, file }   one picture of one accepted draft (4 MB at most), cleaned and stored in social-media
//   JSON { step: 'commit', drafts }         reads the pictures back, checks them on their real bytes, inserts the PASS drafts (guarded)
// The answer is French sentences, never a path or a stack.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const JSON_MAX = 1_000_000;
const UPLOAD_MAX = 4_100_000;

const reply = (ok: boolean, message: string, status = 200, extra: object = {}): NextResponse =>
  NextResponse.json({ ok, message, ...extra }, { status, headers: { ...ADMIN_RESPONSE_HEADERS } });

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  if (!socialSite()) return adminNotFound();
  // The Origin, when sent, must be this server's own host (checked after the guard, as admin-lock.static.test.ts wants). A missing Origin is
  // accepted: the admin session cookie is SameSite, so a cross-site post carries no session.
  const origin = req.headers.get('origin');
  if (origin !== null) {
    let own = false;
    try { own = new URL(origin).host === (req.headers.get('host') ?? ''); } catch { own = false; }
    if (!own) return adminNotFound();
  }
  const db = socialDb();
  if (!(await socialLive(db).catch(() => false))) return reply(false, 'Le SQL SOCIAL-1 n\'est pas appliqué : rien n\'est importé.', 409);
  const length = Number(req.headers.get('content-length') ?? 0);

  try {
    if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
      if (length > UPLOAD_MAX) return reply(false, 'Image trop lourde : 4 Mo au plus.', 413);
      const fd = await req.formData();
      const file = fd.get('file');
      if (!(file instanceof File)) return reply(false, 'Aucune image reçue.', 400);
      const problem = await storeUpload(db, String(fd.get('key') ?? ''), Number(fd.get('index')), String(fd.get('name') ?? ''), new Uint8Array(await file.arrayBuffer()));
      return journaled(problem ? reply(false, problem, 400) : reply(true, 'Image envoyée.'), gate.user.id, { action: 'social.image' });
    }
    if (length > JSON_MAX) return reply(false, 'Brouillons trop longs (1 Mo de JSON au plus).', 413);
    const raw = await req.text();
    if (raw.length > JSON_MAX) return reply(false, 'Brouillons trop longs (1 Mo de JSON au plus).', 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return reply(false, 'Requête illisible.', 400); }
    const drafts = draftsOf(body);
    const step = typeof body === 'object' && body !== null ? (body as { step?: unknown }).step : null;
    if (!drafts || (step !== 'plan' && step !== 'commit')) return reply(false, 'Requête invalide.', 400);
    if (step === 'plan') {
      const plan = await planImport(db, drafts, filesOf(body));
      return plan.problem ? reply(false, plan.problem, 400) : reply(true, 'Aperçu prêt.', 200, { rows: plan.rows, uploads: plan.uploads });
    }
    const done = await commitImport(db, drafts);
    if (done.problem) return reply(false, done.problem, 400);
    const n = done.rows.filter((r) => r.status === 'imported').length;
    if (n > 0) {
      revalidatePath('/admin/social');
      try { revalidateTag(SOCIAL_TAG, { expire: 0 }); } catch { /* outside a request there is no cache to expire */ }
    }
    return journaled(reply(true, `${n} post${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''} en statut à approuver.`, 200, { rows: done.rows }), gate.user.id, { action: 'social.import' });
  } catch (e) {
    console.error('[social import] failed:', e instanceof Error ? e.message.slice(0, 200) : 'unknown');
    return reply(false, 'Erreur inattendue : relancez l\'import (il ne crée jamais deux fois le même post).', 500);
  }
}

export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
