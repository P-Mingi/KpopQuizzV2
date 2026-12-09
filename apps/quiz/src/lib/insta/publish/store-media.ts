// INSTA-1: the stored media of an approved post (the one media path, see media.ts). Pure over an injected MediaHost: no Next, no network of its own.
import { createHash } from 'node:crypto';

import { jpegProblem, slideCountProblem } from './guard';
import { MediaProblem } from './media';

import type { InstaPostRow } from '../rows';
import type { MediaHost } from './media';

export type StoredMedia = InstaPostRow['media'];

export const sha256Of = (b: Buffer): string => createHash('sha256').update(b).digest('hex');

/** Stores the JPEGs at approval. The path carries the first 10 hex digits of the hash, so a second run writes the same file. Returns the `media` column. */
export async function storeApprovedMedia(host: MediaHost, post: Pick<InstaPostRow, 'id' | 'format'>, jpegs: readonly Buffer[]): Promise<StoredMedia> {
  const count = slideCountProblem(post.format, jpegs.length);
  if (count) throw new MediaProblem('media_invalid', count);
  const media: StoredMedia = [];
  for (let n = 0; n < jpegs.length; n += 1) {
    const bytes = jpegs[n] as Buffer;
    const bad = jpegProblem(bytes);
    if (bad) throw new MediaProblem('media_invalid', bad);
    const sha = sha256Of(bytes);
    const path = `m/${post.id}/${String(n + 1).padStart(2, '0')}-${sha.slice(0, 10)}.jpg`;
    await host.put(path, bytes);
    media.push({ path, sha256: sha, width: 1080, height: post.format === 'story' ? 1920 : 1350, kind: 'jpeg' });
  }
  return media;
}

/**
 * The publisher's check: every stored slide is present and its bytes still hash to what was recorded at approval.
 * Throws MediaProblem. Returns the paths in order, ready to be signed.
 */
export async function verifyStoredMedia(host: MediaHost, post: Pick<InstaPostRow, 'format' | 'media' | 'media_ready'>): Promise<string[]> {
  const stored = (post.media ?? []).filter((m) => typeof m.path === 'string' && m.path !== '');
  if (!post.media_ready || stored.length === 0) throw new MediaProblem('media_missing', 'no stored media: approve the post again');
  const count = slideCountProblem(post.format, stored.length);
  if (count) throw new MediaProblem('media_invalid', count);
  for (const m of stored) {
    if (typeof m.sha256 !== 'string' || m.sha256 === '') throw new MediaProblem('media_hash_mismatch', 'a stored slide has no recorded hash');
    const bytes = await host.get(m.path);
    if (bytes === null) throw new MediaProblem('media_missing', 'a stored slide is not in the bucket');
    if (sha256Of(bytes) !== m.sha256) throw new MediaProblem('media_hash_mismatch', 'a stored slide differs from the approved one');
    const bad = jpegProblem(bytes);
    if (bad) throw new MediaProblem('media_invalid', bad);
  }
  return stored.map((m) => m.path);
}
