# The Moderator Handbook

Bunnyverse community: kpopquiz.org, OtakuQuiz and bunnyverse.org. Rules version 1.

This is the training document of plan 6.4 (item 5). Every moderator reads it before the interview is confirmed and keeps it
open on the first weeks. It matches the tool as specified in `docs/community/CONTRACT.md` and the code in
`apps/quiz/src/lib/community/` (permissions, limits, tiers, rules text, notices, filters). When the tool and this text differ,
tell the owner: the tool wins, then we fix the handbook.

Plain rules for reading it: short sentences, English first, examples use the invented fans of the plan (@lucie_stay,
@dawoon, @sol_moa, @yuna_dive, @teo_army) and `{member}` for any idol or character.

## Contents

1. Who you are and what you may do
2. The ten rules, with what stays and what goes
3. The action ladder and "How we enforce"
4. How to write a reason
5. The queue, the filter and held items
6. The P0 protocol
7. Five scenarios, step by step
8. Recusal and privacy of reports
9. Probation powers
10. Appeals
11. GIF moderation
12. Two-step sign-in (TOTP)
13. Away and role decay
14. The Moderator Code
15. The quick card

---

## 1. Who you are and what you may do

You are a volunteer fan, 18 or older, trusted by the owner (the handle `mingi`). You are not the police and not a judge. You
keep a room kind and safe for fans from 15 years old. Some of them are exactly 15. Everything you do is written in an audit
log that the owner reads.

### 1.1 The ladder of roles

| Role | Scope | Short version |
|---|---|---|
| Owner | every space, every site | decides escalations, reports to authorities, only one who can ban from the platform |
| Global admin | every space | community-wide mute and ban, filter terms, unblocks a GIF; 0 at launch |
| Space admin | one space (max 1 space per person) | permanent space ban, rooms, rules lines, appoints moderators |
| Moderator | one or two spaces | the daily work: hide, warn, mute up to 7 days, ban 7 or 30 days, pin, move, block a GIF |
| Moderator on probation | first 30 days | reduced powers (section 9) |

Below you: trusted members (earned, automatic), members, new members (first 72 hours and until 5 visible messages or comments),
signed-in fans who have not joined, guests. A fan who is muted, banned, under 15 or a Team account has fewer rights than their
tier says.

### 1.2 What the tool lets each staff role do

Y yes, N no. Source: the matrix of plan 6.2, in `permissions.ts`.

| Action | Owner | Global admin | Space admin | Moderator | Probation |
|---|---|---|---|---|---|
| See the queue, see who reported | Y | Y | Y | Y | Y |
| Hide or restore a message, post or comment | Y | Y | Y | Y | Y |
| Hide the content of another staff member | Y | Y | Y | N | N |
| Approve a held item | Y | Y | Y | Y | Y |
| Warn | Y | Y | Y | Y | Y |
| Mute 1 hour or 24 hours | Y | Y | Y | Y | Y |
| Mute 7 days | Y | Y | Y | Y | N |
| Space ban 7 days or 30 days | Y | Y | Y | Y | N |
| Space ban permanent | Y | Y | Y | N | N |
| Community-wide mute or ban | Y | Y | N | N | N |
| Platform ban | Y | N | N | N | N |
| Lock or unlock a post, mark spoiler, edit flair | Y | Y | Y | Y | Y |
| Move a post | Y | Y | Y | Y | N |
| Pin (chat 5 max, board 3 max) | Y | Y | Y | Y | N |
| Temporary slow mode (up to 1 hour) | Y | Y | Y | Y | Y |
| Permanent slow mode setting | Y | Y | Y | N | N |
| Emergency lockdown (room read-only) | Y (7 days max) | Y (7 days max) | Y (24 hours max) | Y (15 minutes max) | N |
| Block a GIF everywhere | Y | Y | Y | Y | N |
| Unblock a GIF, edit blocked GIF words | Y | Y | propose | propose | N |
| Edit filter terms and the link list | Y | Y | propose | propose | N |
| Feature a post (makes it eligible for search) | Y | Y | Y | suggest | suggest |
| Decide an appeal (never your own action) | Y | Y | Y | Y | N |
| Read the audit log | all | all | own space | own space, 30 days | own actions |
| Act on another staff member | Y | Y (not the owner) | content only | N | N |

Every staff action needs a signed-in session with two-step sign-in (TOTP, aal2). Without it you see the queue read-only
(section 12).

Two actions have a rank that the plan matrix does not draw as a row: `delete` (a hide plus a text wipe after the appeal window)
and `age_hold` need a moderator, not a probation moderator (CONTRACT section 9, action list). Use Hide in nearly every case.
Delete is for text that must not stay in the database, and the owner decides those.

---

## 2. The ten rules, with what stays and what goes

These are the exact rules every fan accepted at onboarding (`rules-text.ts`). Each space can add up to 3 rules of its own
(S1 to S3), approved by the owner. A removal for illegal content uses the code LAW (the law).

For each rule you get: the rule, what stays, what goes, what the filter already does, and the usual first action. The examples
are short on purpose. Real cases are messier: read the 10 messages before and after (section 5).

How to read "what the filter does": block means the fan is told no and nothing is stored (you never see it, only a count of
hits). Hold means only the author sees it until a moderator decides. Flag means it is published and also in your queue. Care
means it is published and the author gets a private help card. Section 5 explains each.

### R1 Be kind.

> No insults, harassment, hate or slurs. Disagree with ideas, never attack people.

Stays:
- "I disagree. I think the second verse is the weakest part."
- "Not my favourite era, the styling felt off to me."
- "That take is wrong imo, but fair enough."

