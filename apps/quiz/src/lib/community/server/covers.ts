// CM-5: the cover photo routes. POST /api/community/covers (the member: the JPEG, nsfwjs, re-encode, private bucket, a row to review) and
// GET/POST /api/community/mod/covers (staff at aal2: the queue with short signed links, approve or refuse). The database decides who may do what
// (cm_cover_* functions, AM05-covers.sql, private file); this file does the files. A photo that nsfwjs refuses is never stored. A model that is down answers 503
// and nothing is stored or shown. The answers never differ by the age of the member (the database keeps or drops the file on its own).

import { createHash, randomUUID } from 'node:crypto';

import { SITE } from '@/lib/site/registry';

import { COVER_MAX_BYTES, COVER_MAX_EDGE, COVER_PRIVATE_BUCKET, COVER_PUBLIC_BUCKET, COVER_REFUSE_REASONS, isRefuseReason } from '../covers';
import { CmError } from '../types';

import { engineRpc } from './engine-rpc';
import { json, notFound, query, run, toInt } from './route-kit';
import { int, lit, obj, opt, str } from './shape';

import type { NextRequest, NextResponse } from 'next/server';

const SITE_ID = SITE.id;

export interface CoverVerdict { nsfw: boolean; scores: Record<string, number> }
export interface CoverStorage {
  putPrivate(path: string, bytes: Uint8Array): Promise<boolean>;
  getPrivate(path: string): Promise<Uint8Array | null>;
  putPublic(path: string, bytes: Uint8Array): Promise<boolean>;
  remove(files: Array<{ bucket: 'private' | 'public'; path: string }>): Promise<void>;
  signed(path: string, seconds: number): Promise<string | null>;
}
export interface CoverPorts {
  /** Re-encodes to a JPEG of at most COVER_MAX_EDGE (EXIF, so GPS, is dropped). null: not a readable image. */
  encode(input: Uint8Array): Promise<Uint8Array | null>;
  classify(jpeg: Uint8Array): Promise<CoverVerdict>;
  storage: CoverStorage;
}

let injected: CoverPorts | null = null;
/** A test replaces the ports (null restores the real ones). Never used by production code. */
export function useCoverPorts(p: CoverPorts | null): void { injected = p; }

async function realPorts(): Promise<CoverPorts> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient();
  return {
    async encode(input) {
      const sharp = (await import('sharp')).default;
      try {
        const meta = await sharp(input).metadata();
        if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages ?? 1) > 1) return null;
        return new Uint8Array(await sharp(input).rotate().resize(COVER_MAX_EDGE, COVER_MAX_EDGE, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer());
      } catch { return null; }
    },
    async classify(jpeg) {
      const { classifyJpeg } = await import('@/lib/moderation/nsfw');
      const r = await classifyJpeg(jpeg);
      return { nsfw: r.nsfw, scores: { ...r.scores } };
    },
    storage: {
      async putPrivate(path, bytes) { return !(await db.storage.from(COVER_PRIVATE_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false })).error; },
      async getPrivate(path) { const r = await db.storage.from(COVER_PRIVATE_BUCKET).download(path); return r.error || !r.data ? null : new Uint8Array(await r.data.arrayBuffer()); },
      async putPublic(path, bytes) { return !(await db.storage.from(COVER_PUBLIC_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true })).error; },
      async remove(files) {
        for (const b of ['private', 'public'] as const) {
          const paths = files.filter((f) => f.bucket === b).map((f) => f.path);
          if (paths.length) await db.storage.from(b === 'private' ? COVER_PRIVATE_BUCKET : COVER_PUBLIC_BUCKET).remove(paths);
        }
      },
      async signed(path, seconds) { const r = await db.storage.from(COVER_PRIVATE_BUCKET).createSignedUrl(path, seconds); return r.error ? null : r.data.signedUrl; },
    },
  };
}
const ports = async (): Promise<CoverPorts> => injected ?? realPorts();

const FAN = { write: true, who: 'signed_in', site: SITE_ID, flag: 'community' } as const;
const msg = (error: string, message: string, status: number): NextResponse => json({ error, message }, status);

