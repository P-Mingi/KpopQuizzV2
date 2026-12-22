// SOCIAL-1 S1a: the row shapes of docs/chantier/sql/SOCIAL-1.sql, as the service role client returns them.
import type { Format, Pillar, Platform, SocialStatus } from './contract';

/** One picture of a post, as stored in social_posts.media (an ordered array). path is the object's path in the public bucket social-media. */
export interface SocialMedia {
  readonly path: string;
  readonly url: string;
  readonly alt: string;
  readonly mime: 'image/jpeg' | 'image/png';
  readonly width: number;
  readonly height: number;
  /** The file size in bytes (the RSS enclosure's length, S1d). */
  readonly bytes: number;
  /** SHA-256 of the stored bytes, hex: the same picture is never pinned twice (SQL index social_posts_pin_picture). */
  readonly sha256: string;
}

export interface GuardianVerdict {
  readonly verdict: 'PASS' | 'FAIL';
  readonly at?: string;
  readonly notes?: string;
  /** The sub's rule the owner must keep in mind (Reddit kit). */
  readonly rule_reminder?: string;
}

export interface SocialPostRow {
  readonly id: string;
  readonly idempotency_key: string;
  readonly platform: Platform;
  readonly account: string;
  readonly format: Format;
  readonly pillar: Pillar;
  readonly status: SocialStatus;
  readonly autopilot_level: number;
  readonly scheduled_at: string | null;
  readonly caption: string;
  readonly title: string | null;
  readonly media: readonly SocialMedia[];
  readonly link_url: string | null;
  readonly guardian_verdict: GuardianVerdict;
  readonly approved_by: string | null;
  readonly approved_at: string | null;
  readonly external_container_id: string | null;
  readonly external_post_id: string | null;
  readonly external_url: string | null;
  readonly published_at: string | null;
  readonly attempts: number;
  readonly last_error: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

/** What the import inserts (status guarded, everything else defaults). */
export interface NewSocialPost {
  readonly idempotency_key: string;
  readonly platform: Platform;
  readonly account: string;
  readonly format: Format;
  readonly pillar: Pillar;
  readonly autopilot_level: number;
  readonly scheduled_at: string;
  readonly caption: string;
  readonly title: string | null;
  readonly media: readonly SocialMedia[];
  readonly link_url: string | null;
  readonly guardian_verdict: GuardianVerdict;
}