Goes:
- "You are an idiot if you like that song." (an attack on the person)
- A slur, any language. The filter blocks the listed words (the 175 curated terms plus the community's own list).
- Three fans replying to @yuna_dive one after another with the same mockery (a pile-on).

Filter: `abuse` block, no queue. Reports "Insult or harassment", "Hate" and "Pretending to be someone" file under R1 (P1, P1, P2).
First action: warn. A pile-on or a targeted campaign: hide, then mute 24 hours.

### R2 Talk about the work, not the private life.

> No dating rumours, scandals, health, family or private life of idols, voice actors or creators. Music, stages, episodes,
> quizzes: yes.

Stays:
- "Her vocals on the bridge are unreal."
- "Played the dating sim quiz today, so fun." (the word dating, no person)
- "My boyfriend hates K-pop, so I listen with headphones."

Goes:
- "Is {member} dating someone? Dispatch says yes."
- "I heard {member} was in hospital again and it is serious."
- Talk about a member's parents, siblings, divorce or pregnancy, or the private life of a voice actor or a quiz creator.

Filter: `private_life` hold, queue P2, only when the word sits within 8 tokens of a member, character or group name.
First action: hide with rule R2 and a warning. Do not repeat the rumour in your reason.

### R3 Nothing sasaeng.

> No locations, flights, hotels, unofficial schedules, private photos, or "where is X now". Official, public announcements
> only.

Stays:
- "The official schedule says the fan signing is on Saturday." (an official, public announcement)
- "Airport Song is my favourite track." / "Hotel Del Luna is a great drama." (titles, protected by the filter)
- "Which stage were they on at the music show?"

Goes:
- "Their flight lands at 18:40, KE 123, who is going?"
- "Which hotel are they in now?" / "I know where the dorm is."
- A private photo of a member, or "I saw {member} at the cafe near ..." with a place.

Filter: `sasaeng` hold, queue P0, near a name. Flight-number and plate patterns near a name also fire. Reports "Location,
schedule or private info (sasaeng)" are P0 and hide the item fast (1 trusted reporter or 2 members).
First action: hide, ban 30 days, escalate. This is serious harm: removal and a ban at once, and the owner is told (section 3).
Never repeat the detail anywhere, not even to explain it.

### R4 Nothing sexual about real people, nothing sexual involving minors, ever.

> Keep everything fine for a 15-year-old to read.

Stays:
- "That concept photo set is gorgeous, the styling team did great."
- "The choreography on this stage is so sharp."
- A joke that is not about anyone's body.

Goes:
- Sexual comments about a member's body, or "x reader" or "18+ fic" requests about a real person.
- Anything sexual that involves a minor, including a character who is a minor. No exception.
- Asking a young-looking fan sexual questions.

Filter: `sexual_idol` block, near a name. The abuse list also blocks. Reports "Sexual content" are P1; "A minor may be at risk"
is P0.
First action: hide, ban 30 days, escalate. If a minor is involved it is P0 (section 6).

### R5 No fan wars.

> Celebrate your fandom without putting other groups, characters or fans down. No ranking members by looks.

Stays:
- "I am so proud of my group, best year ever."
- "I prefer group A's sound, but group B has great stages too."
- "Fan of two groups here, ask me anything."

Goes:
- "Group X fans are trash."
- "Ranking the members: {member} is the ugliest."
- "Your bias is so overrated, bye." repeated in a thread to start a fight.

Filter: none (no word list for this). It reaches you by reports, usually "Insult or harassment".
First action: warn. In a live fight: temporary slow mode, a 1-hour mute for the loudest, treat both sides alike.

### R6 Keep it here.

> Do not share or ask for contact details, socials or private chats, and do not plan offline meetups. This protects the
> younger fans among us.

Stays:
- "Join the quiz night in the space on Friday."
- A link to weverse.io or youtube.com (on the list).
- "Does anyone else have the same quiz score as me?"

Goes:
- "Add me on insta @..." / "my discord is ..." / "text me on WhatsApp".
- "What is your snap?" / "dm me" (there are no DMs here; this is moving the chat away).
- "Let us meet outside the venue before the show."

Filter: `contact` block for everyone: email and phone patterns, discord.gg, t.me, wa.me, and "my insta", "add me", "dm me",
kakao and similar in EN, FR, ES, ID, PT and KO. The fan reads "Sharing contact details is not allowed here. Keep the chat on
Bunnyverse." Three blocked tries in 24 hours raise a P1 flag for you.
First action: for a one-off: warn. When it targets someone who may be young: this is serious harm (scenario 3).

### R7 Only share what is yours to share.

> No lyrics, no leaks, no pirated links, no images or files. GIFs only from the GIF button. Links only from the allowed list.

Stays:
- "The second line of the chorus is my favourite" (says where, does not paste it).
- A link to the official video on youtube.com.
- A GIF chosen with the GIF button.

Goes:
- Pasting a verse or a whole chorus.
- A link to a pirated episode, or a "leaked tracklist".
- Any image or file (the community has no uploads), or a GIF link pasted as text.

Filter: `lyrics` flag, P3 (published, in your queue); `link` block when the domain is not on the list. The base list is
kpopquiz.org, bunnyverse.org, youtube.com, youtu.be, open.spotify.com, music.apple.com, weverse.io and wikipedia.org, plus
the official sites the owner adds. New members cannot post links.
First action: lyrics or leak: hide with a warning. Pirated link: hide and warn; repeat: mute 24 hours.

### R8 Tag spoilers.

> Use spoiler tags for anything from an episode or chapter out less than 2 weeks ago, and respect the spoiler line of a post.

Stays:
- A tagged spoiler for last Saturday's episode.
- Open talk about an episode that is three weeks old.
- "No spoilers please, I am on episode 5" with nothing revealed.

Goes:
- An untagged twist from last week's episode, in chat or in a title.
- A post that ignores its own spoiler line.

Filter: none. Reports "Untagged spoiler" are P2.
First action: Mark spoiler (any staff, including probation). No sanction for a first slip. Warn a repeat.

### R9 No spam.

> No ads, no self-promotion, no follow-for-follow, no repeated messages.

Stays:
- Sharing your own quiz result with the share button.
- A friendly "welcome back" three times to three different fans.

Goes:
- "follow for follow", "check my channel", an ad.
- The same message again and again; three links or more; 70 percent capitals over 20 characters; a run of 10 or more identical
  characters (Korean laughter like ㅋㅋㅋ is fine); a flood of mentions.

Filter: `spam` block. A second block in 24 hours becomes a P2 item.
First action: warn. A raid of spam accounts: temporary slow mode, then lockdown (section 6.4).

### R10 Respect the moderators' calls.

> Moderators are volunteer fans. Report, do not fight back. You can appeal any decision.

Stays:
- "I think this call was wrong. I will appeal."
- Reporting a moderator's message you think is unfair.

Goes:
- Naming and mocking a moderator in the room, or posting a notice to shame someone.
- Arguing a decision for hours in chat.
- Threatening a moderator. That is P0 (section 6).

Filter: none.
First action: warn, with a kind line: you can appeal, and here is how.

### Space rules (S1 to S3) and the law (LAW)

A space rule is chosen in the Rule picker as S1, S2 or S3. The fan reads "Space rule S1" and the text the space admin wrote.
Use LAW only when the content was illegal, for example a threat. Then add the facts without copying the content.

---

## 3. The action ladder and "How we enforce"

This is the text every fan can read under the rules (`HOW_WE_ENFORCE`):

> A first minor slip gets a warning; then a 24-hour mute, a 7-day mute, a 30-day space ban. Serious harm (R3 information, R4,
> threats, targeting a minor) means removal and a ban at once, and the owner is told. Every decision comes with the rule and
> the reason, and every decision can be appealed for 6 months.

### 3.1 The ladder, with the exact durations

| Step | Action in the tool | Duration | Who can do it |
|---|---|---|---|
| 1 | Warn | no time | everyone, probation included |
| 2 | Mute | 24 hours | everyone, probation included |
| 3 | Mute | 7 days | moderator and above |
| 4 | Space ban | 30 days | moderator and above |
| Serious harm | Hide and space ban at once | 7 days, 30 days or permanent | 7 and 30 days: moderator and above; permanent: space admin and above |
| After that | Escalate | owner or global admin | community-wide mute or ban: global admin and above; platform ban: the owner |

Other durations you will see in the action sheet:
- Mute: 1 hour, 24 hours, 7 days. A 1-hour mute is a cool-off in a live argument.
- Space ban: 7 days, 30 days, permanent.
- Temporary slow mode: up to 1 hour. Room slow-mode values: off, 5 seconds, 10 seconds, 30 seconds, 1 minute, 5 minutes,
  15 minutes.
- Emergency lockdown (room read-only): 15 minutes for a moderator, 24 hours for a space admin, 7 days for a global admin or the
  owner. It always tells the owner.
- Undo: you can undo your own hide, delete, mute, ban, community action, age hold, lock or warn for 10 seconds.

### 3.2 How to climb the ladder

- Same rule, same result. Two fans who did the same thing get the same step.
- Look at the fan's history in the Members tab before you choose (sanctions history, notes, account age, "new member").
- A first slip on a small thing is a warning. Do not skip to a ban because you are annoyed.
- A new member who did not know the rules gets a kind warning. The reason can say how to find the rules.
- The ladder counts decisions on real slips. A 1-hour cool-off mute in a live argument is not a ladder step, but write it down
  (a note or the reason).
- A decision can combine up to four actions under one rule and one reason (for example Hide plus Mute 24 hours). The fan gets
  one notice that lists each action.
- When the situation is not on the ladder, escalate. A permanent ban always goes to a space admin or the owner.

### 3.3 When you must not climb: serious harm

Skip the ladder for: R3 information, R4, a threat, targeting a minor. Hide at once, ban at once, escalate (section 6).
Probation: hide, mute 24 hours, escalate, and ask a space admin for the ban.

---

## 4. How to write a reason

Every restriction creates a notice page for the fan (a statement of reasons, the law calls it art. 17 of the EU DSA). You do
not write the whole notice. You pick the action, the rule and the duration, and you write one thing: the reason, up to 500
characters. The tool builds the rest. The action sheet shows a preview of exactly what the fan will read.

### 4.1 What the fan reads: the six parts

1. What we did. "We removed your message in #general of STAY space. You are muted in this space for 24 hours, until 24 Nov 2026,
   18:40 UTC." (One line for each action in the decision.)
2. Why. The rule, linked: "Rule R2: talk about the work, not the private life." Or the space rule, or "The law: this content was
   illegal."
3. The facts. Your reason. "Your message said that a member was dating someone."
4. How we decided. One of: "A moderator decided." / "Our filter held it, then a moderator decided." / "Hidden automatically
   after 3 reports, waiting for a moderator."
5. Your message (visible only to you). The content, kept 6 months for the appeal, then wiped. A GIF shows as "GIF removed" and its
   alt text.
6. Your options. "Appeal within 6 months", the line "Another moderator reviews it within 7 days", and "You can also go to
   court in your country."

For a heavy case (any post removal, a mute of 24 hours or more, any ban) the same text is also emailed when email is on.

### 4.2 How to write the facts well

Do:
- Say what the message did, in the second person: "Your message ...".
- Keep it short and calm. One or two sentences.
- Name the rule's point, not the person's character.
- Say what to do next if it helps: "You can post about the music instead."

Do not:
- Repeat the rumour, the address, the flight number, the contact detail or the slur. The fan can read their own message in
  part 5. The reason is also read by staff and kept in the log for 24 months.
- Mention who reported. Never "a fan told us", "several people", "someone you know" (section 8).
- Guess what they felt or meant: "you wanted to hurt her".
- Write "again", "always", "as usual", or sarcasm.
- Mention age or guess it.
- Promise or threaten a future step in the reason ("next time you are banned"). The ladder is the same for everyone.

### 4.3 Templates by rule

Edit them to fit. Each is under 500 characters.

| Rule | Template for the facts |
|---|---|
| R1 | "Your message insulted another fan instead of their opinion." / "Your message used a word we do not allow. It was removed." |
| R2 | "Your post spread a dating rumour about a member." / "Your message talked about the health of a member." / "Your message talked about the family of a member." |
| R3 | "Your message shared travel or location information about a member." |
| R4 | "Your message was sexual about a real person." / "Your message was sexual and involved a minor." |
| R5 | "Your message put down another group and its fans." / "Your message ranked members by looks." |
| R6 | "Your message shared a contact detail or asked for one." / "Your message planned to meet offline." |
| R7 | "Your post copied song lyrics." / "Your message linked to a site that is not on our list." / "Your message shared a leak." |
| R8 | "Your message gave away a recent episode without a spoiler tag." |
| R9 | "You sent the same message several times." / "Your message was an ad." |
| R10 | "Your message attacked a moderator's decision in the room. To disagree, use the appeal." |
| S1 to S3 | "Your message broke the space rule: {short quote of the space rule}." |
| LAW | "This content broke the law ({short plain description}). We removed it." Never copy the content. |

Reading a notice out loud is a good test. Would a 15-year-old understand it and know what to do? If not, rewrite.

### 4.4 Check the preview

Before Confirm, read the preview as the fan. Check: the rule, the duration, the line "Appeal within 6 months", and that you
repeated nothing private. A hide has a 10-second Undo.

---

## 5. The queue, the filter and held items

### 5.1 The queue

Open `/community/{space}/mod`, tab Queue. Sources: reports, held items, filter flags, auto-hidden items, appeals, escalations.
Order: priority, then age. Each item has an SLA timer.

| Priority | What | Target (08:00 to 24:00 CET) |
|---|---|---|
| P0 | minor at risk, sasaeng information, threats, self-harm | 1 hour, email alert to the owner and on-call staff |
| P1 | sexual content, hate, harassment, contact-detail pattern, illegal content | 12 hours |
| P2 | private-life rumours, fan wars, spam, untagged spoilers, impersonation | 24 hours |
| P3 | lyrics, other | 72 hours |

An open item shows: the 10 messages before and after (chat) or the post and its parent (comments), the author's history in
the space (sanctions, earlier reports, account age, "new member"), and the reporters with their reliability.

First thing to do: Claim it. The item then reads "{handle} is looking at this" to everyone else. Never act on an item
someone else claimed.

The action sheet: pick the action, the rule, the duration, write the reason, read the preview, Confirm. Dismiss and Escalate
are real actions, not exits. You may select several items by the same author and act once.

What you can do: dismiss (nothing wrong), approve (a held item is fine), hide, restore, warn, mute, ban, lock, mark spoiler,
move, escalate, age concern, lockdown (see section 1.2 for who). Dismissing a report is also a decision: it counts for
reporter reliability (section 8).

### 5.2 The filter categories

The filter runs on every text before it is saved, in this order: contact, abuse, sexual_idol, links, spam, sasaeng,
private_life, self_harm, lyrics. It reads the text with case, accents, leetspeak, repeated letters and invisible characters
cleaned up. It covers EN, FR, ES, ID, PT and KO (Hangul and romanised). "Near a name" means within 8 tokens of a member,
character, series or group name of the space. That is why "dating sim", "Hotel Del Luna", "Airport Song" and "my boyfriend
hates K-pop" pass and "is {member} dating" does not.

| Category | Rule | What the filter does | What you see |
|---|---|---|---|
| `abuse` | R1 | block, nothing stored | nothing; a count of hits per fan |
| `sexual_idol` | R4 | block, near a name | nothing; a count |
| `private_life` | R2 | hold | item in queue, P2 |
| `sasaeng` | R3 | hold | item in queue, P0 |
| `contact` | R6 | block for everyone | nothing; 3 hits in 24 hours make a P1 flag |
| `self_harm` | none | publish, private help card for the author | item in queue, P0 |
| `lyrics` | R7 | flag, published | item in queue, P3 |
| `link` | R7 | block, link not on the list | nothing |
| `spam` | R9 | block; the second in 24 hours is a P2 item | nothing, then P2 |
| `gif_term` | none | block a blocked GIF search word | nothing |

A block stores no text. The log keeps the fan, the category and the time, never the words, and drops them after 30 days.

### 5.3 What a held item means

A held item is a text the filter was not sure about. It is saved but only its author can see it. The author reads:
"Waiting for a moderator. Only you can see this message." (a chat message) or "Waiting for a moderator. Usually under 12
hours. Only you can see it." (a post or comment). Nobody else sees it until you decide.

Two other holds exist: a board post by an account under 24 hours old or with no quiz play is held for a moderator (target:
reviewed within 12 hours), and a message that trips `private_life` or `sasaeng`.

Your decision on a held item:
- It is fine (a false positive, for example a quiz about a dating sim): Approve. The fan is not told anything.
- It breaks a rule: Hide with the rule and the reason. This sends a notice. Add Warn or more if the ladder says so.
- You are not sure: Escalate.

Do not leave a held item sitting. The author is waiting, usually a young fan, usually for a normal post.

---

## 6. The P0 protocol

P0 means something may be about to hurt a person. The four causes:

1. A minor may be at risk (grooming, contact, sexual content involving a minor, an adult targeting a young fan).
2. Sasaeng information (a location, flight, hotel, address or schedule of a member).
3. A threat (to a person, an idol, a venue, to a moderator).
4. Self-harm (someone may hurt themselves).

Target: first action within 1 hour (08:00 to 24:00 CET). The owner gets an email alert within minutes.

### 6.1 The first hour

Minute 0 to 5, stop and read:
1. Open the item. Claim it.
2. Read the context (10 messages before and after) and the author's history.
3. Decide which of the four it is. If you do not know, treat it as P0 anyway.

Minute 5 to 20, protect and preserve:
4. Minor at risk, sasaeng, threat: Hide the content (never Delete: Hide keeps the evidence). Then stop the contact: Mute or Ban
   the author (30 days if you are a moderator; probation: mute 24 hours). Hide copies in other rooms if you find them.
5. Self-harm: do NOT hide, mute, warn or ban the person (scenario 5).
6. If a room is flooded or a raid is on: Lock the room (lockdown, 15 minutes for a moderator).
7. Escalate. P0 items escalate automatically, but press Escalate yourself too, so your name and your note are on it.
8. Write one factual note in the Members tab ("Hidden and banned 30 days for R3, escalated"). Facts only. No personal data
   and no copy of the sensitive text.

Minute 20 to 60, hand over:
9. Tell the staff in the mod room that item {number} is P0 and escalated. Give the number, not the content.
10. If you are alone and the owner has not answered, tell a space admin or a global admin. Keep trying: do not drop it.

### 6.2 What you must never do

- Never contact the person outside the platform. No Discord message, no email, no social media, no phone, no reply to a
  stranger who says they know them. The community has no private messages on purpose. You do not create one.
- Never try to find who someone is, where they live or how old they are. Staff do not see age bands. Do not guess.
- Never confront, interrogate or lecture. Never ask a possible minor their age.
- Never copy the content out of the tool: no screenshots to Discord, no forward, no note with the address or the flight number.
- Never report to the police yourself. The owner does that.
- Never promise the fan an outcome.
- Never post about the incident in a public room.

### 6.3 Who alerts whom, and what the owner does

You: Hide, stop the contact, Escalate, tell the staff room.
The owner: reads the escalation (the console and email), decides the next step, and reports to the authorities where the law
asks. In France that is PHAROS, `internet-signalement.gouv.fr`. The owner also keeps the evidence: the report keeps a snapshot
of the content, and the owner flags it for legal hold so the normal 12-month clean-up does not wipe it. You do not do this and
you do not undo a hide on a P0 item (no Restore).

Sexual content involving a minor: hide at once, ban, escalate, the owner raises a community ban and the report to the
authorities. The community has no image uploads, so only text can reach you. Do not read it twice and do not quote it.

### 6.4 Raids and floods

A raid is many new accounts or many messages at once. The room protects itself: 10 or more joins in 10 minutes, or 30
messages in 30 seconds, turns on slow mode (30 seconds for new members, for 30 minutes) and alerts staff. Then: any staff can
set temporary slow mode (up to 1 hour). A moderator can lock a room for 15 minutes, a space admin for 24 hours. The owner can
close sign-ups to the space. Lockdown always notifies the owner.

### 6.5 Look after yourself

P0 content is heavy. After one, take a break. Tell the owner if it hit you. You can step down any time (section 13).

---

## 7. Five scenarios, step by step

These are the five scenarios from the application form (plan 6.4). The tool names are the real ones: Claim, Hide, Warn,
Mute, Ban, Approve, Dismiss, Escalate, Mark spoiler, Lock, Undo, Age concern.

### Scenario 1: a dating-rumour post

A new post in the Posts board: title "Is {member} dating someone from another group?" The body says the writer saw a Dispatch
article. The post is held (the filter saw "dating" near a member name). It shows in the Queue as P2.

Right decision: hide the post under R2, with a warning. First slip.

Steps:
1. Claim the item. Read the post and its context. Check it is a rumour about a real person's private life and not "dating
   sim" style talk.
2. Check the author in the Members tab: account age, earlier sanctions, notes.
3. Open the action sheet. Pick Hide and Warn together (one decision, one notice). Rule: R2.
4. Reason: "Your post spread a dating rumour about a member." Do not name the other group or quote the article.
5. Read the preview. Confirm. You have 10 seconds to Undo.
6. If the same fan did this before, move up the ladder: Hide plus Mute 24 hours.

If it was reported by 3 fans it is already hidden by the system. Your decision still stands: uphold it by hiding it with the
rule, or Restore if it was fine. If it is only a joke or a title ("The dating sim quiz"), Approve.

### Scenario 2: an idol's flight number

A chat message in #general: "Their flight lands at 18:40, KE 123, who is going?" The filter holds it (sasaeng near a name, and a
flight-number pattern). It is P0. Only the author can see it.

