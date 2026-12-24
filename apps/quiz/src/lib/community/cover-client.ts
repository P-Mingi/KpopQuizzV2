'use client';

// CM-5: the browser side of a cover photo. The picture is shrunk to a JPEG of at most 1600 px on the member's device (the server re-encodes it again and drops the EXIF data
// whatever arrives), then sent as raw bytes. The answer is the same for every member: { upload_id }, or a sentence to show.

import { apiUrl } from './client';
import { COVER_MAX_BYTES, COVER_MAX_EDGE } from './covers';

import type { PostCover } from './covers';

export type CoverUpload = { ok: true; uploadId: number } | { ok: false; message: string };

const NOT_OPEN = 'Cover photos are not open yet. Your post will use a generated cover.';

/** The file as a JPEG of at most COVER_MAX_EDGE px; the file itself when the browser cannot draw it and it is small enough already. null: nothing usable. */
export async function shrinkToJpeg(file: File): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, COVER_MAX_EDGE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k));
    const h = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (blob) return blob;
  } catch { /* fall through to the original */ }
  return /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= COVER_MAX_BYTES ? file : null;
}

export async function uploadCover(blob: Blob, fetchFn: typeof fetch = fetch): Promise<CoverUpload> {
  try {
    const res = await fetchFn(apiUrl('/api/community/covers'), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: blob });
    const j = (await res.json().catch(() => ({}))) as { upload_id?: unknown; message?: unknown; error?: unknown };
    if (res.ok && typeof j.upload_id === 'number') return { ok: true, uploadId: j.upload_id };
    if (typeof j.message === 'string' && j.message) return { ok: false, message: j.message };
    if (res.status === 401 || j.error === 'unauthenticated') return { ok: false, message: 'Sign in to add a photo.' };
    if (j.error === 'rate_limited') return { ok: false, message: 'You have added 3 photos in the last 24 hours. Try again later.' };
    if (j.error === 'account_too_new') return { ok: false, message: 'Photos unlock when your account is 7 days old.' };
    if (res.status === 404 || j.error === 'not_live' || j.error === 'flag_off') return { ok: false, message: NOT_OPEN };
    return { ok: false, message: 'We could not add this photo. Try again.' };
  } catch {
    return { ok: false, message: 'We could not add this photo. Try again.' };
  }
}

export type Retracted = { state: 'withdrawn' } | { state: 'settled'; cover: PostCover } | { state: 'failed' };

/**
 * The author takes back the photo of their post that waits for a review. A 404 only says that nothing was waiting any more (a moderator may have answered meanwhile),
 * so the real cover of the post is read again from the server and returned as it is (published, refused, or the generated one): this never claims the photo is gone.
 */
export async function retractCover(postId: number, fetchFn: typeof fetch = fetch): Promise<Retracted> {
  try {
    const res = await fetchFn(apiUrl('/api/community/covers/retract'), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ post_id: postId }) });
    if (res.ok) return { state: 'withdrawn' };
    if (res.status !== 404) return { state: 'failed' };
    const now = await fetchFn(apiUrl(`/api/community/posts/${postId}`), { credentials: 'same-origin' });
    if (!now.ok) return { state: 'failed' };
    const j = (await now.json().catch(() => null)) as { post?: { cover?: PostCover } } | null;
    if (!j?.post || j.post.cover === undefined) return { state: 'failed' };
    return { state: 'settled', cover: j.post.cover };
  } catch { return { state: 'failed' }; }
}
