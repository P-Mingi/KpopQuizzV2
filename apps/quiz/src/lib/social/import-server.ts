// SOCIAL-1 S1c: the server side of the draft import. SERVER ONLY. Three steps, each called by the admin route (requireAdmin first):
//   plan     the drafts (JSON) and what the browser says of its files: the same checks as the preview, plus "déjà importé"; answers the
//            pictures to send. Nothing is written.
//   upload   one picture of one accepted draft: read again here (type, size), metadata dropped (sharp re-encodes it, GPS included), stored
//            in the public bucket social-media at a path the server names from the key (draft.ts mediaPath).
//   commit   the drafts again: every picture is read back from the bucket and checked on its real bytes (type, size in pixels, weight,
//            SHA-256), then each accepted draft is inserted in status guarded, one by one (a refused one does not stop the others), and
//            the pictures of a refused draft are removed.
import { createHash } from 'node:crypto';

import sharp from 'sharp';

import { checkImport, FILE_MAX_BYTES, FILE_NAME, mediaPath, mimeOfName } from './draft';
import { imageInfo } from './image-size';
import { BUCKET, existingKeys, insertPosts } from './store';

import type { CheckedDraft, MediaFact } from './draft';
import type { NewSocialPost, SocialMedia } from './rows';
import type { Db } from './store';

export type ReportStatus = 'ok' | 'refused' | 'already' | 'imported';
export interface ReportRow { readonly source: string; readonly key: string | null; readonly status: ReportStatus; readonly reasons: readonly string[] }
export interface Upload { readonly key: string; readonly index: number; readonly file: string }
export interface DraftIn { readonly source: string; readonly json: unknown }
export interface FileIn { readonly name: string; readonly bytes: number; readonly mime: string | null; readonly width: number | null; readonly height: number | null }

const KEY = /^[A-Za-z0-9._:-]{8,200}$/;
/** A small flat PNG can declare 16000x16000 and decode to about 1 GB: refuse anything above 40 million pixels before decoding. */
const MAX_INPUT_PIXELS = 40_000_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The drafts of a request body, at most 50, each { source, json }. Null when the shape is wrong. */
export function draftsOf(body: unknown): DraftIn[] | null {
  if (!isObj(body) || !Array.isArray(body.drafts) || body.drafts.length > 50) return null;
  const out: DraftIn[] = [];
  for (const d of body.drafts) {
    if (!isObj(d) || typeof d.source !== 'string') return null;
    out.push({ source: d.source.slice(0, 200), json: d.json });
  }
  return out;
}

/** What the browser says of its files (plan only: the commit reads the real bytes). */
export function filesOf(body: unknown): FileIn[] {
  if (!isObj(body) || !Array.isArray(body.files)) return [];
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  return body.files.slice(0, 400).filter(isObj).map((f) => ({
    name: typeof f.name === 'string' ? f.name.slice(0, 200) : '', bytes: num(f.bytes) ?? 0,
    mime: f.mime === 'image/jpeg' || f.mime === 'image/png' ? f.mime : null, width: num(f.width), height: num(f.height),
  }));
}

/** The key and the picture names of a raw draft (the commit reads those pictures back before checking the draft). */
function mediaOfRaw(json: unknown): { key: string; files: string[] } | null {
  if (!isObj(json) || typeof json.idempotency_key !== 'string' || !KEY.test(json.idempotency_key)) return null;
  const files = (Array.isArray(json.media) ? json.media : []).slice(0, 20).map((m) => (isObj(m) && typeof m.file === 'string' ? m.file : ''));
  return { key: json.idempotency_key, files };
}

function report(c: CheckedDraft, already: Set<string>, okStatus: ReportStatus): ReportRow {
  if (c.key && already.has(c.key)) return { source: c.source, key: c.key, status: 'already', reasons: ['Déjà importé : rien ne change.'] };
  return { source: c.source, key: c.key, status: c.post ? okStatus : 'refused', reasons: c.reasons };
}

export async function planImport(db: Db, drafts: readonly DraftIn[], files: readonly FileIn[], now = new Date()): Promise<{ problem: string | null; rows: ReportRow[]; uploads: Upload[] }> {
  const byName = new Map(files.map((f) => [f.name, f]));
  const facts = (name: string): MediaFact | undefined => {
    const f = byName.get(name);
    return f ? { bytes: f.bytes, info: f.mime && f.width && f.height ? { mime: f.mime as 'image/jpeg' | 'image/png', width: f.width, height: f.height } : null } : undefined;
  };
  const total = files.reduce((s, f) => s + f.bytes, 0);
  const { checked, problem } = checkImport(drafts, facts, total, now);
  if (problem) return { problem, rows: [], uploads: [] };
  const already = await existingKeys(db, checked.map((c) => c.key).filter((k): k is string => k !== null));
  const rows = checked.map((c) => report(c, already, 'ok'));
  const uploads = checked.flatMap((c, i) => (rows[i]!.status === 'ok' && c.post ? c.post.media.map((m, index) => ({ key: c.post!.idempotency_key, index, file: m.file })) : []));
  return { problem: null, rows, uploads };
}

