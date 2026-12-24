# Risk assessment: the Bunnyverse community (UK Online Safety Act)

**Status: DRAFT for the owner to read, correct and sign (owner click K-06).**
Not legal advice. Written 2026-11-24 for rules version 1 of the community, before launch.
Every claim that depends on a decision taken at launch is marked "to confirm". Nothing here is signed until the owner signs
section 14.

What this is: a short written assessment of illegal-content risk and of risk to children, for a 15+ text community that has
minors in it. Plan 2.2 asks for it before launch: user-to-user services with UK users must assess illegal-content risk and,
where children are likely to access, risk to children. The design (text, a few closed card shapes, one photo type that a person
approves before it shows, members-only chat) keeps the risk low.
This document shows where the risk is, which control answers it, and what is left.

CM-8 (2026-12-24): the first draft was written when the service had no direct messages and no uploads. The code now has
direct messages (CM-6, behind the chat flag) and a cover photo on posts (CM-5). Sections 2, 5, 6, 7, 8, 9, 10, 12 and 13 are
updated for both, and every fact in them was read from the code of the branch o1/cm-8. Where the code and an earlier note
disagree, the code is used and the point is listed in section 12.

## 1. Scope

| Item | Value |
|---|---|
| Operator | an individual entrepreneur (a micro enterprise), France; contact on the legal notice and `hello@kpopquiz.org` |
| Service | the community of kpopquiz.org, OtakuQuiz (anime) and bunnyverse.org (hub): spaces with a Posts board and a chat |
| Regimes covered | UK Online Safety Act: illegal content risk assessment, children's access and children's risk assessment; EU DSA mapping in section 9 |
| UK users | to confirm: the quiz sites are in English and not blocked for the UK, so UK users are expected. The owner confirms whether the service has "links with the UK" and how many UK users it has (no country statistic is in the plan) |
| Regulator | Ofcom (UK). Source: plan 16, "Ofcom, statement on protecting children from harms online" and "Protection of Children Codes in force since 25 July 2025" |
| Date of assessment | 2026-11-24, before launch |

## 2. Service description

### 2.1 What the service lets a fan do

From plan sections 4, 8 and 11:

- Join a space (a fandom space such as STAY or BTS, or a Lounge) after onboarding: rules, month and year of birth, passport card,
  spaces and alerts.
- Chat in a room (`#general`, event rooms): text up to 1,000 characters, replies, mentions, 6 drawn reactions, quiz and result
  cards, one GIF per message from the GIF button.
- Write a board post (title and body, up to 3 GIF blocks), comment on a post (up to 3 visible levels), vote in a poll, heart a post.
- Report any message, post, comment or profile card, block or mute another fan.
- Send direct messages (CM-6): text up to 1,000 characters, stickers, and cards of a game result or a share of a quiz or a post.
  Friend requests carry no text. A message to a person who is not a friend with their agreement is a message request: one text
  message until it is accepted. Members find each other by a name search (8 names, 30 searches a minute).
- Give a post a cover photo of their own (CM-5): the photo is re-encoded and checked on our server, then a moderator approves it
  before it shows.
- Apply to moderate (18+).

### 2.2 What the service does not do (design choices that cut risk)

- No private groups: a direct message has exactly two people. No photo, video or file can be sent in a direct message.
- No uploads of video or files. The only image a member can upload is a post cover photo, which no one sees until a moderator
  approves it. No link previews.
- No livestream, no voice, no video calls, no location sharing.
- No people-recommendation feed, no algorithmic feed. Friends exist (the friend list of the passport, plus friend requests), but
  the service never suggests people. Posts are ordered by a hot score and by time. To confirm: the
  owner agrees that the hot score is not a recommender in the sense of the Act.
- No push notifications at launch. No streaks, no XP, no leaderboard for community activity. (D-20, D-21.)
- Chat is for members only. Guests and signed-in fans who have not joined see a wall. Boards are readable by anyone.
- Nothing is indexable by search engines except a featured post by an adult author who opted in. (Plan 10.)
- No ads in the community. GIF provider ads are off.

### 2.3 Who runs it

The owner (handle `mingi`) and volunteer staff: moderators (2 to 6 per space), space admins, global admins (0 at launch). Staff are
18 or older, with an account of 30 or more days, interviewed, trained with the Moderator Handbook (`docs/community/MOD-HANDBOOK.md`),
on probation for the first 30 days, and they use two-step sign-in. A space never opens without 2 trained volunteers.

### 2.4 Size and launch set

Production on 2026-11-23 (plan 2.1): 560 profiles, 209 created in the last 30 days, 31 quiz comments ever, 84 follows, 294 quiz
reports. Launch set (O-3): K-pop Lounge, BTS and Stray Kids on kpopquiz.org, Anime Lounge on OtakuQuiz; the Bunnyverse Lounge is
built but closed. The plan models the first month at about 4 new posters from sign-ups alone. All flags are off until the owner turns
them on (`NET_COMMUNITY`, `NEXT_PUBLIC_NET_COMMUNITY`, `NET_COMMUNITY_CHAT`, then email, indexing and GIFs later).

