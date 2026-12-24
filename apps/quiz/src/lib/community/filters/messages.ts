// What the author reads when the filter acts. The texts come from the boards (S08 composer
// states, S08 care card, S32 test results) and from plan 9.2, 7.4 and 17.13. Plain sentences,
// no dash, no emoji. Copy keys in `copy/*` may wrap these; the words stay.

export const FILTER_MESSAGES = {
  /** abuse and sexual_idol: the board masks the word, the fan keeps their text. */
  blockedTerm: 'This has words that are not allowed here. Edit it and try again. Nothing was sent.',
  contact: 'Sharing contact details is not allowed here. Keep the chat on Bunnyverse.',
  linkNotListed: 'This link is not on our list. Ask a moderator to add it.',
  linkNewMember: 'You are new here: links unlock after your first days.',
  /** a chat message or a GIF alt text held for staff */
  heldMessage: 'Waiting for a moderator. Only you can see this message.',
  /** a post or a comment held for staff (7.4) */
  heldPost: 'Waiting for a moderator. Only you can see it.',
  spam: 'This looks like spam. Edit it and try again. Nothing was sent.',
  duplicate: 'You already sent that a moment ago. Try something new.',
  mentions: (max: number): string => `You can mention up to ${max} ${max === 1 ? 'fan' : 'fans'} in one message.`,
  gifAltNoLinkOrMention: 'A GIF description cannot hold a link or a mention.',
  /** GIF search (17.13 gif.term_blocked) */
  gifTermBlocked: 'That search is not allowed here. Try another word.',
  /** LOT-F F3, a DM that is refused (DM.md 1): the same words whatever the age of either person, and never the word that tripped it. */
  dmRefused: 'This message can\'t be sent.',
  /** AGE-ORACLE: a meeting asked of a person (a reply or a mention) in public chat: the same sentence for every recipient. */
  noMeetups: 'No meetups here, online only.',
  /** A DM the engine ran out of time on: a DM is never held for a moderator. */
  dmTryAgain: 'Please try again.',
} as const;

/** The private card shown to the author when a self-harm term fired (S08 state 7, 17.13 gif.care). */
export const CARE_CARD = {
  text: 'You matter. If you are thinking about hurting yourself, talk to someone now. Find a helpline near you.',
  action: 'Find a helpline',
  note: 'A moderator may check in.',
  visibility: 'Only you can see this',
} as const;
