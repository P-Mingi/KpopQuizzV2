// COMMUNITY-1, lane C (CMC). The entry points of the quiz loop (plan 3.3, board S35): what a quiz result, the comments block, a group hub and
// a series page say about the community. The group's own space when it is open, else the site's Lounge, plus the request card with the real
// votes when the group has none. Server only, fails closed (null = show nothing), never for a Team account (the page passes `team`),
// never with NET_COMMUNITY off: then the props of the page carry no key and the page is today's.

import { chatOn, communityOn } from '../flags';
import { memberLabel } from '../floors';

import { cmAnon } from './rpc';
import { fandomWord, spaceLabel } from '../space-label';

import type { SiteId } from '@/lib/site/types';

export interface CommunityEntry {
  /** The space a fan can go to: the group's own, else the Lounge. */
  space: { id: number; slug: string; /** The group (or Lounge) name: "Stray Kids". */ name: string; /** What fans call the space: "STAY space", "K-pop Lounge" (space-label.ts). */ label: string; /** The fandom word: "STAY" (null for a Lounge). */ word: string | null; lounge: boolean; members: string };
  /** The chat is open for this space (NET_COMMUNITY_CHAT on and the space has a chat channel). False: no chat button anywhere (CM-1b UX2). */
  chat: boolean;
  /** The group has no open space: its request, with the real votes (shown from 5, else the plan's sentence). */
  request: { target: string; name: string; votes: number; goal: number } | null;
}

/** An entry point shows only for a space fans can really walk into: status open AND access open. An invite-only beta space says "This space is in beta" (CM-1b UX1). */
export function entryOpen(s: { status: string; access: string }): boolean {
  return s.status === 'open' && s.access === 'open';
}

function hasChat(s: { chat_channel_id: number | null }): boolean {
  return chatOn() && s.chat_channel_id !== null;
}

export async function communityEntry(site: SiteId, groupSlug: string, groupName: string): Promise<CommunityEntry | null> {
  if (!communityOn()) return null;
  try {
    const rpc = cmAnon();
    const own = await rpc.call('cm_get_space', { p_site: site, p_slug: groupSlug });
    if (own && entryOpen(own.space)) {
      const s = own.space;
      return { space: { id: s.id, slug: s.slug, name: s.name, label: spaceLabel(s), word: fandomWord(s), lounge: false, members: memberLabel(s.member_count) }, chat: hasChat(s), request: null };
    }
    const lounge = await rpc.call('cm_get_space', { p_site: site, p_slug: 'lounge' });
    if (!lounge || !entryOpen(lounge.space)) return null;
    const board = await rpc.call('cm_request_board', { p_site: site });
    const row = board.rows.find((r) => r.target === groupSlug && r.status !== 'open');
    const { REQUEST_GOAL } = await import('../request-goals');
    return {
      space: { id: lounge.space.id, slug: 'lounge', name: lounge.space.name, label: spaceLabel(lounge.space), word: null, lounge: true, members: memberLabel(lounge.space.member_count) },
      chat: hasChat(lounge.space),
      request: row ? { target: row.target, name: groupName, votes: row.votes, goal: REQUEST_GOAL[site] } : null,
    };
  } catch {
    return null;
  }
}
