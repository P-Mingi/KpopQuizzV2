// COMMUNITY-1 lane B: what a page (lane C) gives the chat island. Plain data, no component.

export interface ChatRoomLink { id: number; slug: string; name: string; kind: 'chat' | 'event' | 'mod'; /** "Event room · until 7 Dec". */ sub?: string | null; /** Unread dot (never a count). */ dot?: boolean; href: string; topic?: string | null }

export interface ChatSpace {
  id: number;
  name: string;
  /** "STAY space", "K-pop Lounge": the words of the site (copy keys). */
  displayName: string;
  fandomName: string | null;
  slug: string;
  kind: 'fandom' | 'lounge';
  siteId: 'kpop' | 'anime' | 'hub';
  initials: string;
  color: string | null;
  textColor: string | null;
  status: 'open' | 'resting';
  overviewHref: string;
  postsHref: string;
  rulesHref: string;
  noticeHref: (id: number) => string;
  /** `Opened Nov 2026`. */
  openedLabel: string | null;
}

export interface ChatViewer {
  id: string;
  handle: string;
  name: string;
  avatar: string | null;
  tier: 'new' | 'member' | 'trusted' | 'staff';
  /** Moderator or above (probation included): sees the staff menu. */
  isStaff: boolean;
  /** Moderator or above, not probation, at aal2: "Block this GIF everywhere". */
  canBlockGif: boolean;
  /** Staff of this space at aal2: Pin. */
  canPin: boolean;
  gifAutoplay: boolean;
  /** `me.gifs.on` AND the provider (null: GIFs off). */
  gifs: { provider: 'klipy' | 'fixture' } | null;
  muted: string[];
}

export interface ChatMod { handle: string; flair: 'Owner' | 'Admin' | 'Mod' }

/** Lane D's mod action sheet and report sheet are opened through these (the chat never builds them). */
export interface ChatHooks {
  onStaffAction?: (a: { action: 'hide' | 'warn' | 'mute' | 'ban'; messageId: number; channelId: number; authorId: string | null; authorHandle: string | null }) => void;
  onReport?: (a: { messageId: number; channelId: number }) => void;
  onBlockGif?: (a: { messageId: number; channelId: number; gif: { p: 'klipy' | 'fixture'; id: string; alt: string | null } }) => void;
  onAuthorClick?: (userId: string) => void;
}