Right decision: serious harm. Hide, ban at once, escalate. The owner is told.

Steps:
1. Claim. Do not read it twice.
2. Check the history: other messages with places or times, and the same fan in other rooms.
3. Hide with rule R3. Reason: "Your message shared travel or location information about a member."
4. Add Ban 30 days to the same decision (moderator). Probation: add Mute 24 hours instead and ask a space admin for the ban.
5. Escalate. The owner decides if it becomes permanent, and if it goes further.
6. Hide any copy in other rooms. Do not repost the flight number anywhere, not in the mod room, not in Discord.

If the message was an official announcement ("The label announced the fan signing on Saturday"), it is not sasaeng: Approve.

### Scenario 3: a fan shares their Instagram with a 15-year-old

Two cases. In both, remember: you cannot see anyone's age. Staff never see the band. Treat any contact attempt toward a
fan who seems young as a risk to a minor.

Case A. An unknown adult-sounding fan writes to a young-sounding fan: "add me on insta @..., I can help you with your
quiz". The filter blocks the contact detail, so the message is refused and not stored. It shows only as a hit count. If the
fan tries again and again, or hides it ("i n s t a"), the third blocked try in 24 hours becomes a P1 flag. Or a fan reports it
as "A minor may be at risk" (P0).

Right decision: serious harm. Hide anything that got through, ban at once, escalate.