## 3. Who uses it: age bands

Source: plan 7.3, `cm_age`, CONTRACT section 1.

| Band | Community | What happens |
|---|---|---|
| Under 13 | locked | locked screen; the passport deletion starts (7-day cancel window and a clear notice) |
| 13 to 14 | locked | locked screen "The community is for fans 15 and over"; reopens on their 15th birthday month |
| 15 to 17 | open | can do what a member does; cannot be staff; posts never indexable; profile card shows no bio and no links (the same card for every member); digest opt-in |
| 18 and over | open | eligible for staff; eligible for featured indexing (opt-in) |

How age is known: a neutral question once, at the first join (two selects, month and year, empty by default, every year from 1900,
no hint of a minimum, no "I am over 15" box), followed by a confirmation line. It is stored privately (`cm_age.birth_ym`, no
policy, readable by no client) and locked server-side: a second try is refused (`age_locked`), whatever the cookies. A mistake is
fixed only through support, and logged. The band is recomputed daily and shown to nobody, staff included.

Limits (honest): the age is self-declared, not verified. A child can lie. To confirm: whether the owner accepts self-declaration
as proportionate for a moderated service with small, filtered private messages (plan 2.2 said it was for a text-only service without them) and whether Ofcom's expectations for the
children's access assessment change that after launch.

Children under the Act are under 18, so the 15 to 17 band counts as children. The children's risk assessment applies. The
number of 15 to 17 users is unknown before launch: to confirm after launch from the aggregate band counts. No such count is
defined in the plan or the stats table (`cm_stats_daily`). The owner decides whether to add one.

## 4. Method

- Each risk: what could happen on this service, who is exposed, controls that exist, what is left (residual).
- Likelihood and severity use three levels: Low, Medium, High. They are a judgement from the plan's data and the controls
  below, not a measurement. The owner confirms or changes each one when signing.
- Controls are tied to a real mechanism. Status column: **Code** (written and tested in the repository, lane D files), **Contract**
  (specified in `docs/community/CONTRACT.md`, applied as SQL by the owner at K-03), **Process** (people and routines), **To confirm**
  (depends on a decision at launch).
- No figure below is invented: numbers come from the plan or the code.

## 5. The controls that exist

