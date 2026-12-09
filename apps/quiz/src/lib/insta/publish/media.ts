// INSTA-1 lane D: what the publisher needs from outside, as injected interfaces. The crons receive the real implementations from wire.ts.
// Lane B (rendering) supplies the slide renderer and the rights gate; until ORCH merges B, wire.ts hands the crons a renderer that throws
// "renderer not wired", and the publisher refuses to publish (a counted failure and an alert) rather than publish without media.
import type { InstaPostRow } from '../rows';

/** Renders the slides of a post to JPEG (1080 wide, sRGB, under 8 MB each). One buffer per slide, in order. */
export interface SlideRenderer {
  jpegs(post: InstaPostRow): Promise<Buffer[]>;
}

/** Where Meta fetches the images: Meta needs a public URL at the time of the call (I3 4.4). A signed URL of the private bucket, 2 hours. */
export interface MediaHost {
  /** Stores a JPEG at `path` of the private bucket (overwrite allowed: a stage retry writes the same bytes). */
  put(path: string, jpeg: Buffer): Promise<void>;
  /** A URL Meta can fetch for the next 2 hours. */
  signedUrl(path: string): Promise<string>;
}

export type RightsVerdict = { ok: true } | { ok: false; reason: string };

/**
 * The rights gate (I3 4.2), run again just before every Meta call. `reason` is a short code (no caption, no URL, no name).
 * Lane B's guard plugs in here; wire.ts also keeps the built-in one of guard.ts, and both must pass.
 */
export interface RightsGate {
  check(post: InstaPostRow): Promise<RightsVerdict>;
}

/** Thrown by the placeholder renderer of wire.ts until lane B is wired. */
export class RendererNotWired extends Error {
  constructor() {
    super('renderer not wired: lane B render module is not merged, nothing can be published');
    this.name = 'RendererNotWired';
  }
}