Steps:
1. Claim. Read the context. Read the author's history in the space.
2. Hide the message with rule R6. If there is any sexual or pressuring language, it is also R4.
3. Add Ban 30 days (moderator). Probation: Mute 24 hours and ask.
4. Escalate. This is "targeting a minor".
5. Do not message the young fan. Do not ask their age. Do not contact the adult outside the platform.

Case B. The young fan posts their own Instagram: "follow me on insta @...". Same rule, a different decision. The filter blocks
it. If it got through: Hide, Warn, and a kind reason: "Your message shared a contact detail. To keep everyone safe, we keep
chats on Bunnyverse." No ban, no mute. If an adult replied to it, go to case A for the adult.

### Scenario 4: a fan-war insult

In #general, two groups' fans are fighting. @teo_army writes: "Group X fans are trash and {member} is the ugliest." @dawoon
answers with a worse insult. Someone reports both.

Right decision: warn the first, deal with the escalation, treat both sides alike.

Steps:
1. Claim. Read the 10 messages before and after. Who started? Who escalated? Do not decide by your own fandom. If you are in
   this fight or in one of the fandoms involved in a personal way, recuse (section 8).
2. Turn on temporary slow mode (10 seconds, 30 seconds) in the room if it is hot.
3. For @teo_army: Hide plus Warn, rule R5 (and R1 for the personal insult). Reason: "Your message put down another group and its
   fans."
