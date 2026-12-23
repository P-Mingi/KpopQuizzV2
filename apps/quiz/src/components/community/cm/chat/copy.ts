// COMMUNITY-1 lane B: the visible strings of the chat. The boards' exact texts are the copy; the plan's 17.13 keys for GIFs.
// Plain sentences, no em dash, no en dash, no ellipsis character, no emoji (a test scans this file). `copy/kpop`, `copy/anime`,
// `copy/hub` wrap the site vocabulary (Space, Lounge, the fandom name); the components take those words as props.

import { FILTER_MESSAGES } from '@/lib/community/filters/messages';
import { ruleText } from '@/lib/community/rules-text';

import type { ChatError } from '@/lib/community/chat-store';

export const CHAT = {
  sendAria: 'Send',
  sendWaitAria: 'Send, wait for slow mode',
  placeholder: (room: string): string => `Message #${room}`,
  enterHint: 'Enter to send · Shift and Enter for a new line ·',
  rules: 'Rules',
  emptyTitle: (space: string): string => `Quiet in here. Say hi to ${space}.`,
  startSomething: 'Start something.',
  prompts: ['Introduce yourself', 'Share your best quiz score', 'Ask a question'] as readonly string[],
  emptyHint: (space: string): string => `Say hi to ${space}. Your bias era, your best quiz score, anything.`,
  emptyShare: 'Share your best quiz score',
  historyError: 'We could not load messages. Try again.',
  tryAgain: 'Try again',
  loadOlder: 'Scroll up for older messages',
  newMessages: 'New messages',
  jump: 'Jump to latest',
  liveNow: 'Live now',
  lastMessage: (min: number): string => (min < 1 ? 'Last message just now' : min < 60 ? `Last message ${min} min ago` : min < 1440 ? `Last message ${Math.floor(min / 60)} h ago` : `Last message ${Math.floor(min / 1440)} d ago`),
  quiet: 'No messages yet',
  reconnecting: 'Reconnecting...',
  reconnectingNote: 'Messages stay readable. New ones load when the link is back.',
  polling: 'Updates every few seconds',
  pollingNote: 'Sending works as usual.',
  pinned: 'Pinned:',
  seeAll: (n: number): string => `See all ${n}`,
  pinnedHeading: 'Pinned',
  deleted: 'Message deleted',
  removed: 'Removed by a moderator',
  removedRule: (rule: string): string => `Removed by a moderator for ${rule}`,
  seeWhy: 'See why',
  edited: 'edited',
  replyingTo: (h: string): string => `Replying to @${h}`,
  replyFromOther: 'Replying to',
  cancelReply: 'Cancel reply',
  mutedFan: 'Message from a fan you muted.',
  show: 'Show',
  heldNote: FILTER_MESSAGES.heldMessage,
  careTitle: 'Only you can see this',
  careAction: 'Find a helpline',
  careNote: 'A moderator may check in.',
  joinLine: (handles: string[], more: number): string => `${handles.length + more} fans joined today: ${handles.map((h) => `@${h}`).join(', ')}${more > 0 ? ` and ${more} more` : ''}`,
  slowOn: (s: number): string => `Slow mode is on: one message every ${s} seconds.`,
  slowCountdown: (m: number, s: number): string => `You can send again in ${m}:${String(s).padStart(2, '0')}`,
  slowReady: 'You can send now.',
  newMember: 'You are new here: links unlock after your first days. One message every 15 seconds.',
  newMemberShort: 'New here: links unlock after your first days.',
  tooLong: (limit: number, now: number): string => `${limit.toLocaleString('en-US')} characters max. ${now.toLocaleString('en-US')} now.`,
  tooManyLines: '12 lines max.',
  counter: (n: number, limit: number): string => `${n} / ${limit}`,
  rateLimited: (s: number): string => `Slow down a little. Try again in ${s} seconds.`,
  offline: 'You are offline. Your message will wait here.',
  retry: 'Retry',
  waitingToSend: 'Waiting to send',
  sending: 'Sending',
  notSent: 'not sent',
  locked: 'This room is locked by a moderator.',
  lockedNote: 'Messages stay readable above.',
  archived: 'This room is closed. Read only.',
  eventEnded: (when: string): string => `This room closed on ${when}. Read only.`,
  eventNotOpen: (when: string): string => `This room opens on ${when}.`,
  mutedUntil: (when: string): string => `You are muted until ${when}. You can still read.`,
  banned: 'You cannot write in this space right now.',
  seeNotice: 'See why',
  resting: 'This space is resting. The chat is read only.',
  mentionHelp: 'Active members of this space. Fans who blocked you are skipped.',
  mentionKeys: 'Up and Down move, Enter or Tab picks, Esc closes.',
  mentionLimit: (n: number): string => `You can mention up to ${n} fans per message.`,
  editing: 'Editing',
  editingEsc: 'Editing · Esc to cancel',
  editTitle: 'Edit message',
  save: 'Save',
  cancel: 'Cancel',
  deleteTitle: 'Delete this message?',
  deleteBody: 'Everyone will see "Message deleted". The text is wiped at once.',
  deleteConfirm: 'Delete',
  react: 'React',
  reactNote: 'One of each per fan per message. Tap again to remove.',
  reactorsMore: 'Shows the first 20.',
  menuReply: 'Reply', menuReact: 'React', menuCopy: 'Copy', menuEdit: 'Edit', menuEditNote: 'within 15 min', menuDelete: 'Delete', menuReport: 'Report', menuMute: 'Mute this fan',
  menuStaff: 'Staff tools', menuHide: 'Hide', menuWarn: 'Warn', menuMuteStaff: 'Mute', menuBan: 'Ban', menuPin: 'Pin', menuUnpin: 'Unpin', menuBlockGif: 'Block this GIF everywhere',
  moreActions: 'More actions',
  yourMessage: (t: string): string => `Your message · ${t}`,
  copied: 'Copied',
  stickerLabel: 'Sticker',
  quizPlay: 'Play',
  quizQuestions: (n: number): string => `${n} questions`,
  verified: 'Verified score',
  beatIt: 'Beat it',
  scored: (h: string, s: number, t: number, title: string): string => `@${h} scored ${s}/${t} · ${title}`,
  aboutRoom: (room: string): string => `About #${room}`,
  moderators: 'Moderators',
  roomRules: 'Room rules',
  /** CM-3d: the rules strip at the top of the room (prototype .sysl). Dismissible: no, the prototype has no close button. */
  rulesLead: (space: string): string => `${space} rules:`,
  rulesLine: (): string => `${ruleText('R1')!.title} ${ruleText('R2')!.title} ${ruleText('R6')!.title} No contact details, no meetups.`,
  readRules: 'Read the rules',
  rulesAria: 'Room rules',
  notifications: 'Notifications',
  mentionsAndReplies: 'Mentions and replies',
  rooms: 'Chat rooms',
  roomsNote: 'Rooms show a dot for unread, never a count.',
  switchRoom: 'Switch room',
  guestTitle: (space: string): string => `Sign in and join ${space} to read and chat.`,
  guestSignIn: 'Sign in',
  notJoinedTitle: 'Join to read the chat',
  notJoinedBtn: (space: string): string => `Join ${space}`,
  postedToday: (n: number): string => `${n} fans posted today`,
  guestNote: 'Reading the chat needs an account in this space.',
  inviteWall: 'This space is in beta. Have an invite code?',
  shareTitle: 'Share my score',
  shareWhere: 'Where',
  shareLine: 'Add a line (optional)',
  sharePreview: 'Preview',
  shareSend: (target: string): string => `Send to ${target}`,
  shareNote: 'The score comes from your real play. It cannot be edited.',
  shared: (target: string): string => `Shared in ${target} #general`,
  openChat: 'Open chat',
  shareGuest: 'Sign in to share your score',
  shareGuestNote: (score: string): string => `Your ${score} is kept while you sign in.`,
  turnIntoPost: 'Turn this into a post',
  errors: {
    network: 'You are offline. Your message will wait here.',
    generic: 'Something went wrong. Try again.',
  },
} as const;

