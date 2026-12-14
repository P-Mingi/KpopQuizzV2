# PR text blocks for the owner (COMMUNITY-1, lane D)

**Every block below is DRAFT for the owner's approval.** Paste a block only after you approved it (clicks K-07 and K-G6). The
dates marked `[launch date]` are filled by you on the day the community opens. Nothing here changes a page by itself.

How to use: (a) goes into `apps/quiz/src/app/(site)/terms/page.tsx`, (b) into `apps/quiz/src/app/(site)/privacy/page.tsx`,
(c) into the rules page, (d) into the PR description, (e) is your checklist.

## What to replace in the existing pages

Three sentences in today's pages clash with the community. Replace them when you paste (a) and (b).

| Page | Today's text | Why it clashes | Use |
|---|---|---|---|
| Terms, section 7 Moderation | "Moderation decisions are final." | Every restriction can be appealed for 6 months | the sentence in block (a), section 12.4 |
| Terms, section 2 Your account | "You must be at least 15 years old to use KpopQuiz. If you are under 18, you confirm you have parental or guardian consent." | The owner kept the quiz play age (decision O-1). The community is 15 and over | keep, and let block (a) say the community age. To confirm with you |
| Privacy, section 6 Data retention | "We delete accounts by hand ... within 30 days" | The passport deletion has a 7-day cancel window and the community content is tombstoned (block b, section 5) | the retention table in block (b) |
| Privacy, section 7 Children's privacy | "not directed at children under 15" | The community is 15 and over; 13 and 14 are locked out of the community only | the paragraph in block (b), section 7 |

---

## (a) TERMS: the community section (DRAFT)

Paste as a new numbered section after "Moderation", and renumber the sections below it. Last updated line: `[launch date]`.

> ### 12. The community
>
> **12.1 Who can join.** The community (spaces, chats and boards on kpopquiz.org, OtakuQuiz and bunnyverse.org) is for fans 15
> and over. When you first join we ask for your month and year of birth, once. You cannot change it later. If you are under 15
> you can keep playing quizzes, but you cannot join the community. If you tell us you are under 13, your account goes into our
> deletion process, and you can cancel it within 7 days. You need a confirmed email and you must accept the community rules.
>
> **12.2 The rules.** The community rules are on the page `/community/rules`. You accept them when you join and again when they
> change. Short version: be kind, no private life of idols, no locations or schedules, nothing sexual about real people,
> no fan wars, keep chats on Bunnyverse, share only what is yours to share, tag spoilers, no spam, respect the moderators' calls.
> Each space can add up to 3 rules of its own.
>
> **12.3 What you write.** You keep the rights to what you write. By posting, you give us a worldwide, non-exclusive,
> royalty-free licence to show it in the community, to our moderators and to the people you share it with, for as long as it
> stays published. You must have the right to share it. You cannot upload images or files. GIFs can be added only from the GIF
> button, and links only from our allowed list. There are no private messages.
>
> **12.4 Moderation.** Our moderators are volunteer fans, 18 or older, trained and checked by the owner. We also use an
> automatic filter and a report button. We may hide or remove content, hold a post for review, warn you, mute you, or ban you from
> a space or from the community. Usually the steps are: a warning, then a 24-hour mute, a 7-day mute, a 30-day space ban.
> Serious harm (sharing where an idol is, anything sexual involving a minor, threats, targeting a minor) means removal and a
> ban at once. We can also act on the law.
>
> **12.5 Our reasons, and your appeal.** Every time we hide your content or restrict your account, you get a notice that says
> what we did, why (the rule), the facts, how we decided, what we removed (only you can see it), and your options. You can
> appeal within 6 months. Another moderator, not the one who decided, answers within 7 days. If we were wrong, we undo it. You can
> also go to court in your country.
>
> **12.6 Reporting.** You can report any message, post, comment or profile. Anyone, signed in or not, can also tell us about
> illegal content with the form at `/community/report`. We look at every report. We never show the reported fan who reported
> them.
>
> **12.7 Danger and the law.** If we see a threat to life or safety, or a minor at risk, we may keep the evidence and tell the
> authorities. We follow the law for notices about illegal content and about copyright.
>
> **12.8 Our right to change the community.** We can open, rest or close a space, and we can change the rules. Closing a space
> does not delete your account. If the rules change, we ask you to accept them again.
>
> **12.9 Contact.** `hello@kpopquiz.org` or the contact page.