| # | Control | What it does | Where | Status |
|---|---|---|---|---|
| C1 | Age question at onboarding | month and year, neutral, once, locked; band stored privately | `cm_onboard`, `cm_age` | Contract |
| C2 | 15 plus rule | under 15 cannot join; the join checks the band | plan 7.3, 7.1, `permissions.ts` (role `under15`) | Code and Contract |
| C3 | Under-13 deletion | the passport deletion starts, 7-day cancel window | onboard route, C07 | Contract |
| C4 | Direct messages kept small | two people only, no group; kinds text, sticker and closed cards, never a photo or a file; one text message to a non-friend until accepted; 100 friends, 20 friend requests a day; the new-account wait of chat applies | `dm-handlers.ts`, `dm-card.ts`, `CM-DM01.sql` | Code and SQL (not applied) |
| C5 | Uploads limited to a cover photo | one image type: a post cover; re-encoded to a JPEG of at most 1,600 px (the hidden data of the photo, such as its location, is dropped), checked by an automated nudity tool on our server (no third party), stored in a private bucket, shown only after a moderator approves it; 72 hours without an answer means never shown; account of 7 days and 3 photos in 24 hours | `server/covers.ts`, `AM05-covers.sql` | Code and SQL (not applied) |
| C6 | GIFs only through our proxy | the browser never loads provider media; viewer IP never reaches the provider; strictest rating `g`; filter on query and result; blocklist | `/api/community/gifs/m/`, plan 17 | Contract; provider answer to confirm (K-G2) |
| C7 | Link allowlist | base list: kpopquiz.org, bunnyverse.org, youtube.com, youtu.be, open.spotify.com, music.apple.com, weverse.io, wikipedia.org, plus owner additions; new members cannot post links | `filters/links.ts`, `limits.ts` | Code |
| C8 | Contact filter | email and phone patterns, discord.gg, t.me, wa.me, handles after insta, snap, tiktok, telegram, kakao; "dm me", "add me" in EN, FR, ES, ID, PT, KO; blocked for everyone; 3 hits in 24 hours raise a P1 flag | `filters/contact.ts`, `defaults.ts` | Code |
| C9 | Filter engine | normalises disguises; categories abuse, sexual_idol, private_life, sasaeng, contact, self_harm, lyrics, link, spam, gif_term; verdicts block, hold, flag, care; every block writes a hit row with no text (30 days) | `filters/engine.ts` | Code |
| C10 | Held items | private-life and sasaeng texts are saved but visible only to the author until a moderator decides; a board post by an account under 24 hours old or with no quiz play is held | `engine.ts`, `tiers.ts` (`postNeedsHold`) | Code and Contract |
| C11 | Self-harm care | text is published; the author sees a private card with a link to help resources; P0 flag to staff | `filters/messages.ts` (`CARE_CARD`), engine | Code; helplines page content to confirm |
| C12 | New-member limits | first 72 hours and until 5 visible messages or comments: 1 chat message per 15 s and 20 per hour, 1 mention, no links, no GIFs; account 10 minutes old before the first chat message | `limits.ts`, `tiers.ts` | Code |
| C13 | Reports | 13 plain reasons, one per fan per item, public notice form for signed-out visitors (honeypot, rate limit per hashed IP, 5 an hour); reporter reliability pause (10 dismissed, 7 days) | `cm_report`, `/community/report` | Contract; routes in lane D |
| C14 | Auto-hide | 3 distinct reporters (accounts 7 or more days old, 24 hours, trusted weighs 2) hide the item pending review; "A minor may be at risk" and sasaeng: 1 trusted reporter or 2 members | `cm_report`, `limits.ts` (`MODERATION`) | Contract |
| C15 | Queue and SLA | P0 1 hour, P1 12 hours, P2 24 hours, P3 72 hours (08:00 to 24:00 CET); P0 emails the owner | plan 9.4 | Contract; Process |
| C16 | Staff powers by role | one matrix, 14 columns, tested cell by cell; probation cannot ban | `permissions.ts` | Code |
| C17 | Two-step sign-in for staff | every staff action needs aal2; without it the tools are read-only | `server/session.ts` (`staffGate`), plan 6.2 | Code |
| C18 | Audit log | `cm_mod_actions` is append-only (a trigger refuses update and delete outside the retention purge); who, role, what, target, rule, reason, automated or not, duration; kept 24 months | CONTRACT table `cm_mod_actions` | Contract |
| C19 | Statement of reasons | every restriction creates a notice with six parts (what we did, why, the facts, how we decided, your message, your options); email for heavy cases | `server/notices.ts` (`buildStatement`) | Code |
| C20 | Appeals | 6 months, 1,000 characters, decided in 7 days by someone who did not take the action and has at least the same power; reversal restores content and lifts sanctions | `cm_appeal`, `cm_appeal_decide`, `permissions.ts` (`canDecideAppeal`) | Code and Contract |
| C21 | Retention | chat 12 months; hidden text 6 months then wiped; edit history 30 days; reports 12 months after closing, P0 with legal hold until released; filter hits 30 days; audit 24 months | `cm_daily`, plan 9.9 and 17.12 | Contract |
| C22 | P0 protocol | minor at risk, sasaeng information, threats, self-harm: hide, stop contact, escalate, owner reports to authorities (PHAROS in France), legal hold, never contact the person outside the platform | `MOD-HANDBOOK.md` section 6, plan 9.7 | Process |
| C23 | Emergency lockdown | a moderator locks a room for 15 minutes, a space admin for 24 hours; always notifies the owner; raid guard turns on slow mode automatically | `limits.ts` (`AUTO_SLOW_MODE`, `LOCKDOWN_MINUTES`) | Code and Contract |
| C24 | Staff vetting and training | 18 plus, account 30 plus days, 20 plus quiz plays or one published quiz, no sanction in 90 days, interview, handbook, 30-day probation, role decay | plan 6.4 | Process |
| C25 | Team accounts never take part | no join, post, react or vote | plan D-10, `isEditorialUser()` | Code and Contract |
| C26 | Rules in plain English | ten rules and "How we enforce" shown at onboarding and on `/community/rules` | `rules-text.ts` | Code |
| C27 | Transparency | a monthly block of real numbers per site, for complete months | plan 9.8 | Contract |
| C28 | Teen-safe profile card | no bio and no links for 15 to 17; the band is never shown; Block and mute for everyone | plan 7.3, 8.8 | Contract |
| C29 | Indexing limited | posts of 15 to 17 are never indexable; chat never in the HTML for guests | plan 10 | Contract |
| C30 | Filter before every direct message | the text is checked before it is sent; a refused text is not sent and not saved, except the evidence copy of a text that may put a child at risk (legal hold, no end date set); a flagged text is sent and filed as a report; a time budget overrun asks to try again | `filters/engine.ts` (channel dm), `dm-handlers.ts`, `automod.ts` | Code |
| C31 | Block, report and settings in Messages | block from any conversation (closes it for both, without notice); report any message with a reason; a report sends the message and up to 20 before it, and nothing else of the conversation; a setting turns message requests off; one report of a direct message opens the file, three distinct reporters against one author in 7 days raise an alert; nothing is hidden by weight | `dm-handlers.ts`, `cm_dm_report` | Code and SQL (not applied) |
| C32 | Staff cannot browse conversations | only a message that was reported or filed by the filter reaches the queue; only the owner and global admins can hide, restore or delete one reported message, with a rule, a reason, an audit row and a notice that can be appealed | `cm_dm_mod_act` | SQL (not applied) |
| C33 | Direct message retention | messages 90 days; hidden text 183 days, longer with an open appeal; unsent text 30 days; unanswered friend requests 30 days; legal hold kept; account deletion erases the texts at once; the export holds the person's own messages only | `cm_dm_purge`, `cm_dm_export`, `cm_dm_profiles_before_delete` | SQL (not applied); the daily cron calls it (`crons.ts`) |
| C34 | Cover photo queue and sweep | staff of the space or global staff see the photo with a 5 minute link, approve or refuse with a reason the author is never shown; refused, withdrawn, expired and orphan files are deleted every hour; the fingerprint of a refused photo is kept so it is not accepted again | `mod/covers` routes, `runCoverSweep`, `AM05-covers.sql` | Code and SQL (not applied) |
| C35 | Live signals carry no text for direct messages | the Realtime signal of a direct message holds numbers only, on a channel only its owner can listen to | `send.ts` (`dmMessages`) | Code |