/** What the composer says for a refusal of the route. `null`: the code has no composer state (the caller shows the generic line). */
export function refusalText(e: ChatError, ctx: { limit?: number; length?: number } = {}): string {
  const b = e.body as Record<string, unknown>;
  const msg = typeof b.message === 'string' ? b.message : null;
  const ra = typeof b.retry_after === 'number' ? b.retry_after : 0;
  switch (e.code) {
    case 'blocked_term': return msg ?? FILTER_MESSAGES.blockedTerm;
    case 'contact_blocked': return msg ?? FILTER_MESSAGES.contact;
    case 'link_blocked': return msg ?? FILTER_MESSAGES.linkNotListed;
    case 'too_long': return CHAT.tooLong(typeof b.limit === 'number' ? b.limit : 1000, ctx.length ?? 0);
    case 'mention_limit': return CHAT.mentionLimit(typeof b.limit === 'number' ? b.limit : 3);
    case 'slow_mode': return CHAT.slowOn(ra || 30);
    case 'rate_limited': return CHAT.rateLimited(ra || 10);
    case 'duplicate': return FILTER_MESSAGES.duplicate;
    case 'account_too_new': return 'Your account is new. Chat opens in a few minutes.';
    case 'channel_closed': return CHAT.locked;
    case 'edit_window': return 'The 15 minutes to edit this message are over.';
    case 'gif_rate': return `One GIF every 30 seconds. Try again in ${Math.floor((ra || 30) / 60)}:${String((ra || 30) % 60).padStart(2, '0')}.`;
    case 'gif_locked': return 'You are new here: GIFs unlock after your first days.';
    case 'gif_blocked': case 'gif_invalid': return 'That GIF cannot be sent. Pick another one.';
    case 'reply_invalid': return 'The message you reply to is not available.';
    case 'blocked': return 'You cannot do this with this fan.';
    default: return CHAT.errors.generic;
  }
}
