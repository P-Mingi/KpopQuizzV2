// COMMUNITY-1, lane C (CMC). The words of the community notifications (plan 8.9, CONTRACT.md section 8) and the excerpt builder of 17.7.
// A row is grouped while unread ("@sol_moa and 2 others replied to your message"); a GIF-only message is "@sol_moa sent a GIF", text and
// GIF is the text excerpt then " · GIF". Notifications and emails never embed media (an email says "GIF: {alt}"). Pure, client-safe.

import type { CmNotificationType } from './types';

export interface ExcerptInput { handle: string | null; body: string | null; gif: boolean; alt?: string | null; max?: number }

/** One line summarising a message or comment, for the bell, the digest ("replies you missed"), the queue list and "Turn this into a post". */
export function excerpt(i: ExcerptInput): string {
  const max = i.max ?? 80;
  const who = i.handle ? `@${i.handle}` : 'A fan';
  const text = (i.body ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return i.gif ? `${who} sent a GIF` : who;
  const cut = text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}...` : text;
  return i.gif ? `${cut} · GIF` : cut;
}

/** What an email says about a GIF (never the media itself). */
export const emailGifLine = (alt: string | null | undefined): string => `GIF: ${alt && alt.trim() ? alt.trim() : 'GIF'}`;

const names = (handles: readonly string[]): string => {
  const [a, b] = handles;
  if (!a) return 'A fan';
  if (handles.length === 1) return `@${a}`;
  if (handles.length === 2 && b) return `@${a} and @${b}`;
  return `@${a} and ${handles.length - 1} others`;
};

export interface NotificationFacts {
  /** Actor handles, oldest first (a grouped row has several). */
  actors: readonly string[];
  space?: string | undefined;
  channel?: string | undefined;
  /** A reply on a chat message ('message') or on a comment ('comment'). */
  on?: 'message' | 'comment' | undefined;
  /** The status a `cm_space` row announces. */
  spaceStatus?: 'open' | 'resting' | undefined;
  role?: string | undefined;
}

/** The title of a community notification (board S19). Plain sentences, no dash. */
export function notificationTitle(type: CmNotificationType, f: NotificationFacts): string {
  switch (type) {
    case 'cm_mention': return `${names(f.actors)} mentioned you${f.channel ? ` in #${f.channel}` : ''}`;
    case 'cm_reply': return `${names(f.actors)} ${f.actors.length > 1 ? 'replied' : 'replied'} to your ${f.on === 'comment' ? 'comment' : 'message'}`;
    case 'cm_comment': return `${names(f.actors)} commented on your post`;
    case 'cm_space': return f.spaceStatus === 'resting' ? `${f.space ?? 'Your space'} is resting. Everything stays readable.` : `${f.space ?? 'Your space'} is open. You asked for it.`;
    case 'cm_role': return f.role ? `You are now ${f.role} of ${f.space ?? 'a space'}.` : `Your role in ${f.space ?? 'a space'} changed.`;
    case 'cm_mod': return 'A moderator removed your message. See why.';
    case 'cm_appeal': return 'Your appeal was decided.';
  }
}

/** Service types always arrive: no setting turns them off, and their rows have no menu (board S19 crop 6). */
export const SERVICE_TYPES: readonly CmNotificationType[] = ['cm_role', 'cm_mod', 'cm_appeal'];
export const canTurnOff = (type: CmNotificationType): boolean => !SERVICE_TYPES.includes(type);