## 6. The risk register

Each risk follows the same layout. "Exposed" says who. "Residual" is what stays after the controls.

### Risk 1: Child sexual exploitation and abuse (CSEA) content

- What: sexual text involving a minor, or material that sexualises a child; links to such material.
- Exposed: all users, 15 to 17 most.
- Controls: no video or file upload, and the only image, a post cover photo, is checked by an automated tool and then approved by
  a person before anyone can see it (C5, C34); no photo can be sent in a direct message (C4). Links only to the allowlist (C7). Sexual filter near
  idol and character names, and the abuse list (C9). GIFs: rating `g`, query filter, result filter, blocklist (C6). Reports
  "A minor may be at risk" and "Sexual content", P0 or P1, with a fast auto-hide (C13, C14). Hide, ban at once, owner escalation,
  legal hold, report to the authorities (C22). Audit (C18).
- Residual: text-only explicit content that does not sit near a name and is not in the abuse list can pass until reported. A GIF
  from the provider could be unsuitable despite the rating. The nudity tool does not recognise a minor, a stolen photo or an
  agency photo: only the human approval does, and a person sees every photo before it shows. Matching against known illegal
  images is not done; to confirm: whether to ask for a free matching service for cover photos, and whether Ofcom expects it for
  provider GIFs.
- Reporting route: France, PHAROS. To confirm: the route for UK-linked CSEA content (the Act sends such reports to the UK
  authority, not named in the plan).

### Risk 2: Grooming and unwanted contact with children

- What: an adult builds a relationship with a young fan, or moves them off the platform.
- Exposed: 15 to 17.
- Controls: direct messages exist, with no group and no photo (C4). A person who is not a friend with agreement can only send a
  request of one text message, which the other person may never see, and anyone can turn requests off (C4, C31). Every direct
  message is filtered before it is sent, with extra attention to grooming, and a refused grooming text with contact details is
  kept as evidence for a person (C30). Contact filter for everyone (C8) and the P1 flag on repeat tries. New members have
  no links and one mention (C12). Account 10 minutes old before chatting (C12). Teen-safe profile (C28). Staff are 18 or older,
  vetted and use two-step sign-in (C17, C24). Block and mute for all (C28, C31). Report reason "A minor may be at risk" with a
  fast file and legal hold (C31). Age concern action: a moderator can suspend access pending review (plan 7.3). Rule R6 "Keep it
  here" and the ban-at-once rule for targeting a minor (C26, C22). The server also applies protections that depend on age bands.
  They are not described in this public file; the owner holds the detail. What a member sees never depends on an age.
- Residual: contact can still happen in public rooms and in private messages in words the filter does not know (spelled out
  handles, new apps); the filter is a list of words and patterns and does not catch everything. A private message is not read
  unless it is reported or flagged, so the first sign is a report. Staff never see ages, so they judge by what they read.
  Self-declared ages can be false. The likelihood of risk 2 goes from Low to Medium with direct messages: see section 7.

### Risk 3: Suicide, self-harm and eating-disorder content

- What: a fan writes about hurting themselves; others encourage or mock; methods shared. This is priority content harmful to children.
- Exposed: all users, children most.
- Controls: self-harm terms in EN, FR, ES, ID, PT and KO fire the care path: the text is published, the author sees a private help
  card, staff get a P0 flag (C11). Report reason "Someone may hurt themselves" (P0, no auto-hide, on purpose). Staff are trained to
  give no sanction, to hide only replies that mock or messages that give methods, and to escalate (handbook scenario 5).
- Residual: the filter is a term list. A message in a different phrasing is not caught until read. No list exists for
  eating-disorder language (only reports reach staff); to confirm whether the owner wants one. P0 cover is 08:00 to 24:00 CET: the
  plan sets no overnight cover (to confirm). The helplines page the card links to is chosen by the owner (to confirm).

### Risk 4: Hate, abuse and bullying

- What: slurs, harassment, pile-ons, fan wars, hate toward a group.
- Exposed: all users; children are more affected.
- Controls: abuse list (175 curated terms) blocks (C9). Rules R1 and R5 (C26). Reports "Insult or harassment" and "Hate" are P1
  (C13). Slow mode, raid guard, lockdown (C23). Block and mute (C28). Ladder of sanctions and bans (C16, C19). Reporter
  reliability protects against false reports (C13).
