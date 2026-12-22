// SOCIAL-1 S1b: what the server page hands the client board (plain, serializable). Built by toCard from a social_posts row.
import type { Format, Platform, SocialStatus } from '@/lib/social/contract';
import { inFeed } from '@/lib/social/feed-state';

import type { SocialPostRow } from '@/lib/social/rows';

export interface CardMedia { readonly url: string; readonly alt: string }

export interface SocialCard {
  readonly id: string;
  readonly platform: Platform;
  readonly account: string;
  readonly format: Format;
  readonly pillar: string;
  readonly status: SocialStatus;
  readonly level: number;
  readonly at: string | null;
  readonly caption: string;
  readonly title: string | null;
  readonly media: readonly CardMedia[];
  readonly link: string | null;
  readonly rule: string | null;
  readonly notes: string | null;
  readonly error: string | null;
  readonly postedUrl: string | null;
  /** A Pin approved whose time has passed: Pinterest reads it from its board's feed (computed, nothing written). */
  readonly inFeed: boolean;
}

export function toCard(r: SocialPostRow, now = new Date()): SocialCard {
  return {
    id: r.id, platform: r.platform, account: r.account, format: r.format, pillar: r.pillar, status: r.status, level: r.autopilot_level, at: r.scheduled_at,
    caption: r.caption, title: r.title, media: (r.media ?? []).map((m) => ({ url: m.url, alt: m.alt })), link: r.link_url,
    rule: r.guardian_verdict?.rule_reminder ?? null, notes: r.guardian_verdict?.notes ?? null, error: r.last_error, postedUrl: r.external_url,
    inFeed: inFeed(r, now),
  };
}

/** The Reddit page where the owner submits a post to the sub (the sub's name is checked at import: letters, digits, underscore). */
export const redditSubmitUrl = (sub: string): string => `https://www.reddit.com/r/${encodeURIComponent(sub)}/submit`;

/** The text the owner pastes in a Reddit or manual Instagram post: the caption, then the link when there is one. */
export const pasteText = (c: Pick<SocialCard, 'caption' | 'link'>): string => (c.link ? `${c.caption}\n\n${c.link}` : c.caption);
