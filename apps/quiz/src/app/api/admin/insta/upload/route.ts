import { createHash, randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';
import sharp from 'sharp';

import { journaled } from '@/lib/admin/journal';
import { adminNotFound, ADMIN_RESPONSE_HEADERS, requireAdmin } from '@/lib/admin/guard';
import { insertAsset, logRun } from '@/lib/insta/store';

import { BUCKET } from '@/app/(site)/admin/insta/data';
import { instaEnabled } from '@/lib/insta/flags';
import { instaDb } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';
import type { NewAsset } from '@/lib/insta/store';

// POST /api/admin/insta/upload (INSTA-1 lane C): one image for the image slots, as multipart. Same origin only, admin only, the INSTA_ENABLED flag on.
// The file is re-encoded (turned upright, 2000 px at most, JPEG, every metadata field dropped, GPS included) before it is stored in the private bucket,
// and the insta_assets row starts with verified = false. The answer is one French sentence: never a path, never a stack.
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** A small flat PNG can declare 16000x16000 and decode to about 1 GB: refuse anything above 40 million pixels before decoding. */
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_BYTES = 4_000_000;
const LICENCES = ['cc0', 'public_domain', 'cc_by', 'cc_by_sa'] as const;

const reply = (ok: boolean, message: string, status = 200, extra: object = {}): NextResponse => NextResponse.json({ ok, message, ...extra }, { status, headers: { ...ADMIN_RESPONSE_HEADERS } });
const text = (fd: FormData, k: string, max: number): string => String(fd.get(k) ?? '').trim().slice(0, max);

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  if (!instaEnabled()) return adminNotFound();
  const db = instaDb();
  // The Origin header, when the browser sends one, must be this server's own host (the session cookie is also SameSite). Checked here, after the
  // guard, as the admin lock wants (admin-lock.static.test.ts: no origin check outside a guarded function).
  // A missing Origin is accepted on purpose: same-origin form posts and some browsers omit it, and the admin session cookie is SameSite, so a cross-site post carries no session.
  const origin = req.headers.get('origin');
  if (origin !== null) {
    let own = false;
    try { own = new URL(origin).host === (req.headers.get('host') ?? ''); } catch { own = false; }
    if (!own) return adminNotFound();
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES + 50_000) return reply(false, 'Fichier trop lourd : 4 Mo au maximum. Exportez la photo en JPEG réduit.', 413);

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return reply(false, 'Formulaire illisible.', 400);
  }
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) return reply(false, 'Choisissez un fichier.', 400);
  if (file.size > MAX_BYTES) return reply(false, 'Fichier trop lourd : 4 Mo au maximum.', 413);

  const kind = text(fd, 'kind', 20);
  const author = text(fd, 'author', 120);
  if (author === '') return reply(false, 'L\'auteur est obligatoire.', 400);
  if (fd.get('subjectAdult') !== 'on') return reply(false, 'Cochez la case sur la personne photographiée (adulte, aucun enfant identifiable).', 400);

  let meta: Pick<NewAsset, 'kind' | 'licence' | 'source_url' | 'commons_title'>;
  if (kind === 'owner_upload') {
    if (fd.get('ownPhoto') !== 'on') return reply(false, 'Cochez « J\'ai pris cette photo moi-même ».', 400);
    meta = { kind: 'owner_upload', licence: 'owner', source_url: null, commons_title: null };
  } else if (kind === 'commons') {
    const licence = text(fd, 'licence', 20);
    const title = text(fd, 'commonsTitle', 200);
    const url = text(fd, 'sourceUrl', 300);
    let host = '';
    try { const u = new URL(url); host = u.protocol === 'https:' ? u.hostname : ''; } catch { host = ''; }
    if (!(LICENCES as readonly string[]).includes(licence)) return reply(false, 'Licence inconnue.', 400);
    if (!title.startsWith('File:')) return reply(false, 'Le titre Commons commence par « File: ».', 400);
    if (host !== 'commons.wikimedia.org') return reply(false, 'Le lien doit être une page https://commons.wikimedia.org/...', 400);
    meta = { kind: 'commons', licence: licence as (typeof LICENCES)[number], source_url: url, commons_title: title };
  } else {
    return reply(false, 'Origine inconnue.', 400);
  }

  let jpeg: Buffer;
  let width: number;
  let height: number;
  try {
    const input = Buffer.from(await file.arrayBuffer());
    const info = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    if (!['jpeg', 'png', 'webp'].includes(info.format ?? '')) return reply(false, 'Format refusé : JPEG, PNG ou WebP seulement.', 415);
    const out = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
    jpeg = out.data;
    width = out.info.width;
    height = out.info.height;
  } catch {
    return reply(false, 'Image illisible.', 415);
  }

  const path = `uploads/${randomUUID()}.jpg`;
  const up = await db.storage.from(BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', upsert: false });
  if (up.error) return reply(false, 'Le stockage a refusé le fichier : le bucket insta-media existe-t-il (SQL 001) ?', 502);
  try {
    const row = await insertAsset(db, { ...meta, file_path: path, author, subject_adult: true, width, height, sha256: createHash('sha256').update(jpeg).digest('hex'), created_by: gate.user.id });
    await logRun(db, { runId: randomUUID(), kind: 'admin', outcome: 'ok', detail: { action: 'upload_asset', assetId: row.id, kind: meta.kind } });
    return journaled(reply(true, `Image enregistrée (n° ${row.id}). Cochez « vérifié » après contrôle de l'auteur et de la licence.`, 200, { id: row.id }), gate.user.id, { action: 'insta.upload', type: 'insta_asset', id: row.id });
  } catch {
    await db.storage.from(BUCKET).remove([path]);
    return reply(false, 'L\'enregistrement a échoué : rien n\'a été gardé.', 500);
  }
}
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