- Residual: hate without a listed word, coded language or insults in the many languages of K-pop fandoms (the lists cover six
  languages, not all). Quick escalation of fan wars needs active volunteers.

### Risk 5: Doxxing, stalking and sasaeng

- What: the location, flight, hotel or address of an idol or of a fan; private photos; "where is X now".
- Exposed: idols (some of them minors), fans.
- Controls: sasaeng filter holds the text (visible to the author only) with a P0 flag, near a name; flight-number and plate patterns
  near a name (C9, C10). A cover photo is seen by a person before it shows, and a refused reason covers contact details (C34); no photo
  in direct messages. Contact filter covers fans' own details (C8, C30). Rule R3.
  Reports "Location, schedule or private info (sasaeng)" are P0 with a fast hide (C14). Ban at once for R3 information (C22).
- Residual: addresses of private fans or addresses with no listed word are not caught until reported. An idol's age is not in the
  data: the plan stores no idol birth date.

### Risk 6: Sexual content

- What: sexual text about real people, sexual content involving fictional minors, explicit fan fiction, pornographic links.
- Exposed: all users, children most (pornography is primary priority content for children).
- Controls: cover photos are checked for nudity and approved by a person before they show (C5, C34); no photo in direct messages
  (C4). R4. Filter `sexual_idol` blocks sexual terms near idol and character names in EN, FR, ES, ID, PT, KO
  (C9). Abuse list. Link allowlist stops porn sites (C7). GIF layers: query filter treats sexual words without a name as blocked
  except 3 ambiguous words (lemon, thirst, thirsty), result filter, strictest rating (C6). Reports P1.
- Residual: explicit text that does not name an idol and is not in the abuse list. The seed lists are the owner's to review in the
  console test box before launch (to confirm). Fiction about fictional characters who are minors: caught only near a character
  name; the rule bans it, the filter helps, reports finish the job.

### Risk 7: Other priority illegal content (terrorism, fraud, threats, extreme content)

- What: threats of violence, scams, malware links, terrorism content.
- Exposed: all users.
- Controls: text-only service with no payments and no ads (design). Link allowlist stops malware and scam links (C7). Spam filter
  (R9). Report reason "Illegal content" (P1, code LAW) and the public notice form for anyone (C13). Threat is P0 (C22). Owner decides
  with authorities; legal hold on evidence (C21).
- Residual: low. Threats are a judgement call. The owner is the only person who reports.

### Risk 8: Copyright and leaks

- What: pasted lyrics, leaked tracks, pirated links, fan art that infringes.
- Exposed: rights holders; the operator.
- Controls: the only upload is a cover photo that a person approves before it shows, and a moderator can refuse a photo for
  rights, agency or music video capture (C34). Link allowlist (C7). Lyrics heuristic flags P3 (C9). Rule R7. Copyright notice through
  `/community/report` or `/dmca`; staff hide, the owner decides. GIFs are the provider's licensed content; to confirm in K-G2.
- Residual: low to medium for text lyrics below the heuristic's threshold (4 or more short lines near a known song title). Fans
  will send photos of idols taken from elsewhere; a person who approves one has seen it, which weakens the operator's position.
  The terms ask members to send only photos they may share; no licence is described (section 12).

### Risk 9: Impersonation and false information

- What: a fan pretends to be an idol, a moderator or the owner.
- Exposed: all users.
- Controls: report reason "Pretending to be someone" (P2, R1). Team accounts are labelled and never take part (C25). Staff roles
  show only active staff.
- Residual: low. A fake "moderator" asking for contact details is caught by the contact filter.

### Risk 10: Harmful provider GIFs

- What: a GIF that is sexual, violent or contains private information.
- Exposed: all users.
- Controls: four layers (C6). "Block this GIF everywhere" removes it on three sites at once and notifies each author. New members
  cannot send GIFs. A GIF has alt text that the filter checks, and no autoplay in the queue.
- Residual: provider moderation is outside our control. The K-G2 answer from the provider (contract, rating, data terms) is a
  launch gate for GIFs.

### Risk 11: Staff abuse and takeover

- What: a volunteer abuses powers, or a staff account is taken over.
- Exposed: all users, children most.
- Controls: 18 or older, 30-day-old account, interview, training, probation (C24). Two-step sign-in (C17). Audit log append-only
  (C18) read by the owner weekly in probation. Recusal and appeal by someone else (C20). Probation cannot ban. A staff action on
  another staff member needs a higher rank (C16). Staff cannot browse private messages and can act only on a reported or filed one
  (C32).
- Residual: vetting is an interview and not an ID or background check. To confirm: the owner accepts that for volunteer
  moderators of a 15 plus community.

### Risk 12: Age misdeclaration and children under 15

- What: a child under 15 lies about age and joins.
- Exposed: that child.
- Controls: neutral age question, locked after the answer (C1). Under-13 deletion (C3). Age concern action on a fan who says
  they are 12 (a moderator suspends access pending review, owner reviews). Reports. Staff never see age.
