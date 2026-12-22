// SOCIAL-1 S1a: the contract of the social queue, the code twin of docs/chantier/sql/SOCIAL-1.sql (table social_posts). Pure, safe in a
// client component. Every list here matches a check constraint of the SQL. The SQL is outside git: the match is checked by hand at each
// review and by the local Postgres proof of SOCIAL-1.sql (kq-guardian, S1a); no test in the repo can read it.
export const PLATFORMS = ['instagram', 'reddit', 'pinterest'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const FORMATS = ['carousel', 'reel', 'story', 'image', 'pin', 'text_post', 'comments'] as const;
export type Format = (typeof FORMATS)[number];

export const PILLARS = ['p1', 'p2', 'p3', 'p4', 'p5'] as const;
export type Pillar = (typeof PILLARS)[number];

export const STATUSES = [
  'draft', 'guarded', 'approved', 'scheduled', 'publishing', 'published', 'published_pending_pinterest', 'failed', 'manual_pending', 'cancelled',
] as const;
export type SocialStatus = (typeof STATUSES)[number];

/** The formats each platform takes in SOCIAL-1. */
export const FORMATS_OF: Readonly<Record<Platform, readonly Format[]>> = {
  instagram: ['carousel', 'reel', 'story', 'image'],
  reddit: ['text_post', 'comments', 'image'],
  pinterest: ['pin'],
};

/** SQL limits (check constraints of social_posts). */
export const CAPTION_MAX = 2200;
export const TITLE_MAX = 300;
export const MEDIA_MAX = 20;
export const ERROR_MAX = 500;

/**
 * The moves the panel makes in SOCIAL-1 (the publishers of SOCIAL-2 and later add theirs). A move not listed here is refused by the store
 * (`update ... where status in (from)`); the SQL trigger social_posts_final_guard refuses any move out of published or cancelled.
 *   approve       guarded -> approved (level 1 or 2) or manual_pending (level 0: Reddit always, Instagram with music)
 *   unapprove     approved or manual_pending -> guarded ("Annuler")
 *   withdraw      guarded -> cancelled ("Retirer de la file")
 *   markPosted    manual_pending -> published ("Marquer comme posté", with the post's URL)
 */
export const MOVES = {
  approve: { from: ['guarded'] },
  unapprove: { from: ['approved', 'manual_pending'] },
  withdraw: { from: ['guarded'] },
  markPosted: { from: ['manual_pending'] },
} as const satisfies Record<string, { from: readonly SocialStatus[] }>;

/** The status an approved post takes: level 0 goes to the owner's hand. */
export const approvedStatus = (autopilotLevel: number): 'approved' | 'manual_pending' => (autopilotLevel === 0 ? 'manual_pending' : 'approved');

/** Statuses that never change again (SQL trigger social_posts_final_guard). */
export const FINAL: readonly SocialStatus[] = ['published', 'cancelled'];

const EMDASH = String.fromCharCode(0x2014);
const ENDASH = String.fromCharCode(0x2013);
/** True when the text holds an em dash (U+2014) or an en dash (U+2013): refused in any player text (SQL check social_posts_no_long_dash). */
export const hasLongDash = (s: string | null | undefined): boolean => !!s && (s.includes(EMDASH) || s.includes(ENDASH));

/** The host a posted link must have, per platform ("Marquer comme posté"). */
export const POSTED_HOSTS: Readonly<Record<Platform, readonly string[]>> = {
  instagram: ['www.instagram.com', 'instagram.com'],
  reddit: ['www.reddit.com', 'reddit.com', 'old.reddit.com'],
  pinterest: ['www.pinterest.com', 'pinterest.com', 'www.pinterest.fr', 'pinterest.fr'],
};

/** The post's own URL, as the owner pastes it after posting by hand: https, the platform's host, at most 500 characters. Else null. */
export function postedUrl(platform: Platform, raw: string): string | null {
  const s = raw.trim();
  if (s.length === 0 || s.length > 500) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username !== '' || u.password !== '') return null;
    return POSTED_HOSTS[platform].includes(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The cache tag of everything read from social_posts outside the panel (the Pinterest feed of S1d). Every panel write expires it. */
export const SOCIAL_TAG = 'social';
