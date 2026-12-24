// CM-1b MOD4 and MOD5: the privacy text of the community, one module for the three sites (templates: names.ts). DRAFT for counsel: docs/community/LEGAL-DRAFTS.md holds every
// paragraph below word for word, and a test fails if one is missing there. The pages show it only when legalDraftsOn() is true (NET_COMMUNITY and NET_COMMUNITY_LEGAL); with the flag off the pages are today's.
// Every duration is read from the SQL of docs/pending-migrations/community (the source file and line of each one is in the report of lane CMC):
//   messages 365 days and edit histories 30 days: C05-growth.sql cm_daily; hidden text of messages, posts and comments 183 days (wipe_at): C04-safety.sql cm_mod_apply and C05-growth.sql cm_daily, with the open appeal and legal hold exceptions; notifier name, email and ip_hash 365 days after closing: C05-growth.sql cm_daily;
//   reports, sanctions, appeals, moderation log, filter records, counters, requests, applications: C05-growth.sql cm_daily; deletion: C07-deletion.sql and lib/passport/deletion/policy.ts.
// CM-8: direct messages 90 days, hidden text 183 days, unsent text 30 days, unanswered friend requests 30 days: cm_dm_purge (CM-DM01.sql, private); the report copy of a message and the 20 before it: cm_dm_report;
//   photos: AM05-covers.sql (72 hours, the hourly sweep of server/covers.ts runCoverSweep, no end date for the record rows); live signals: server/send.ts dmMessages (ids only).
// A duration the code does not hold is not written here (the report row itself: reason and details have no end date).

import type { LegalSection } from './names';

/** Replaces the whole "Children" paragraph of the kpopquiz.org and Bunnyverse network privacy pages ({site} is the three brands on the network page). */
export const PRIVACY_CHILDREN =
  'Children under 13 may not use {site}. People aged 13 or 14 need the agreement of a parent or legal guardian, and the community is locked for them. If you are under 13, please do not create an account. If we learn that we hold data from a child under 13, we delete it. A parent or legal guardian can write to {email} about the account of a child.';

/**
 * The promise of DSA article 28 (LOT-F F1): a player the community knows to be under 18 gets only ads that are not personalised. The code that keeps it:
 * lib/community/server/ads-minor.ts (the age band of the community profile, read when NET_COMMUNITY is on; a failed read counts as a minor).
 * Shown only with NET_COMMUNITY_LEGAL (legalDraftsOn): the privacy page, and the Minors section of the Bunnyverse terms.
 */
export const ADS_KNOWN_MINOR =
  'When we know you are under 18, from the age range you gave when you joined the community, we only show you ads that are not personalised.';

/** Replaces the last paragraph of the Advertising section ("We do not ask your age. We never ask for personalised ads for a player we know to be under 18."). */
export const PRIVACY_ADS_AGE =
  'We ask for your age only if you join the community, as the section on the community explains. When we know you are under 18, from the age range you gave when you joined the community, we only show you ads that are not personalised.';

/** Replaces the whole "Data retention" paragraph of the kpopquiz.org page (today: deleted by hand within 30 days). One delay, the one the code applies: lib/passport/deletion/policy.ts DELETION_GRACE_DAYS. Quizzes: KEEP_QUIZZES_DEFAULT. */
export const PRIVACY_KPOP_RETENTION =
  'Your data is retained as long as your account is active. We delete an account 7 days after you ask. Ask with Delete account in Settings where it is offered, from the contact page, or by email to {email}, and you can cancel during those 7 days. Your published quizzes are kept under the name "deleted user" unless you ask us to remove them too.';