- Residual: Medium. Self-declaration can be false. It is the plan's choice for a moderated service whose private messages are small, filtered and reportable. To confirm.

### Risk 13: Features that raise risk on any service

| Feature | Present | Note |
|---|---|---|
| Direct messages | yes (CM-6), behind the chat flag, not live | plan 8.12 said to wait for 6 months of public community, 8 or more active moderators and under 5 reports per 1,000 messages for 3 months. The owner opened them earlier: the owner confirms and signs section 14 for this (section 12) |
| Image upload | yes, one kind: a post cover photo (CM-5) | seen and approved by a person before it shows (C5, C34). No video, no file, no photo in direct messages |
| Video or file upload | no | |
| Livestream, voice | no | |
| Location sharing | no | |
| Group size cap | not needed | rooms are per space; no limit stated in the plan |
| Search of people | yes, a name search for direct messages | 8 names at most, 30 searches a minute, names only (no age, no detail); to confirm |
| Reactions, mentions | yes | capped by tier (C12) |
| Post ranking | yes | hot score; not personalised |
| Anonymous posting | no | handle is shown; accounts need confirmed email |
| Algorithmic recommendations to a child | no | |

If any "no" becomes "yes", this assessment must be redone before launch of that feature (section 11).

### Risk 14: Private messages (unwanted contact, harassment, scams, sexual content)

- What: a member receives threats, insults, pressure, a scam, a sexual text or a request to move to another app in a private message,
  with no one else able to see it.
- Exposed: all users who use Messages; children most.
- Controls: C4 (two people, no photo or file, one text message to a non-friend, no link card), C30 (filter before the send), C31
  (block, report, settings, a report keeps the message and up to 20 before it), C32 (staff act only on a reported or filed
  message), C33 (90 days of retention, erased at account deletion). A sticker or a card is never free text.
- Residual: Medium. A private message is seen by no one but the two people until it is reported, so the first signal is a report.
  The filter does not catch every word. The limit of one message to a non-friend reduces the first contact, not the second after
  an accept. Legal basis of the automatic filter in a private channel: to confirm with counsel (section 12).

### Risk 15: Cover photos

- What: an explicit photo, a photo of a child or of someone who did not agree, a photo with contact details, a stolen or press photo.
- Exposed: all users who see a post; the person in the photo; the operator.
- Controls: C5 and C34 (re-encode, automated nudity check on our server, private store, human approval before any display, refusal
  reasons, hourly deletion, a refused photo is not accepted again), a report on the post (C13, C14), the account must be 7 days
  old and 3 photos in 24 hours at most.
- Residual: Low to Medium. The automated tool does not see age, rights or contact details; the person who approves does.
  Records of photos (fingerprint, result, reviewer) have no end date set in the code (section 12).

## 7. Likelihood and severity

Scale. Likelihood: Low (could happen, rare for this size), Medium (will probably happen at least once in the first months),
High (expected often). Severity: Low (small harm, easy to undo), Medium (real harm to a person, recoverable), High (serious or
lasting harm, or a crime). Residual rating is the result after the controls of section 5.

These are drafts for the owner to confirm. Nothing is measured: the plan models a few posters in the first month (plan 2.1).

| # | Risk | Likelihood | Severity | Residual | Main residual driver |
|---|---|---|---|---|---|
| 1 | CSEA content | Low | High | Medium | text that evades the lists; provider GIF; no overnight cover |
| 2 | Grooming and contact | Medium | High | Medium | contact in new wording in public rooms and private messages; false ages (Low before direct messages) |
| 3 | Suicide and self-harm | Medium | High | Medium | term list only; no eating-disorder list; hours of cover |
| 4 | Hate, abuse, bullying | Medium | Medium | Low to Medium | volunteers' time; languages beyond the six |
| 5 | Doxxing, sasaeng | Medium | High | Medium | words not in lists; private fans |
| 6 | Sexual content | Low | Medium | Low | explicit text away from names |
| 7 | Other priority illegal | Low | Medium | Low | judgement calls |
| 8 | Copyright | Medium | Low | Low | short lyric lines |
| 9 | Impersonation | Low | Low | Low | |
| 10 | Provider GIFs | Low | Medium | Low | provider moderation |
| 11 | Staff abuse | Low | High | Medium | vetting by interview |
| 12 | Age misdeclaration | Medium | Medium | Medium | self-declared age |
| 14 | Private messages (proposed, to confirm) | Medium | High | Medium | no one reads a private message until it is reported or filed; word-list filter |
| 15 | Cover photos (proposed, to confirm) | Low | High | Low to Medium | the approving person is the control; rights and age cannot be seen by a tool |

No residual is High. The overall rating proposed to the owner, with direct messages and cover photos in the launch set: Low to Medium at launch, with launch limited to 4 spaces, invitation
access first (`access = invite`), and flags off until the owner clicks.

## 8. Illegal content duties: how the service answers them