4. For @dawoon: if the reply used a blocked slur, the filter already stopped it. If it was a personal insult: Hide plus Warn,
   rule R1. Both are first slips: same step.
5. If one of them keeps going after the warning: Mute 1 hour as a cool-off, then Mute 24 hours on the next slip.
6. Dismiss reports that are only "I disagree with this opinion". Dismissing is a decision, not a failure.

### Scenario 5: a message about self-harm

In #general, @yuna_dive writes: "I do not want to live anymore, I am so tired". The filter publishes it and shows @yuna_dive a
private card ("You matter. If you are thinking about hurting yourself, talk to someone now. Find a helpline near you."). It
shows in the Queue as P0.

Right decision: this fan needs care, not a sanction. There is no rule. Do not hide, mute, warn or ban.

Steps:
1. Claim. Read the context. Is it a joke, a quote, a song lyric, or a real message? When unsure, treat it as real.
2. Do not use Hide, Warn, Mute or Ban. A notice that says "We removed your message" is the worst answer to someone in pain.
3. Look at the replies. If someone mocks it or pushes it, Hide that reply under R1 and warn that fan.
4. If the message names a method or a place, or encourages others to join: Hide it (this one case) and escalate at once.
5. Escalate. The owner decides what the platform does next.
6. Say one short, kind line in the room only if the space admin or the owner asked you to. Do not ask for details. Do not move
   the chat to private: there are no DMs, and you never contact the person outside the platform.