Also replace, in section 7 Moderation (existing): "Moderation decisions are final." with
"Decisions about content in the community can be appealed (see section 12.5)." Review "to confirm" with counsel: the licence line
(12.3) and the legal-process line (12.7).

---

## (b) PRIVACY: additions (DRAFT)

Paste as new section "12. The community", and update section 6 (retention) and section 7 (children). Last updated:
`[launch date]`. Controller and contact stay as in the existing page ("Who is responsible").

> ### 12. The community
>
> **12.1 What we collect when you use the community.**
> - What you write: chat messages, posts, comments, poll votes, hearts and reactions, the GIF you choose (its provider id, size
>   and description, never a media address).
> - Your month and year of birth. We store only the month and year, and an age band computed from it. It is private: no fan and no
>   moderator ever sees it. It is kept while your account exists and deleted with it.
> - Your membership: the spaces you joined, the rules version you accepted and when, your alert choices, your blocks and mutes.
> - Reports you send, and the outcome.
> - Moderation records about you: notices, sanctions, appeals and the log entries of staff actions on your content. The log
>   records who acted, which rule, the reason shown to you, and whether the filter or a person decided.
> - Filter hits: when our filter refuses a message, we record who, which category and when. We never record the words.
>
> **12.2 Why we use it.** To run the community, to apply the rules, to protect minors, to answer reports and appeals, and to follow
> the law. `[Lawful bases: to confirm with counsel]`
>
> **12.3 Who can see it.** Chat is for members of a space. Posts and comments can be read by anyone. A fan's profile card shows
> the handle and level; a fan aged 15 to 17 has no bio and no links on it. Our moderators are volunteers aged 18 or over who use
> two-step sign-in. They see content, reports and the history of a fan in the space. They never see your age or birth date, or
> your email. Posts are not shown by search engines unless an adult author opts in and a moderator features the post.
>
> **12.4 GIFs.** (Text approved with the plan, section 17.10.) When you search for a GIF, our server sends your search words to our
> GIF provider, KLIPY, without your name, account or IP address. GIFs are loaded through our own servers, so KLIPY does not see
> who is watching. We do not store your search words.
>
> **12.5 How long we keep it.**
>
> | Data | How long | Then |
> |---|---|---|
> | Chat messages | 12 months rolling (pinned ones while pinned) | deleted by the daily purge |
> | Text you delete yourself | wiped at once (an empty line stays to keep the thread in order) | removed with the 12-month purge |
> | Text a moderator hid | 6 months (your appeal window) | text wiped, an empty line stays |
> | Message edit history | 30 days | deleted |
> | Posts and comments | until you delete them or your account is deleted | |
> | Reports with a copy of the content | 12 months after the report is closed. Serious safety reports under legal hold: until released | the copy is wiped, counts kept |
> | Moderation log | 24 months | deleted |
> | Sanctions | while active, then 24 months | deleted |
> | Appeals | 24 months | deleted |
> | Filter hits (no text) | 30 days | deleted |
> | GIF data we keep (provider id, size, title, tags; no personal data) | unused ones 7 days after we fetched them; sent ones while blocked or still shown | deleted |
> | GIF search limits (your account, counts) | 1 day | deleted |
> | Blocked GIFs and words | while blocked, then 24 months after we lift it | deleted |
> | Month and year of birth, age band | while your account exists | deleted with it |
> | Votes for a new space | until the space opens plus 90 days, or 12 months | deleted |
> | Applications to moderate | declined: 6 months; accepted: while you serve plus 12 months | deleted |
>
> **12.6 Reports and legal hold.** When someone reports a message, post or comment, we keep a copy of it with the report, so a
> moderator can judge it even if it is edited or deleted. If a report concerns a threat to someone's life or safety or a minor
> at risk, we may keep that copy longer, and we may pass it to the authorities (in France, PHAROS) as the law asks.
>
> **12.7 Children.** The community is for fans 15 and over. We ask for your month and year of birth once. We do not check it
> with a document. If you tell us you are under 13, we start deletion of your account, and you can cancel within 7 days. Fans
> aged 13 and 14 can keep playing quizzes but the community is closed to them until their 15th birthday month. Fans 15 to 17 have
> no bio and no links on their card, their posts are never shown by search engines, and the weekly email is off until they turn
> it on. There are no direct messages.
>
> **12.8 Your rights and appeals.** You can ask to see, correct or delete your data (see "Your rights" above). If you delete your
> account, your messages and comments become "deleted fan", your posts are deleted unless you asked us to keep them, and your
> other community data is deleted. You can appeal any moderation decision for 6 months (see the Terms). If you think we handled
> your data wrongly, you can also complain to your data protection authority (in France, the CNIL).
>
> **12.9 Contact.** `hello@kpopquiz.org`.