/** The sections added before "Your rights". */
export const COMMUNITY_PRIVACY_SECTIONS: readonly LegalSection[] = [
  {
    heading: 'The community: what we keep',
    paragraphs: [
      'If you take part in the community of {site}, we keep what you write there: your posts, your comments and, where a space has chat, your chat messages, each with its date and its space.',
      'We also keep your hearts and reactions, the spaces you joined, the version of the rules you accepted and when, the people you blocked, your notification choices and the notifications the community sends you.',
      'Other people who can read a space see what you write there, with your username and your avatar. Your email address, your birth month and your age group are not shown to other people.',
      'A post can be shown by search engines only if a moderator features it, its author is 18 or older, and the author agreed to it for that post. No post by someone under 18 is shown there.',
      'If you report something while you are signed in, the report keeps a link to your account.',
      'If you send a notice with the public form, we keep what you wrote in it: your explanation, your name and your email address if you gave them, and a code made from your network address and the day, which we use to limit abuse. We do not keep the network address itself. We use your email address only to confirm that we got your notice and to tell you our decision. Your name, your email address and that code are erased 365 days after the notice is closed, unless a legal hold applies.',
    ],
  },
  {
    heading: 'The community: your age',
    paragraphs: [
      'When you first join the community we ask for your month and year of birth, not your day. You give it once, and it covers {sites}. We keep it in a private record, and from it we work out an age group: under 13, 13 or 14, 15 to 17, or 18 and over. The group changes by itself as you get older.',
      'We use the age group to decide who can take part in the community (15 and over), who can be a moderator (18 and over), and whether a post can be shown by search engines (the author must be 18 or over).',
      'We do not check the age you give. If your birth month puts you under 13, the community is closed to you and we start the deletion of your account. If you are 13 or 14, you may read the community only with the agreement of a parent or legal guardian, and it is locked for you: you cannot join a space, so you cannot post, comment or chat. You can still report content that breaks the rules. We keep your account and your birth month, so that the community can open when you turn 15.',
    ],
  },
  {
    heading: 'The community: moderation records',
    paragraphs: [
      'When a moderator acts on your content or your account, we record the action: who acted, on what, which rule, the reason we show you, and whether a filter or a person decided. Moderators can also write private notes about a member, which the member does not see.',
      'When our filter holds or refuses a message, we record your account, the category and the time. We do not record the words.',
      'Our filter also keeps a decision log. For each decision it records the rule, its category, whether the text was refused, held or flagged, where it happened, your account, the time and the place of the matched words in the text. It never records the text itself. An entry is deleted 730 days after the decision, unless a legal hold applies.',
      'When our filter refuses a text that may put a child at risk, a person must read it, so we keep a copy of that text and of your last messages in the same room, as evidence. This copy is kept under a legal hold, and we have not set an end date for it.',
      'Our filter decides by automated means. It compares what you write with lists of words and patterns of text. A person reads every appeal.',
      'If you appeal, we keep your appeal, who reviewed it and the answer.',
    ],
  },
  {
    heading: 'The community: how long we keep it',
    paragraphs: [
      'Chat messages are deleted 365 days after they were sent, unless a message is pinned or under a legal hold.',
      'When you delete a message, a post or a comment yourself, its text is erased at once, and an empty line stays so that the conversation keeps its order. Posts and comments stay until you delete them or your account is deleted.',
      'When a moderator hides a chat message, a post or a comment, its text is erased 183 days later, which is the time you have to appeal. If an appeal is still open then, the text stays until the appeal is decided and is then erased. Text under a legal hold is not erased.',
      'The history of the edits of a message or a post is deleted 30 days after each edit.',
      'A report keeps a copy of the content it is about. The copy is erased 365 days after the report is closed, unless a legal hold applies. Deleting an account does not remove it. A report you made, or that names you, loses its link to your account when your account is deleted. A notice sent with the public form also loses the name, the email address and the network code of the person who sent it 365 days after it is closed, unless a legal hold applies. The report itself, with its reason and its details, is kept, and we have not set an end date for it.',
      'A sanction (a mute or a ban) is deleted 730 days after it ends. A ban with no end date stays while it applies. An appeal is deleted 730 days after you sent it.',
      'The moderation log is deleted 730 days after each entry, unless a sanction, an appeal or a GIF block still refers to it. It is not erased when an account is deleted: the person it names then no longer has an account.',
      'The short filter records described above (account, category and time) are deleted after 30 days, and the decision log has its own period, given above. The counters that limit how often you can act are deleted after 1 day, and the counters of the public notice form after 2 days.',
      'A request to open a space is deleted 365 days after it was made. A declined application to become a moderator is deleted 183 days after the decision.',
      'Your month and year of birth, your age group and the rest of your community profile are kept while your account exists, and they are deleted with it.',
      'When you delete your account, you have 7 days to change your mind. After that, your memberships, reactions, hearts, blocks, notes about you, notifications, applications, birth month and community profile are deleted. Your messages and comments become empty lines that name no one, and your posts are emptied and marked deleted.',
    ],
  },
  {
    heading: 'The community: direct messages',
    paragraphs: [
      'Members of the community can send each other direct messages: private messages between two people. A message is a text, a sticker or a card (the result of a game, or a share of a quiz or a post). You cannot send a photo or a file in a direct message. Direct messages are open only to members who can take part in the community, so not to an account that is locked.',
      'A message to someone who is not your friend with their agreement is sent as a message request. You can send one text message until the other person accepts, with no sticker and no card. A request may never be seen by the other person, who can also turn message requests off, delete a request or block you. A request that is deleted looks like a waiting request to the person who sent it.',
      'For each direct message we keep its text, sticker or card, its date and its conversation. We also keep your reactions, your friend requests (they carry no text), your message settings (message requests, friend requests, and whether others see that you read a message), the people you blocked, and a mark of how far you have read each conversation, to show what is new. We do not keep the signal that shows that someone is typing.',
      'Only the two people in a conversation can read it. Our staff cannot browse conversations. A message reaches a moderator only if someone reports it, if our filter flags it, or if our filter refuses a text that may put a child at risk, as the section on moderation records says.',
      'Before a direct message is sent, our filter checks the text automatically, for example for contact details, threats and grooming. A refused message is not sent and is not saved, except a refused text that may put a child at risk, which is kept as evidence as the section on moderation records says. A message that the filter only flags is sent, and a copy can also be filed as a report for a moderator to read. The filter decides by automated means.',
      'You can report any message of the other person and block them from the conversation. A report sends that message and up to 20 messages before it in the conversation to our moderators, with the names of the people who wrote them. They cannot read anything else of the conversation. A report of a direct message hides nothing on its own: a moderator decides. For the most serious reports, the messages are kept under a legal hold, and we have not set an end date for it. The copy in a report is kept as the section on how long we keep it says.',
      'A direct message is deleted 90 days after it was sent, unless it is under a legal hold or a moderator hid it. When a moderator hides a direct message, its text is erased 183 days later, which is the time you have to appeal, and later if an appeal is still open then. When you unsend a message, it disappears for both people at once and its text is erased 30 days later, so that a report made just before it can still be checked. A friend request that was not accepted is deleted 30 days after it was answered, or after it was sent if nobody answered.',
      'When your account is deleted, after the 7 days you have to change your mind, the text, stickers and cards of your direct messages are erased and your reactions are deleted. The other person keeps an empty line that names no one. The copy inside a report stays, as for any other content.',
      'The export of your community data includes the direct messages you wrote, your friend requests and your message settings. It never includes the words of the other person.',
    ],
  },
  {
    heading: 'The community: photos on posts',
    paragraphs: [
      'When you write a post, its cover can be a picture we generate, a photo from our library or a photo that you upload.',
      'Your photo is shrunk and saved again as a JPEG on our own server, which removes the data hidden in a photo, such as where it was taken. An automated tool on the same server then checks it for nudity. The check does not send your photo to any other service. A photo that the tool refuses is not stored, and we tell you only that the photo cannot be used.',
      'Your post is published at once with a generated cover. If your photo passes the check, it can wait in a private store, which only our server and our moderators can reach, until a moderator looks at it. It is shown only after a moderator approves it, and until then you see "Your photo is being reviewed". If nobody answers within 72 hours, the photo is never shown. You can take your photo back while it waits.',
      'A moderator can refuse a photo, for example because it shows someone who did not agree to it, shows contact details, or is a photo you may not have the right to share. We do not tell you which reason was chosen.',
      'When a moderator approves a photo, it is copied to a public store, under a name made of random characters, and shown with your post. Anyone who can read the post can see it, and anyone who has the address of the file can open it.',
      'A photo that is refused, taken back, not reviewed in time or no longer used by a post is deleted from our storage by a sweep that runs every hour. The photo of a post that is deleted, or of an account that is deleted, is deleted in the same way.',
      'For each photo we keep a record: your account, the post, the time, the result of the automated check, who reviewed it and the reason of a refusal, and a code that identifies the file (a SHA-256 fingerprint). We keep the fingerprint of a refused photo so that the same photo is not accepted again. We have not set an end date for these records. When your account is deleted, the records lose their link to your account.',
    ],
  },
  {
    heading: 'The community: live updates',
    paragraphs: [
      'The community updates your screen as things happen, through Supabase, which hosts our database. Chat messages are delivered live to the people in the room.',
      'For a direct message, our server sends only a signal made of numbers, the conversation and the message, never the text, on a channel that only the person it is for can listen to. Their screen then asks our server for the text.',
    ],
  },
];

/** Every template of this module, for the test that checks docs/community/LEGAL-DRAFTS.md. */
export const PRIVACY_TEMPLATES: readonly string[] = [
  PRIVACY_CHILDREN,
  PRIVACY_ADS_AGE,
  ADS_KNOWN_MINOR,
  PRIVACY_KPOP_RETENTION,
  ...COMMUNITY_PRIVACY_SECTIONS.flatMap((s) => [s.heading, ...s.paragraphs]),
];
