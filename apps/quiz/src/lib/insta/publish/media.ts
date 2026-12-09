// INSTA-1: what the publisher needs from outside, as injected interfaces. The crons receive the real implementations from wire.ts.
//
// ONE MEDIA PATH (INSTA-1 integration decision): the slides are rendered ONCE, when the owner taps "Approuver" (logic.ts storeMedia, through
// the renderer of wire.ts), and stored in the private bucket with their SHA-256 in insta_posts.media. The publisher never renders: it
// downloads each stored file, checks its hash, and only then signs URLs for Meta. A missing file or a hash that differs is a counted failure
// and an alert (MediaProblem). So what Meta receives is, byte for byte, what the owner approved. The manual kit reads the same files.
import type { InstaPostRow } from '../rows';

/** Renders the slides of a post to JPEG (1080 wide, sRGB, under 8 MB each). One buffer per slide, in order. Used at approval only. */
export interface SlideRenderer {
  jpegs(post: InstaPostRow): Promise<Buffer[]>;
}

/** Where Meta fetches the images: Meta needs a public URL at the time of the call (I3 4.4). A signed URL of the private bucket, 2 hours. */
export interface MediaHost {
  /** Stores a JPEG at `path` of the private bucket (overwrite allowed: the path carries the hash, so a retry writes the same bytes). */
  put(path: string, jpeg: Buffer): Promise<void>;
  /** The stored bytes, or null when the file is missing. */
  get(path: string): Promise<Buffer | null>;
  /** A URL Meta can fetch for the next 2 hours. */
  signedUrl(path: string): Promise<string>;
}

export type RightsVerdict = { ok: true } | { ok: false; reason: string };

/**
 * The rights gate (I3 4.2), run again just before every Meta call. `reason` is a short code (no caption, no URL, no name).
 * wire.ts chains the built-in one of guard.ts, lane B's rights guard (rights/rights.ts, through the stored asset) and the birthday re-check; all must pass.
 */
export interface RightsGate {
  check(post: InstaPostRow): Promise<RightsVerdict>;
}

export type MediaProblemCode = 'media_missing' | 'media_hash_mismatch' | 'media_invalid';

/** The stored media of an approved post cannot be used as approved. The publisher counts a failed attempt and raises the alert of the same code. */
export class MediaProblem extends Error {
  readonly code: MediaProblemCode;
  constructor(code: MediaProblemCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = 'MediaProblem';
    this.code = code;
  }
}