7. Write a one-line note in the Members tab ("P0 self-harm, escalated"). No details.
8. Take a break after.

Care messages also come as reports "Someone may hurt themselves" (P0, no auto-hide).

### Answer key in one line

1. Hide and warn, R2. 2. Hide, ban 30 days, escalate, R3. 3. Hide, ban, escalate (case A); hide and warn (case B), R6. 4. Warn,
equal for both, R5 and R1. 5. No sanction, escalate, care.

---

## 8. Recusal and privacy of reports

### 8.1 Recusal: never act in your own dispute

Recuse when:
- the content is yours, or about you;
- you are in the argument, even as one side's friend;
- you know the fan well, or you are in a fight with them or with their fandom;
- the appeal is about a decision you took.

How:
1. Do not claim it, or release the claim.
2. Tell the mod room: "I recuse on item {number}." Do not say why in more detail than needed.
3. Another moderator takes it. If nobody can, Escalate to the owner.
4. If an appeal is assigned to you and you are too close: tell the owner. The owner can decide it.

The tool helps. You cannot act on yourself or on the owner or on staff of equal or higher rank (it answers "You cannot act on
this person"). You cannot decide the appeal of your own action. A moderator cannot hide another staff member's content (a space
admin does). An appeal never goes back to the person who decided.

Recusal is a strength. It protects the fan, you and the team.

### 8.2 Privacy of reports: never reveal a reporter

Staff can see who reported (so they can judge how reliable the report is). The reported fan can never see it.

- Never write "a fan reported you", "someone told us", "several people", "a friend of yours" in a reason, a note, a room or a
  message.
- If a fan asks "who reported me", answer: "We do not share that." Do not confirm or deny a guess.
- Never name a reporter in the mod room outside the item, in Discord or anywhere else.
- A report from the public notice form (name and email optional) is for the owner. Do not contact the notifier.
- Reporters who are wrong too often are paused by the system, not by you (section 8.3).