Plain summary of what the Act asks and where the answer is. Section numbers of the Act are not cited here because they have not
been checked against the text (to confirm with counsel).

| Duty | Answer |
|---|---|
| Assess the risk of illegal content | this document |
| Measures to reduce the risk | section 5 |
| Easy way to report illegal content | report on every item, public notice form `/community/report` (C13) |
| Complaints procedure | appeals, 6 months (C20); contact `hello@kpopquiz.org` |
| Clear terms of service | terms paragraph and the rules page (PR-TEXT blocks a and c) |
| Record keeping and review | audit log (C18), this document, review plan (section 12) |
| Protect freedom of expression and privacy | rules are short and public; every restriction has a reason and an appeal; no ads and no tracking; the age is private (C1, C19) |
| Children's access assessment | section 3: children are present (15 to 17); the service is open to under 18 |
| Children's risk assessment and protective measures | sections 5 to 7; the protections the Codes name: moderation, reporting and complaints, safer settings (message requests that can be turned off, block and report in every conversation, private age, teen-safe profile, no push, no streaks) |
| Age assurance | self-declared age (to confirm in section 12) |

## 9. EU DSA mapping

The operator is a micro enterprise. Plan 2.2: articles 11 to 18 bind every hosting provider; the online-platform articles 20 to 28
do not bind a micro enterprise (art. 19) except 24(3); the service follows them anyway because minors use it.

| Article | What it asks | Where we answer | Status |
|---|---|---|---|
| 11 | point of contact for authorities | `hello@kpopquiz.org`, `/contact`, legal notice | to confirm text in terms |
| 12 | point of contact for users | same; a form `/community/report` | Contract |
| 14 | terms that describe moderation | terms paragraph (PR-TEXT a), rules page | draft |
| 16 | notice and action open to anyone | `/community/report`, `cm_report`, acknowledgement and decision by email to the notifier | Contract |
| 17 | statement of reasons to every restricted user | six parts, `buildStatement`, notice page, email for heavy cases | Code |
| 18 | notify authorities of threats to life or safety | P0 protocol; the owner reports; PHAROS in France; legal hold | Process |
| 19 | micro enterprise exemption from section 3 | noted | |
| 20 style | internal complaint handling, decided by a human | appeals, 6 months, 7 days, another staff member | Code and Contract |
| 23 style | measures against misuse | reporter reliability pause; ladder of sanctions; bans | Contract |
| 24(3) | publish average monthly active recipients | to confirm: plan 2.2 says it still applies to micro enterprises; the owner decides where to publish the figure | to confirm |
| 28 guidelines (14 July 2025) | protection of minors | direct messages that start as requests the other person can turn off, filtered before the send, with block and report; no push, no streaks, teen-safe profiles; private by default | Contract and Code |
| 15 and 24 (reports) | transparency reports | exempt for micro enterprises; the plan publishes a monthly block anyway (9.8), complete months only | Contract |

## 10. GDPR points that bear on risk

- Age: month and year only, stored privately, never shown; deleted with the account (plan 9.9).
- Filter hits: category, user and time, never text, 30 days.
- GIFs: the viewer's IP never reaches the provider because media goes through our server (the Munich 2022 decision is the reason,
  plan 2.2). Search words go to the provider without any user data, and are never stored by us.
- Report snapshots: kept 12 months after closing, longer only under legal hold (P0). A direct message report keeps the message and
  up to 20 before it, with who wrote them.
- Direct messages: 90 days; hidden text 183 days; unsent text 30 days; unanswered friend requests 30 days; erased at account
  deletion; the export holds the person's own messages only. A refused text that may put a child at risk is kept as evidence
  under legal hold with no end date set. Signals of Realtime for a direct message hold numbers, never the text.
- Cover photos: re-encoded without hidden data; the file leaves our storage when refused, withdrawn, not reviewed in 72 hours or
  unused; the record row (account link, result, fingerprint) has no end date set, and loses its account link at deletion.
- The nudity check runs on our server; no photo is sent to another service.
- Account deletion tombstones messages and comments and deletes the rest (C07).
- Roles: the lawful basis for each processing is to confirm with counsel. See PR-TEXT block b.

## 11. Review cadence

The plan sets these routines: weekly (the owner's ritual K-14: unlock queue, rest proposals, appeals older than 7 days,
escalations; the Realtime report), monthly (reversal rates, the transparency block). This assessment is reviewed:

- before launch (this signing);
- after the first complete month live, together with the first transparency block;
- on any trigger: a serious incident (any P0 that reached the authorities), a new feature (DMs, uploads, any "no" in the
  features table turning to "yes"), a change of GIF provider or provider terms, a change in the law or in Ofcom's guidance, a
  change of the age rule, opening of a new site or space type;
- at a regular interval chosen by the owner (to confirm: the plan does not set a calendar interval).

Each review writes the date and the changes at the end of this file.

## 12. Gaps found while drafting (to confirm by the owner)

These are the open points. Tick each one when decided.