/** Stores one picture. Answers null when stored, else the French reason. */
export async function storeUpload(db: Db, key: string, index: number, name: string, bytes: Uint8Array): Promise<string | null> {
  if (!KEY.test(key) || !Number.isInteger(index) || index < 0 || index > 19 || !FILE_NAME.test(name)) return 'Envoi invalide.';
  if (bytes.length === 0 || bytes.length > FILE_MAX_BYTES) return `${name} : 4 Mo au plus par image.`;
  const info = imageInfo(bytes);
  if (!info) return `${name} : ni JPEG ni PNG lisible.`;
  if (info.mime !== mimeOfName(name)) return `${name} : le contenu ne correspond pas à l'extension.`;
  if (info.width * info.height > MAX_INPUT_PIXELS) return `${name} : image trop grande.`;
  if ((await existingKeys(db, [key])).has(key)) return 'Déjà importé : rien ne change.';
  let clean: Buffer;
  try {
    // rotate() applies the EXIF orientation; the output carries no metadata at all (no GPS, no camera, no author).
    const img = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
    clean = info.mime === 'image/png' ? await img.png().toBuffer() : await img.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  } catch {
    return `${name} : image illisible.`;
  }
  if (clean.length > FILE_MAX_BYTES) return `${name} : plus de 4 Mo une fois nettoyée.`;
  const { error } = await db.storage.from(BUCKET).upload(mediaPath(key, index, name), clean, { contentType: info.mime, upsert: true, cacheControl: '31536000' });
  return error ? `${name} : le stockage a refusé l'image.` : null;
}

async function readBack(db: Db, path: string): Promise<Uint8Array | null> {
  const { data, error } = await db.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

const isDuplicate = (e: unknown): boolean => /duplicate|23505|unique/i.test(e instanceof Error ? e.message : '');

export async function commitImport(db: Db, drafts: readonly DraftIn[], now = new Date()): Promise<{ problem: string | null; rows: ReportRow[] }> {
  const raws = drafts.map((d) => mediaOfRaw(d.json));
  const already = await existingKeys(db, raws.flatMap((r) => (r ? [r.key] : [])));
  // The real bytes of every picture of every draft not yet imported, by file name.
  const facts = new Map<string, MediaFact & { sha256: string; path: string }>();
  let total = 0;
  for (const r of raws) {
    if (!r || already.has(r.key)) continue;
    for (const [index, file] of r.files.entries()) {
      if (!FILE_NAME.test(file)) continue;
      const path = mediaPath(r.key, index, file);
      const bytes = await readBack(db, path);
      if (!bytes) continue;
      total += bytes.length;
      const info = imageInfo(bytes);
      facts.set(file, { bytes: bytes.length, info: info && info.mime === mimeOfName(file) ? info : null, sha256: createHash('sha256').update(bytes).digest('hex'), path });
    }
  }
  const { checked, problem } = checkImport(drafts, (f) => facts.get(f), total, now);
  if (problem) return { problem, rows: [] };
  const rows: ReportRow[] = [];
  for (const c of checked) {
    const row = report(c, already, 'imported');
    if (row.status !== 'imported' || !c.post) {
      rows.push(row);
      if (row.status === 'refused') await removeOf(db, raws[checked.indexOf(c)] ?? null);
      continue;
    }
    const media: SocialMedia[] = c.post.media.map((m) => {
      const f = facts.get(m.file)!;
      return { path: f.path, url: db.storage.from(BUCKET).getPublicUrl(f.path).data.publicUrl, alt: m.alt, mime: f.info!.mime, width: f.info!.width, height: f.info!.height, bytes: f.bytes, sha256: f.sha256 };
    });
    const post: NewSocialPost = { ...c.post, media };
    try {
      const inserted = await insertPosts(db, [post]);
      rows.push(inserted.length === 1 ? row : { ...row, status: 'already', reasons: ['Déjà importé : rien ne change.'] });
    } catch (e) {
      rows.push({ ...row, status: 'refused', reasons: [isDuplicate(e) ? 'Cette image est déjà dans un autre Pin.' : 'La base a refusé ce post.'] });
      await removeOf(db, raws[checked.indexOf(c)] ?? null);
    }
  }
  return { problem: null, rows };
}

async function removeOf(db: Db, raw: { key: string; files: string[] } | null): Promise<void> {
  if (!raw) return;
  const paths = raw.files.flatMap((f, i) => (FILE_NAME.test(f) ? [mediaPath(raw.key, i, f)] : []));
  if (paths.length > 0) await db.storage.from(BUCKET).remove(paths).catch(() => undefined);
}