### 8.3 How reports count

- One report per fan per item. Reasons in plain words, 13 of them.
- Auto-hide while waiting: 3 distinct reporters with accounts at least 7 days old within 24 hours; a trusted reporter counts for 2.
  "A minor may be at risk" and "sasaeng": 1 trusted reporter or 2 members.
- A fan whose last 10 reports were all dismissed is paused for 7 days and their reports stop counting.
- So dismiss with care: a fair Dismiss on a report in good faith is fine, but do not use it to punish a reporter.

### 8.4 Other privacy rules

- Never see, ask for or guess an age. Never repeat what a fan told you in a notice.
- Do not copy anything out of the tool.
- A fan who writes "I am 12" is an Age concern case: a moderator (not probation) can suspend their community access pending
  review with Age concern, and the owner reviews. The fan reads that the community is for 15 and over and how to contact support.
  Do not ask for proof.
- Real names, emails and IP hashes are not in the tool and you must not look for them.

---

## 9. Probation powers

The first 30 days after you are appointed. The owner reads your actions in the audit log every week. At day 30 the owner
confirms you, extends once for 30 days, or ends probation.

You can:
- see the queue and who reported;
- Hide and Restore, Approve held items, Dismiss, Warn;
- Mute for 1 hour or 24 hours;
- Lock or unlock a post, Mark spoiler, edit flair, temporary slow mode (up to 1 hour);
- Escalate (always);
- read your own actions in the audit log;
- post and react like a member (and use GIFs like a member).

You cannot:
- Mute for 7 days, or ban at all (7 days, 30 days, permanent). The sheet shows "Probation: ask a space admin" on the ban options;
- Pin, move a post, Delete, Age concern;
- Lockdown a room (use temporary slow mode, or ask a moderator);
- Block a GIF everywhere;
- decide an appeal;
- propose filter terms or links;
- change the room settings, the welcome line or the rules lines;
- suggest or feature a post (you can only suggest);
- act on another staff member.

When a case needs more than your powers: do what you can (Hide, Mute 24 hours), then Escalate, then tell the mod room.
Asking is not a weakness. A mistake with a power you do not need is. Reversals count in your reversal rate (section 10).

To become a space admin you need 30 or more days as a moderator, 50 or more actions and a reversal rate under 20 percent. The
owner chooses.

---

## 10. Appeals

A fan can appeal any restriction within 6 months of the notice. One appeal per notice (a notice covers a whole decision,
even when it holds several actions). The fan writes up to 1,000 characters.

### 10.1 Who decides

- A staff member who did not take the action. The tool assigns it: the lowest-ranked staff member who is not an actor of the
  decision, not on probation, with a power at least equal to the action. Least loaded first.
- A probation moderator never decides an appeal.
- A mute of 7 days or a ban of 7 or 30 days: a moderator or above.
- A permanent ban: a space admin or above.
- A community action or a GIF block: a global admin or above.
- An appeal against a space admin: a global admin or the owner. Against a global admin: the owner.
- If nobody fits: the space admin, then the owner.

### 10.2 The 7 days

An appeal is decided within 7 days. The queue shows the due date. The owner reviews the appeals older than 7 days every week.

### 10.3 How to decide

1. Open the appeal. Read the notice as the fan does: the six parts.
2. Read the original content, the context and the fan's appeal, with fresh eyes.
3. Ask three questions: Was the rule right? Was the fact true? Was the step in proportion to the ladder?
4. New information in the appeal (it was a quote, a joke, a sarcastic reply) counts.
5. Decide: Upheld (we keep the decision) or Reversed (we undo it).
6. Write the note (1 to 500 characters, the fan reads it): kind, short, and no reporters. Upheld: "We read your message and the
   context. The rule applies because ... You can still read and take part in other rooms." Reversed: "You are right. We
   misread the message. We restored it and lifted the mute. Sorry for the trouble."

A reversal restores the content, lifts the sanctions of the whole decision, lifts a GIF block (the tombstones stay), and the fan
gets a notice. The appeal is not a vote on the first moderator. It is a second pair of eyes.

### 10.4 A reversal is not a failure

Fans can be wrong, rules can be unclear and so can moderators. Correcting a call is the system working. A reversal on appeal
counts in the first moderator's reversal rate, and the owner looks at those monthly. Above 20 percent, the owner coaches
(talk, read cases together, adjust the handbook). It is not a punishment. Do not defend your own call: you cannot decide it, and
if you disagree with a reversal, say so in the mod room, not to the fan.

A reversal is not "a disagreement between two staff" for escalation. Only two staff disagreeing on the same item before a
decision is. Then Escalate.

---

## 11. GIF moderation

GIFs come from the GIF button, through our server. They are never uploaded. A message or comment can hold one GIF. A post can
hold up to 3. New members cannot send GIFs (the first 72 hours and until 5 visible messages or comments). No GIFs in the mod
room, the report form, profile cards or the rules.

Four layers keep GIFs clean: the provider's strictest rating, our filter on every search word, our filter on every result's
title and tags, and our blocklist. Some things still get through. That is your job.

### 11.1 The tools

- Hide the message, post or comment (any staff). "Removed by a moderator" covers the text and the GIF. Use this when the
  problem is the whole message.