/** POST /api/community/covers: the body is the picture (the browser already shrank it). Answers { upload_id, state: 'pending' } whatever the member. */
export function postCover(req: NextRequest): Promise<NextResponse> {
  return run(req, FAN, async ({ req: r, userId }) => {
    const declared = Number(r.headers.get('content-length') ?? 0);
    if (declared > COVER_MAX_BYTES) return msg('cover_invalid', 'This photo is too big. Try a smaller one.', 413);
    const raw = new Uint8Array(await r.arrayBuffer());
    if (raw.length > COVER_MAX_BYTES) return msg('cover_invalid', 'This photo is too big. Try a smaller one.', 413);
    if (raw.length < 200) return msg('cover_invalid', 'This file is not a photo we can read.', 415);
    const p = await ports();
    const jpeg = await p.encode(raw);
    if (!jpeg) return msg('cover_invalid', 'This file is not a photo we can read. Use a JPEG, PNG or WebP.', 415);
    let verdict: CoverVerdict;
    try { verdict = await p.classify(jpeg); } catch { return msg('internal', 'We could not check this photo. Try again later.', 503); }
    if (verdict.nsfw) return msg('cover_invalid', 'This photo cannot be used.', 422);
    const sha = createHash('sha256').update(jpeg).digest('hex');
    const path = `${userId}/${randomUUID()}.jpg`;
    const publicPath = `community/covers/${randomUUID()}.jpg`;
    const reg = (await engineRpc('cm_cover_register', { p_actor: userId, p_site: SITE_ID, p_sha256: sha, p_scores: verdict.scores, p_path: path, p_public_path: publicPath })) as { upload_id?: number; keep?: boolean } | null;
    if (!reg || typeof reg.upload_id !== 'number') throw new CmError('internal');
    if (reg.keep === true && !(await p.storage.putPrivate(path, jpeg))) {
      await engineRpc('cm_cover_withdraw', { p_actor: userId, p_id: reg.upload_id }).catch(() => undefined);
      return msg('internal', 'We could not save this photo. Try again.', 500);
    }
    return { ok: true, upload_id: reg.upload_id, state: 'pending' };
  });
}

// ---------------------------------------------------------------------------------------------
// Staff

const STAFF_READ = { write: false, who: 'staff', site: SITE_ID, flag: 'community' } as const;
const STAFF_WRITE = { write: true, who: 'staff', site: SITE_ID, flag: 'community' } as const;
const reviewBody = obj({ id: int(1), decision: lit('approve', 'refuse'), reason: opt(str(1, 20)) });

interface QueueRow { id: number; at: string; path: string; public_path: string; scores: Record<string, number>; author: { handle: string; name?: string } | null; post: { id: number; title: string; space_id: number; slug: string } }
const SIGNED_SECONDS = 300;

/** GET /api/community/mod/covers: the photos waiting for a click, with a 5 minute link each. */
export function getCoverQueue(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => {
    const out = (await engineRpc('cm_cover_queue', { p_actor: userId, p_site: SITE_ID, p_limit: toInt(query(req).limit) ?? 30 })) as { rows?: QueueRow[] };
    const p = await ports();
    const rows = await Promise.all((out.rows ?? []).map(async (x) => ({ id: x.id, at: x.at, author: x.author ? { handle: x.author.handle, name: x.author.name ?? null } : null, post: x.post, url: await p.storage.signed(x.path, SIGNED_SECONDS) })));
    return { rows };
  });
}

/** POST /api/community/mod/covers { id, decision, reason? }: approve copies the photo to the public bucket first, then the database answers; refuse deletes both copies. */
export function postCoverReview(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: reviewBody }, async ({ userId, body }) => {
    const p = await ports();
    if (body.decision === 'refuse' && !isRefuseReason(body.reason)) return json({ error: 'reason_required' }, 422);
    // The row must be one this reviewer can see (the queue answers forbidden to anybody else), and carries the two paths.
    const list = (await engineRpc('cm_cover_queue', { p_actor: userId, p_site: SITE_ID, p_limit: 100 })) as { rows?: QueueRow[] };
    const row = (list.rows ?? []).find((x) => x.id === body.id);
    if (!row) return notFound();
    if (body.decision === 'approve') {
      const bytes = await p.storage.getPrivate(row.path);
      if (!bytes) return msg('internal', 'The photo file is missing. Refuse it or ask the member to send it again.', 500);
      // The public copy goes first: a card never gets a path whose file is not there yet.
      if (!(await p.storage.putPublic(row.public_path, bytes))) return msg('internal', 'The photo could not be published. Try again.', 500);
      await engineRpc('cm_cover_review', { p_actor: userId, p_id: body.id, p_decision: 'approve', p_reason: null });
      await p.storage.remove([{ bucket: 'private', path: row.path }]);
      return { ok: true, id: body.id, status: 'approved' };
    }
    const out = (await engineRpc('cm_cover_review', { p_actor: userId, p_id: body.id, p_decision: 'refuse', p_reason: body.reason })) as { path: string; public_path: string };
    await p.storage.remove([{ bucket: 'private', path: out.path }, { bucket: 'public', path: out.public_path }]);
    return { ok: true, id: body.id, status: 'refused' };
  });
}

/** The hourly sweep: expired and refused photos leave the storage. A database without AM05 answers not_live (skipped). */
export async function runCoverSweep(): Promise<Record<string, unknown>> {
  let out: { files?: Array<{ id: number; path: string; public_path: string }> };
  try {
    out = (await engineRpc('cm_cover_expire')) as typeof out;
  } catch (e) {
    if (e instanceof CmError && e.code === 'not_live') return { ok: true, skipped: 'not_live' };
    throw e;
  }
  const files = out?.files ?? [];
  if (files.length === 0) return { ok: true, purged: 0 };
  const p = await ports();
  await p.storage.remove(files.flatMap((f) => [{ bucket: 'private' as const, path: f.path }, { bucket: 'public' as const, path: f.public_path }]));
  await engineRpc('cm_cover_purged', { p_ids: files.map((f) => f.id) });
  return { ok: true, purged: files.length };
}

export const COVER_REASON_CODES = COVER_REFUSE_REASONS.map((r) => r.code);
