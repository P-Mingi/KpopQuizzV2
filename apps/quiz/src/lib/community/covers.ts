// CM-5: the cover photo of a post, the parts both sides share. A member's photo is checked by nsfwjs, re-encoded, stored in a PRIVATE bucket and shown only after a
// human click (docs: the review queue of the staff page). Until then the post shows its generated cover. Nothing here knows or shows an age.

import { spaceAssetUrl } from '@/lib/verse/presentation/asset-url';

export const COVER_PRIVATE_BUCKET = 'cm-covers-private';
/** The approved photo is copied here (the existing public bucket of the site), under community/covers/. */
export const COVER_PUBLIC_BUCKET = 'verse-space-assets';
export const COVER_MAX_EDGE = 1600;
/** The platform body limit is 4.5 MB: the browser sends a JPEG of 1600 px, well under it. */
export const COVER_MAX_BYTES = Math.floor(4.5 * 1024 * 1024);
export const COVER_REVIEW_HOURS = 72;

/** The reasons a moderator picks when a photo is refused. They stay in the database; the author is never told which one. */
export const COVER_REFUSE_REASONS = [
  { code: 'person', label: 'A person we cannot place' },
  { code: 'selfie', label: 'Selfie or photo of a fan' },
  { code: 'explicit', label: 'Nudity or violence' },
  { code: 'contact', label: 'Contact details or a QR code' },
  { code: 'agency', label: 'Agency or press photo' },
  { code: 'mv', label: 'Capture of a video' },
  { code: 'rights', label: 'Not the author\'s photo' },
  { code: 'other', label: 'Other' },
] as const;
export type CoverRefuseReason = (typeof COVER_REFUSE_REASONS)[number]['code'];
export const isRefuseReason = (v: unknown): v is CoverRefuseReason => COVER_REFUSE_REASONS.some((r) => r.code === v);

export type CoverReview = 'pending' | 'refused' | 'expired';
export type PostCover =
  | { kind: 'library'; photo_id: number }
  | { kind: 'generated'; review?: CoverReview }
  | { kind: 'upload'; upload_id: number; path?: string }
  | null;

/** What a card or a page draws for a cover: the photo (approved only), the generated cover, or nothing. */
export type CoverDraw = { mode: 'photo'; url: string } | { mode: 'generated'; review: CoverReview | null } | { mode: 'none' };

export function coverDraw(cover: PostCover | undefined): CoverDraw {
  if (!cover) return { mode: 'none' };
  if (cover.kind === 'upload') {
    const url = cover.path ? spaceAssetUrl(cover.path) : null;
    return url ? { mode: 'photo', url } : { mode: 'generated', review: 'pending' };
  }
  if (cover.kind === 'generated') return { mode: 'generated', review: cover.review ?? null };
  return { mode: 'none' }; // a library photo has no picture in the library yet (no photo rows), so no frame is drawn
}

/** The line under a title for the author of a post whose photo is not showing (honest: it never says why). */
export function reviewLine(r: CoverReview | null): string | null {
  if (r === 'pending') return 'Your photo is being reviewed';
  if (r === 'refused') return 'Your photo was not accepted';
  if (r === 'expired') return 'Your photo was not reviewed in time';
  return null;
}

/** The cover as the server stores it: no review state, no public path (those belong to the author's view, never to a request). */
export function bareCover(c: PostCover | undefined): { kind: 'library'; photo_id: number } | { kind: 'generated' } | { kind: 'upload'; upload_id: number } | null {
  if (!c) return null;
  if (c.kind === 'library') return { kind: 'library', photo_id: c.photo_id };
  if (c.kind === 'upload') return { kind: 'upload', upload_id: c.upload_id };
  return { kind: 'generated' };
}

/**
 * What the editor sends for the cover. A new post always sends it. An edit sends it only when the author changed it: an unchanged cover is left out, so saving a text
 * correction never touches a photo that is waiting for a review (and never echoes a review state back to the server).
 */
export function coverToSend(isEdit: boolean, initial: PostCover | undefined, current: PostCover | undefined): ReturnType<typeof bareCover> | undefined {
  const now = bareCover(current);
  if (isEdit && JSON.stringify(bareCover(initial)) === JSON.stringify(now)) return undefined;
  return now;
}