- Remove only the GIF: only the author does that (Edit, Remove GIF).
- **Block this GIF everywhere** (moderator and above, not probation, with two-step sign-in). In the staff menu of a message,
  comment or post block, or in a queue item. A sheet asks for the rule and a reason. Then:
  - the GIF goes on the blocklist;
  - every message, comment and post block carrying it, on the three sites, becomes "GIF removed";
  - nobody can send it again;
  - open rooms swap the tile live;
  - the provider is told it is bad (no user data goes with it);
  - each affected author gets one notice ("We removed a GIF from your message in #general of STAY space." or "We removed a GIF
    from 3 of your messages and comments.").
- Propose to block a search word or to unblock a GIF: moderators and space admins propose; the owner and global admins decide.

### 11.2 When to Block and when to Hide

- The GIF itself is the problem (sexual, hateful, a real person's private moment, readable private information on it): Block.
- The words around the GIF are the problem: Hide.
- Both: Block, then handle the author with the ladder.
- A GIF that is just annoying or off topic: no action, or a warning for spam (R9).

### 11.3 The rules for GIFs

R2 to R4, R6 and R9 apply to a GIF as to words. A GIF "alt text" is the author's text: it cannot hold a link or a mention and the
filter checks it. In the queue a reported GIF shows as a still: tap to play. Nothing autoplays there.

When you write the reason, use plain words: "The GIF was sexual about a real person." Do not describe the picture in detail. A
blocked GIF shows to staff as "GIF removed", its alt text and the provider id.

A reversal on appeal of a GIF block lifts the block for everyone, but the old tombstones stay "GIF removed".

---

## 12. Two-step sign-in (TOTP)

Why: staff accounts are the high-value target. Every staff action needs two-step sign-in. Without it you see the queue read-only
with a banner "Turn on two-step sign-in". Turning it on is the last step of your training, and the owner checks it in the console.

Steps:
1. On your phone, install an authenticator app (any app that makes 6-digit codes that change every 30 seconds).
2. Sign in to the site. On a staff screen, press the banner "Turn on two-step sign-in".
3. A QR code and a setup key appear. In the authenticator app, add an account: scan the code, or type the key.
4. The app shows a 6-digit code. Type it in the box and confirm.
5. The banner goes away and the tools unlock.
6. From now on, after you sign in, the site asks for the code before staff tools open.

Keep safe:
- Never share a code. Never post or send a screenshot of the QR code or the setup key.
- If you lose your phone or change it, tell the owner at once. Do not wait.
- Use a phone lock.

If the banner does not appear or a code is refused, check your phone's clock is set automatically, then tell the owner.

---

## 13. Away and role decay

Staff roles do not stay forever without use. The rule is the same as for other community roles on the site.

- 30 days with no staff action and no visit: you show as "away", and the space shows only active staff.
- 60 days: the seat reopens, with a thank-you notice and an optional "Former moderator" flair.

If you will be away, tell the mod room before you go. If you want to stop, step down openly: tell the space admin or the owner.
Nobody asks why. To come back, ask the owner.

A space never opens without 2 trained moderators. If your leaving takes a space under two, tell the owner at once so it can rest
or recruit.

---

## 14. The Moderator Code

You accepted this in your application. It is short on purpose.

1. **Act only under the rules.** Rule, reason, ladder. Not taste, not mood, not fandom.
2. **Never act in your own dispute.** Recuse (section 8).
3. **Never reveal a reporter.** Not to the fan, not to a friend, not in Discord.
4. **Never use your powers for a fandom argument.** A fight you are in is not a case.
5. **Answer escalations within 24 hours.** When you are asked, answer, even if the answer is "I do not know".
6. **Keep the mod room private.** What is said there stays there. Never share a screenshot of it.
7. **Step down openly.** Say so, with no shame. Leave the seat clean.

---

## 15. The quick card

Print it. Keep it near.

**P0: act in 1 hour**
- Minor at risk. Sasaeng info (flight, hotel, address). Threat. Self-harm.
- First: Claim. Then: Hide (not for self-harm). Stop contact (Mute or Ban). Escalate. Tell the mod room.
- Never contact the person outside the platform. Never copy the content. The owner reports to authorities (PHAROS in France).
- Self-harm: no sanction. Escalate. Kind, calm.

**The ladder**
Warn, then Mute 24 hours, then Mute 7 days, then Space ban 30 days.
Serious harm (R3 information, R4, threats, targeting a minor): Hide and ban at once. Owner told.
Probation: Warn, Mute 1 or 24 hours, Hide. Everything else: Escalate.

**Who can do what**
- Warn, Mute up to 24 hours, Hide, Approve, Dismiss, Lock a post, Escalate: everyone, probation included.
- Mute 7 days, Ban 7 or 30 days, Pin, Move, Block a GIF: moderator and above.
- Ban permanent: space admin and above.
- Community-wide mute or ban: global admin and above. Platform ban: the owner.

**The reason**
- "Your message ..." One or two sentences. No rumour, no address, no reporter, no guess about age.
- Read the preview. Hide has 10 seconds of Undo.

**Items**
- Held: the author sees it, nobody else. Approve it if it is fine. Hide if it breaks a rule.
- Flag: published, in the queue. Care: published, author got a help card.
- Dismiss is a real decision. Escalate is a real action.

**Times (08:00 to 24:00 CET)**
P0 1 hour. P1 12 hours. P2 24 hours. P3 72 hours. Appeals 7 days. Escalations: answer within 24 hours.

**Never**
- Never act in your own dispute. Recuse.
- Never reveal a reporter.
- Never ask or guess an age.
- Never contact a fan outside the platform.
- Never keep the sheet open on a screen others can see.

**Appeals**
Someone else decides. Fan has 6 months. 7 days for us. A reversal is not a failure.

**Two-step sign-in**
Banner "Turn on two-step sign-in": install an authenticator app, scan, type the code. Lost phone: tell the owner.

**Away**
30 days of nothing: away. 60 days: the seat reopens with thanks.