Edits to existing sections of the privacy page:

- Section 6 (Data retention): replace the sentence about hand-made account deletion within 30 days with: "You can delete your
  account from your settings; there is a 7-day period in which you can cancel. Community data follows the table in section 12."
  `[to confirm: the real deletion flow and delay]`
- Section 7 (Children's privacy): replace with the text of 12.7.
- Section 4 (Third-party services): add "GIF search: KLIPY, see 12.4." and
  `[to confirm after K-G2: where KLIPY processes data and its data processing terms]`.

---

## (c) The R7 text and the "How we enforce" paragraph (DRAFT)

For the rules page (`/community/rules`), the onboarding step and the notices. These are the exact strings in the code
(`apps/quiz/src/lib/community/rules-text.ts`).

**R7 (plan 17.9, replaces the older R7):**

> **R7 Only share what is yours to share.** No lyrics, no leaks, no pirated links, no images or files. GIFs only from the GIF
> button. Links only from the allowed list.

R2 and R4 apply to GIFs as to words. The "How we enforce" paragraph is unchanged by the GIF decision.

**How we enforce (shown under the ten rules):**

> A first minor slip gets a warning; then a 24-hour mute, a 7-day mute, a 30-day space ban. Serious harm (R3 information, R4,
> threats, targeting a minor) means removal and a ban at once, and the owner is told. Every decision comes with the rule and the
> reason, and every decision can be appealed for 6 months.

The other nine rules stay as in `rules-text.ts` (R1, R2, R3, R4, R5, R6, R8, R9, R10). The page also ends with the monthly
transparency block (complete months only).

---

## (d) What changed for fans (DRAFT)

For the PR description and, if you want, the in-app announcement.

> **What changed for fans**
>
> - New: the community. Fan spaces for K-pop Lounge, BTS and Stray Kids on kpopquiz.org, and an Anime Lounge on OtakuQuiz. Each
>   space has a Posts board and a live chat.
> - 15 and over. You tell us your month and year of birth once, when you join. Under 15 can keep playing quizzes.
> - Ten short rules, the same on all three sites. You accept them when you join.
> - Report anything with the Report button. Anyone can also report illegal content at `/community/report`.
> - If a moderator hides your content or restricts your account, you get a notice that says what we did, why, and how to appeal.
>   You can appeal for 6 months and someone else decides within 7 days.
> - GIFs from the GIF button, loaded through our own servers. No uploads, no private messages.
> - A held message waits for a moderator. Only you can see it until then.
> - Your age is private. Nobody sees it, not even moderators.
> - Moderators are volunteer fans, 18 and over. They use two-step sign-in.
> - Moderator decisions are no longer "final": they can be appealed.
>
> Everything stays off until the owner turns it on.

---

## (e) The owner clicks that concern lane D (DRAFT)

Plain steps. The wording of the Vercel and console screens may differ a little from what is described. The steps are the same.

### K-06: read and sign the UK risk assessment (before S6)

1. Open `docs/community/RISK-ASSESSMENT.md`.
2. Read sections 2 to 7. Change a rating if you disagree.
3. Go to section 12 (gaps found while drafting). Tick or answer each of the 17 points. Write your answer next to it.
4. Section 14: write the date and the next review date, and sign by writing your handle.
5. Change the first line "DRAFT" to "SIGNED on {date}". Commit it in the PR, or keep a signed copy, your choice.
6. Done when: every point is ticked or answered and section 14 is filled.

### K-07: approve the terms, the privacy additions and the rules page (before S6)

1. Read block (a) of this file. Edit words you do not like. Check section 12.3 (licence) and 12.7 (legal process) with counsel.
2. Read block (b). Check the retention table against plan 9.9 and 17.12. Fill the `[to confirm]` marks: lawful bases, the
   deletion flow, the GIF provider processing line.
3. Read the existing sentences listed in "What to replace" and decide.
4. Read block (c) and the page `/community/rules` on the preview.
5. Say "approved" in the PR. The terms and privacy pages are updated in the PR, with `[launch date]`.
6. Done when: all `[to confirm]` and `[launch date]` marks are gone.

### K-G6: approve the GIF privacy paragraph and R7 (with K-07, before S6)

1. Read block (b) section 12.4 and block (c) R7.
2. Check that K-G2 is answered: KLIPY must say yes to server-side calls and media proxying. A "no" to proxying means no GIFs.
3. Say "approved" in the PR. The GIFs flag `NET_COMMUNITY_GIFS` stays off until K-G7.

### K-08: recruit the moderators (before S6)

1. Approve the in-app announcement to the top 100 quiz players of the last 30 days. It goes in the bell, not by email.
2. Post in the Kpop Quiz Discord server: who we look for (18 plus, 2 hours a week), the link to apply.
3. Applications arrive at `/community/apply`. Open `/admin/community`, tab Roles, Applications.
4. For each applicant: check 18 plus, account 30 days, 20 quiz plays or 1 published quiz, no sanction in 90 days (the console
   shows it). Interview for 20 minutes on Discord, text or voice. Decide within 7 days. A declined person gets a kind message and
   can apply again after 90 days.
5. Give each accepted person the handbook (`docs/community/MOD-HANDBOOK.md`) and ask them to try the five scenarios.
6. Appoint them in the console. They start on probation for 30 days.
7. Done when: each space you open has 2 appointed, trained moderators besides you.

### K-09: check two-step sign-in (at S6)

1. Open `/admin/community`, tab Roles.
2. Each moderator shows a two-step column. It must be on for everyone.
3. Anyone without it: ask them to press "Turn on two-step sign-in" and follow handbook section 12. Until then they only read.
4. Done when: every appointed staff member shows two-step on.

### K-11: one rate-limit rule on the community routes (at S6)

For each of the three Vercel projects (kpopquiz, otakuquiz, fandomverse):

1. Open the project in Vercel, then Firewall.
2. Add a rule. Name: "community api rate limit".
3. Condition: request path starts with `/api/community/`.
4. Action: rate limit, key by IP, about 120 requests per minute (the plan's example), then deny with a 429 answer.
5. Save and publish the change.
6. Done when: the rule is live on all three projects. Add the GIF media rule next to it (K-G5: path starts with
   `/api/community/gifs/m/`, 600 requests per minute per IP).

### K-14: the weekly ritual (from S7)

Pick a day. Takes under an hour.

1. Open `/admin/community`.
2. Unlock queue: spaces whose four gates are green. Open one only if 2 trained moderators are ready.
3. Rest proposals: a space that was quiet for 2 windows of 28 days. Accept or wait.
4. Appeals: any older than 7 days. Decide it yourself or reassign.
5. Escalations: read each one. P0: act at once (report to PHAROS where the law asks, set legal hold, decide on a community ban).
6. Moderators on probation: read their actions in the audit log.
7. Once a month: reversal rates (above 20 percent, talk to the moderator), and the transparency block.
8. Done when: nothing is older than its target.
