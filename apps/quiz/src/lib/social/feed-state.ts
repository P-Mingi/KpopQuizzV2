// SOCIAL-1 S1d: when a post is in its board's Pinterest feed. Pure, safe in a client component (lib/social/feed.ts is server only).
// Owner, 2026-12-22: nothing is written when the feed is read; a Pin is in the feed while it is approved and its time has passed.
export const inFeed = (p: { platform: string; status: string; scheduled_at: string | null }, now: Date): boolean =>
  p.platform === 'pinterest' && p.status === 'approved' && p.scheduled_at !== null && Date.parse(p.scheduled_at) <= now.getTime();
