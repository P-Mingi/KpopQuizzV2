// COMMUNITY-1 lane B: what a page (lane C) gives the chat island. Plain data, no component.

import type { CmAuthor } from '@/lib/community/contract.types';

export interface ChatRoomLink { id: number; slug: string; name: string; kind: 'chat' | 'event' | 'mod'; /** "Event room · until 7 Dec". */ sub?: string | null; /** Unread dot (never a count). */ dot?: boolean; href: string; topic?: string | null }

export interface ChatSpace {
  id: number;
  name: string;
  /** "STAY space", "K-pop Lounge": the words of the site (copy keys). */
  displayName: string;
  /** "STAY": the fandom word of the empty-room lines ("Say hi to STAY."). Falls back to `displayName`. */
  word?: string;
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
  /** Ignored. A function cannot cross the server to client boundary (a page that passes one gets a 500): the chat builds `/community/notices/{id}` itself. */
  noticeHref?: unknown;
  /** Approved space rules, S1 first (the action sheet and the GIF block sheet list them). */
  rules: readonly string[];
  /** `Opened Nov 2026`. */
  openedLabel: string | null;
}

export interface ChatViewer {
  id: string;
  handle: string;
  name: string;
  avatar: string | null;
  tier: 'new' | 'member' | 'trusted' | 'staff';
  /** The staff rank of the viewer in this space (probation included), or null for a fan: the staff menu follows `staffMenuItems(role, 'message', hasGif)`. */
  staffRole: 'owner' | 'global_admin' | 'space_admin' | 'moderator' | 'probation' | null;
  signedIn?: boolean;
  gifAutoplay: boolean;
  /** `me.gifs.on` AND the provider (null: GIFs off). */
  gifs: { provider: 'klipy' | 'fixture' } | null;
  muted: string[];
}

export interface ChatMod { handle: string; flair: 'Owner' | 'Admin' | 'Mod' }

/** Lane D's mod action sheet and report sheet are opened through these (the chat never builds them). */
export interface ChatHooks {
  onStaffAction?: (a: { action: 'hide' | 'warn' | 'mute' | 'ban' | 'spoiler'; /** The sheet picks of the menu item (`staffMenuItems`), e.g. ['mute_24h'] or ['mark_spoiler']. */ picks: string[]; messageId: number; channelId: number; authorId: string | null; authorHandle: string | null }) => void;
  onReport?: (a: { messageId: number; channelId: number; /** The reported message's author display name (R-D-30), null on a tombstone. */ authorName?: string | null }) => void;
  onBlockGif?: (a: { messageId: number; channelId: number; gif: { p: 'klipy' | 'fixture'; id: string; alt: string | null } }) => void;
  onAuthorClick?: (userId: string) => void;
  /** Wraps the name or the avatar of a row (lane C's ProfileCard opens from it). When absent the name is a plain button. */
  renderAuthor?: (author: CmAuthor, trigger: React.ReactNode) => React.ReactNode;
}