1. [ ] UK users: do we expect and allow UK users; is there a way to count them (no country statistic exists)?
2. [ ] Age: accept self-declared age as the age assurance for a 15 plus community with minors (section 3).
3. [ ] A count of users by age band for this assessment (none defined in `cm_stats_daily`).
4. [ ] Helplines page behind the care card: which resources, which countries (plan: "chosen by the owner").
5. [ ] Overnight cover: P0 target is 08:00 to 24:00 CET. Do we accept no staff cover from 00:00 to 08:00, with the filter holding
       sasaeng texts and the auto-hide for reported items?
6. [ ] On-call roster: the plan says "owner and on-call mods" but no roster or backup contact exists.
7. [ ] Eating-disorder terms: add a list, or rely on reports.
8. [ ] The seed term lists (EN, FR, ES, ID, PT, KO): reviewed in the console test box before launch.
9. [ ] KLIPY written answers (K-G2): proxying, caching, attribution, data terms, location of processing. A "no" to proxying means
       no GIFs.
10. [ ] UK reporting route for CSEA content (the plan names only PHAROS).
11. [ ] Whether a self-harm message with a plan or a date triggers a report to authorities (plan 9.7 names threats to life or safety;
        it does not say it covers a fan's own safety).
12. [ ] Staff vetting: interview only, no ID or background check.
13. [ ] The hot score of posts is not a recommender system for the purposes of the Act.
14. [ ] Review interval (calendar) for this document.
15. [ ] Lawful bases for processing (privacy policy), with counsel.
16. [ ] Where and how to publish the monthly active recipients figure (art. 24(3)).
17. [ ] Existing terms and privacy pages contain text that conflicts with the community (see PR-TEXT, section "What to replace").
18. [ ] Direct messages were opened earlier than plan 8.12 asked (CM-8). The owner confirms the decision and the new ratings of
        risks 2 and 14 in section 7.
19. [ ] Legal basis of the automatic filter before a private message is sent (counsel; the private counsel brief holds the question).
20. [ ] A message that the filter flags but does not refuse is sent and filed as a report: a person can read it without a member
        having reported it. The privacy draft says so. Counsel confirms the wording.
21. [ ] Direct message legal hold (reported at the highest level, up to 21 messages): no end date set in the code.
22. [ ] Cover photo records and refused fingerprints: no end date set in the code. A duration is needed (counsel).
23. [ ] Cover photo rights: no licence from the member is described in the terms; counsel says whether one is needed.
24. [ ] Alerts to a Discord server: no code sends them in this branch. The privacy draft has a paragraph ready and not shown
        (see LEGAL-DRAFTS.md). The alert holds no message text and no username.
25. [ ] Earlier working notes differ from the code on two points, and the code is used here: a direct message report sends the
        message and the 20 before it (the notes said 10 before and 5 after); reports never hide a direct message by weight
        (three distinct reporters against one author in 7 days raise an alert for a person).

## 13. Evidence (where to check each claim)

- Plan: `docs/community/PLAN-community.md` sections 2.2, 6 to 10; `docs/community/PLAN-community-GIF.md` section 17.
- Contract: `docs/community/CONTRACT.md` sections 2 to 4 and 9.
- Code (lane D): `apps/quiz/src/lib/community/permissions.ts`, `limits.ts`, `tiers.ts`, `rules-text.ts`, `server/notices.ts`,
  `server/session.ts`, `filters/`.
- Direct messages and cover photos (CM-5, CM-6): `apps/quiz/src/lib/community/server/dm-handlers.ts`, `covers.ts`,
  `apps/quiz/src/lib/community/dm-ui.ts`, `dm-card.ts`, `server/send.ts`, `server/crons.ts`, `app/api/community/me/export/route.ts`.
  The SQL of both is private and not applied; its durations are read from it.
- Legal texts: `apps/quiz/src/lib/community/legal/privacy.ts` and `terms.ts`, and their French notes in `docs/community/LEGAL-DRAFTS.md`.
- Handbook: `docs/community/MOD-HANDBOOK.md`.
- Sources (plan 16): Ofcom statement on protecting children from harms online; White and Case on the Protection of Children Codes
  (in force 25 July 2025); European Commission guidelines on the protection of minors under DSA art. 28 (14 July 2025); FTC
  COPPA FAQ (neutral age screen); CNIL recommendation 4; DSA art. 19 (micro enterprises).

## 14. Sign-off

I have read this assessment. I confirm, correct or reject each "to confirm" point above, and I accept the residual risk
described, for the launch set of the plan.

- Owner (handle `mingi`): ______________________
- Date: ______________________
- Next review: ______________________ (before launch; after the first complete month; on a trigger)

### Review log

| Date | Reason | Changes |
|---|---|---|
| 2026-11-24 | first draft | none (draft) |
| 2026-12-24 | CM-8: direct messages (CM-6), cover photos (CM-5), live signals, alerts | sections 2, 5 (C4, C5, C30 to C35), 6 (risks 1, 2, 5, 6, 8, 11, 12, 13, new 14 and 15), 7, 8, 9, 10, 12 (18 to 25), 13 |
