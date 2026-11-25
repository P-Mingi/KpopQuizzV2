## COMMUNITY-1 fidelity review (train `o1/cm`, HEAD 1162143)

**Verdict: not ready.** Ten differences are major. Five are breakages you see straight away: every Lounge overview returns a 404, the phone chat composer is hidden behind the tab bar, the notification bell shows raw type codes, the hub's "Your spaces" is empty for members, and the staff tabs Members, Log, Settings and Stats return a 500 error.

**How I ran it:**
- **Kpop:** the harness build, with the harness flags plus `NET_COMMUNITY_INDEXING=1`, served on :3021 against o1-scratch.
- **Anime and hub:** the same flags plus `NET_INDEXING=1` and `NET_LAUNCH_DATE=2026-11-24`, served on :3023 (never :3022). Without those two flags those sites serve `noindex` everywhere, so section 14 could not be judged.
- **Sessions:** from the harness sessions step.
- **No writes:** every non-GET call was stubbed in the browser. For S13 to S16 I edited the `/api/community/me` answer inside the browser only.
- **Checks:** 390 and 1440, light and dark, axe on every capture, keyboard runs on the sheets.
- **Clean-up:** I stopped only my own servers (PIDs 96212/96269, 52137/52202, 73408/73460) and removed `.next`. `git status` is clean.

**Not testable on o1-scratch data:**
- Hundreds of load-test messages bury the seed messages, so the pinned message falls outside the loaded window.
- No featured post exists, and every post is under 7 days old.
- No published kpop quiz, so the quiz results screen cannot be reached.
- The fixtures have 0 plays, so the S24 form state cannot be reached.
- No active sanction on any fixture, so S22 is checked from the code only.
- Every GIF on scratch is blocked, so a playing GIF could not be shown.

Paths below are relative to `/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1-cm/apps/quiz/`. Captures (screenshots, text, axe JSON) are in `/private/tmp/claude-501/-Users-louis-IT/1c194dbf-f1c6-4918-a72e-85a0ed70b346/scratchpad/cmrev/`.

### Boards

L/D = light and dark. "ok" means both themes and both widths match with no overflow.

| Board | Route or component | Verdict | L/D · 390/1440 | Axe and keyboard | Summary |
|---|---|---|---|---|---|
| S01 | bunnyverse.org/community, `hub-home-page.tsx` | major | ok | only site-chrome contrast | A signed-in member sees "Join a space to start" because the hub's `/me` returns no spaces. The "Coming next" request rows are missing. Event title is doubled. The passport jump text is exact (correction 9). The world switch works. |
| S02 | /community, `home-page.tsx` | major | ok | pass | The K-pop Lounge card "Open" leads to the 404. An aside replaces the left side column, so the "Report content" link is gone. Event reads "Quiz night in STAY space in Stray Kids" with no host. The resting card has no "Go to the K-pop Lounge". Guest, not-onboarded and floor states are exact. |
| S03 | /anime/community | major | ok | pass | "Join the Anime Lounge" and the Lounge card lead to the 404. No "Open the Lounge" or "#general" buttons. Headings are Inter, not M PLUS Rounded (that is site-wide). The episode night line and floors are exact. |
| S03b | /anime/community/lounge (+ /chat/general) | major | ok | chat: list (serious), link-in-text-block | The overview returns the 404 "This post is gone". The chat, polling, guest wall and not-joined wall are exact. The S06 chat issues also apply. |
| S04 | /community/{space}, `space-parts`, `space-overview` | minor | ok | pass | "Stray Kids" appears where the board says "STAY space": breadcrumb, sign-in title, "Leave Stray Kids". The header button reads "Join" instead of "Join STAY space". Resting copy is generic and its Lounge link 404s. The mute line prints "Rule 5." |
| S05 | /posts, `board.tsx` | minor | ok | pass | The "Posting in STAY space" side panel is missing. A guest's "Write a post" opens the write page (no H1) instead of the sign-in sheet. Search-none, sort and flair chips are exact. |
| S06 | /chat/general, `chat-room.tsx` | major | 390 differs (see summary) | list (serious) on all, link-in-text-block (serious) at 1440, two H1 | At 390 the composer sits under the fixed tab bar and the room is not full screen. The pin bar shows "Pinned:" with no text. The history-error state also shows "No messages yet". At 1440 the frame runs edge to edge and the composer falls below the 900 px fold. |
| S07 | chat menus | minor | ok | menus focusable | The reaction picker, own/other/staff menus and the @ mention menu are exact. The staff menu has no sub-notes and adds "Spoiler". Edit and Delete could not be reached on this data. |
| S08 | composer | minor | ok | composer, GIF, Send, Rules all reachable with a focus ring | Offline + Retry is exact. Refusal texts are exact in code. The server's mention-limit text differs from the board. The pending row has 2.51 contrast. |
| S09 | /p/{id}-{slug}, `post-view.tsx` | minor | ok | pass | No cover is drawn. The staff menu offers only Pin and "Mod tools". Byline reads "Stray Kids · Blog". The gone page shows "404" and "Back to Community". Held, guest and 0-comment states are exact. |
| S10 | anime spoiler post | minor | ok | pill contrast 4.38 (light) | Reveal and "Set where you are" work. When the arc is unknown it shows a generic "This post has spoilers." The arc sheet does not name the series. |
| S11 | /write, `post-editor.tsx` | minor | ok | **critical**: aria-pressed on role=radio; serious: Tiptap aria-label | No Space select. Single column instead of two. The photo library is empty. The toolbar and the poll-lock line match. |
| S12 / S17 | guest join, chat walls | minor | ok | sheet: focus trapped, Esc returns to Join (pass) | Titles say "Stray Kids". The desktop guest wall has no rooms pane. The not-joined wall is exact. |
| S13 to S16 | /community/welcome | minor | ok | **critical**: switches have no accessible name | Rules, updated rules, age, confirm, the under-15 and under-13 locks and the guest screen are exact (corrections 4, 5, 6). Step 3 has no level chip. Step 4 reads "Because you play STAY space quizzes:" and "Joining Stray Kids". |
| S18 | profile card | major | n/a | n/a | Tapping a name or avatar in chat does nothing. The card only opens on posts and comments. |
| S19 | bell, /notifications | major | ok | pass | Items read "cm_mod" and "cm_appeal". No Community filter, no item menu. |
| S20 | report sheet | minor | ok | focus trapped; Close is last in tab order | The 13 reasons, the 500-character details and the anonymity line are exact. The "@author in #general · time" line and the redacted bar are missing. |
| S21 | /community/notices/{id} | minor | ok | pass | Every section is exact. A one-day-old notice says the content "was wiped after the appeal window". |
| S22 | sanction states | minor | code only | n/a | Lane D's banner text is exact. The chat banner loses the rule line, and the space banner prints "Rule 5." |
| S23 | /community/requests (3 sites) | minor | ok | pass | No "Search a group" field and no full group list. No "You have N votes left" line. The hub and anime rows are fine. |
| S24 | /community/apply | match | ok | pass | The not-eligible (plays) state is exact. The form state could not be reached on this data. |
| S25 | /mod (queue) | minor | ok | pass | Queue, filters, SLA chips and the detail panel are exact. The header reads "@ · Mod" with no handle. The Members tab returns 500. |
| S26 | action sheet | minor | ok | focus starts on Close; Esc does not return focus to Act | Chips, sanction note, preview, disabled Confirm and Escalate are exact. No content bar. |
| S27 | /mod/settings | major | n/a | n/a | Returns 500. Code review only: the six sub-tabs exist. |
| S28 | /mod/log | major | n/a | n/a | Returns 500. |
| S29 | /admin/community | minor | 1440 ok; 390 overflows (board is desktop only) | accent buttons contrast 3.77 light, 3.05 dark | Table and wizard texts are exact. Rest proposals also appear here. |
| S30 | roles | minor | 390 overflows by 284 px | contrast | One probation banner per staff and space pair (8 here). |
| S31 | unlock queue | minor | ok | contrast | Every row shows "Plays: 0" (no 90-day plays source yet; lane D's gap), so nothing can ever be Ready. Copy is exact. |
| S32 | filters, escalations, appeals, stats | minor | 390 overflows by 634 px | contrast | Tabs are present. Several KPIs read "Not measured yet". GIFs is a top-level tab, not under Filters. The link list has 8 domains (FREEZE ruling 2). |
| S33 | events | major | ok | n/a | The S33 EventEditor is never mounted (only S27's "Create event room" exists). Card titles are doubled. No "Read the room" on ended events, no cancel line. |
| S34 | cold start | minor | ok | pass | Resting, empty board, search-none and floors are exact. The quiet chat has no "Start something." line or prompt chips. The Lounge's empty board returns 404. |
| S35 | entry points | minor | ok | pass | The hub card reads "Stray Kids / New space · Open". The results screen and the Burrow line are checked from the code only. |
| S36 | /settings#community | minor | ok | **critical**: switches have no accessible name | "Rules accepted." and "Age declared." have no dates. The GIF switch sub-text differs from the board. |
| S37 | /community/report (3 sites) | match | ok | pass | Form, validation, rule picker and the illegal path are exact. |
| S38 | /community/rules (3 sites) | match | ok | rule chips contrast 4.43 (light) | Text is exact; R7's extra GIF sentence is an owner decision, not a COMMON.md correction. "All spaces" where the board says "Every space". Handles repeat once per space. |
| S39 | GIF picker | match | ok | focus goes to search, chips reachable, Esc returns to the GIF button (pass) | Chips, Trending, count and attribution are exact. |
| S40 | GIFs in use | minor | ok | pass | The "GIF removed" tombstone is exact. Settings sub-text differs. The console GIFs tab is placed differently. The playing state could not be shown on this data. |
| flow-community | steps 1 to 11 | major | ok | n/a | Step 1 hub "Your spaces"; steps 3 and 4 naming; step 9 composer hidden on the phone. Corrections 4, 7 and 9 are applied. |
| flow-moderation | report to log | major | ok | n/a | The notice step's bell shows "cm_mod". The log step returns 500. The mute banner has no rule. |

### Section 14 checklist

The rules pages were checked live with `NET_COMMUNITY_INDEXING` on. No featured eligible post exists on scratch, so that column is from the code only.

| Item | /community/rules kpop | /anime/community/rules | hub /community/rules | Featured eligible post (code only) |
|---|---|---|---|---|
| Title ≤ 60 with suffix | PASS, 26 | PASS, 27 | PASS, 28 | **FAIL**: `seoTitle` cuts at 60 before " \| KpopQuiz" is added. The seed title already renders 63 characters. |
| Description 120 to 160 | PASS, 132 | PASS, 133 | PASS, 134 | PASS when the summary is ≥ 120 characters, otherwise it falls back to the site default |
| One H1 | PASS | PASS | PASS | PASS |
| Answer block 40 to 60 words | **FAIL**: lead is 29 words | **FAIL**: 29 | **FAIL**: 29 | PASS: the 40 to 60 word summary is rendered first |
| JSON-LD parses and matches | PASS (Organization, SiteNavigationElement); no page-level node | PASS (Organization only) | PASS (Organization only) | PASS: DiscussionForumPosting / BlogPosting, real counts, no image |
| Canonical | PASS | PASS | PASS | PASS (self, seen on post 54007) |
| Robots | PASS, index, follow | PASS (needs `NET_INDEXING=1`) | PASS (same) | PASS: 54007 is `noindex, follow`; eligible posts get `index, follow` in code |
| Sitemap rows | PASS (sitemap.xml) | PASS (/anime/sitemap.xml) | PASS (sitemap-hub.xml) | PASS in `communitySitemapEntries`; 0 rows on scratch |
| Inbound links (3+) | PASS, 3 (/community, /stray-kids/about, /report; all noindex, follow) | PASS, 3 | **FAIL**, 2 | Space overview and group hub: PASS. Hub featured links: **FAIL**, they are relative |
| No dashes | PASS | PASS | PASS | PASS |

Also failing, outside the brief's list:
- **og:title:** on kpop the og:title is the site default, not the page title; on anime and hub there is none.
- **TARGETS.md:** has no community row.
- **Rules sitemap row:** listed only when the indexing flag is on, while the page says `index, follow` regardless.

### Differences, most visible first

1. **Every Lounge overview and sub-page returns 404.** This shows "404 This post is gone" for /community/lounge, /lounge/posts, /lounge/about and /lounge/write on kpop and anime (S02, S03, S03b, S04 resting link, S34, the chat "Overview" link).
   - **Where:** `src/app/(site)/community/[space]/[[...rest]]/page.tsx:26,41` and `src/app/sites/[site]/community/[space]/[[...rest]]/page.tsx:29,49`.
   - **Fix:** let `lounge` pass the reserved-slug check.

2. **Phone chat: the composer is hidden.** At 390x844 it sits at y 833 to 910, under the fixed tab bar (779 to 844). The site header and breadcrumb stay, so the room is not full screen (S06, S03b, flow step 9).
   - **Where:** `src/styles/community/chat.css:165` (`height: calc(100dvh - 64px)`).
   - **Fix:** size the room to the space left after the header, breadcrumb and tab bar, or hide the tab bar and breadcrumb in chat rooms.

3. **The bell shows "cm_mod" and "cm_appeal" as the notification text** (S19, flow-moderation).
   - **Where:** `/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1-cm/docs/pending-migrations/community/C01-core.sql:496-497` sets `title = p_type`. Read path: `src/app/api/notifications/route.ts:94`.
   - **Fix:** write the plan 8.9 text (`notificationTitle` in `src/lib/community/notification-text.ts`) as the title.

4. **Hub "Your spaces" is empty for a member** and shows "Join a space to start" (S01).
   - **Where:** `src/app/api/community/me/route.ts:13` asks `cm_viewer_state` for `hub` only; `src/components/community/cm/home/your-spaces.tsx:49` expects every site.
   - **Fix:** on the hub, read memberships of all sites.

5. **Staff tabs Members, Log, Settings and Stats return 500** ("isModTab is on the client"). The tab links lead to the error, so S27 and S28 cannot be reached (also flow-moderation).
   - **Where:** `src/components/community/cm/pages/mod-page.tsx:11,19,36` imports `isModTab` from the `'use client'` file `src/components/community/cm/mod/mod-space.tsx:22-30`.
   - **Fix:** move `MOD_TABS` and `isModTab` into a plain module.

6. **The profile card never opens from chat names or avatars** (S18).
   - **Where:** `src/components/community/cm/chat/chat-island.tsx:85-94` renders `ChatRoom` without `onAuthorClick`.
   - **Fix:** pass a handler that opens `ProfileCard`, as the post page does.

7. **The pin bar shows "Pinned:" with no text, and the details pane shows "..."** whenever the pinned message is older than the 50 loaded rows (S06).
   - **Where:** `src/components/community/cm/chat/small.tsx:43-44`, `src/components/community/cm/chat/panes.tsx:59`.
   - **Fix:** load the pinned rows (text, author, date) together with the pins.

8. **The group name replaces the space label** in many places: "Sign in to join Stray Kids", "Leave Stray Kids", breadcrumbs, the guest chat wall, "Joining Stray Kids", the hub card, the post byline, "Write a post in Stray Kids". The header button reads "Join" instead of "Join STAY space" (S04, S05, S09, S11, S12/S17, S15, S35).
   - **Where:** `src/components/community/cm/space/space-parts.tsx:33,68`, `src/components/community/cm/pages/space-page.tsx:79,82,115`, `src/components/community/cm/pages/welcome-page.tsx:25`.
   - **Fix:** use `spaceLabel(space)`.

9. **The S33 event editor is never mounted.** Staff cannot schedule Office hours or a Quiz night with a Live code (S33).
   - **Where:** `src/components/community/cm/events/event-editor.tsx` is not imported anywhere.
   - **Fix:** mount it in the staff container.

10. **Event cards read "Quiz night in STAY space in Stray Kids"**, and the community homes show no host or kind (S01, S02, S33).
    - **Where:** `src/components/community/cm/events/event-card.tsx:54`; `src/components/community/cm/pages/home-page.tsx:120` passes no host.
    - **Fix:** drop the " in {spaceName}" suffix and pass the host and kind.

11. **Chat pages have two H1s (#general), an axe "list" violation and a link contrast issue** (S06, S03b).
    - **Where:** H1s at `src/components/community/cm/chat/chat-room.tsx:164-165`; the `div` inside `ol` at `src/components/community/cm/chat/message-list.tsx:116`; the "Rules" hint link is undistinguished.
    - **Fix:** keep one H1, make the wrapper an `li`, and underline the link.

12. **Switches have no accessible name** (axe critical) on S15 step 4 and S36, because the `aria-labelledby` ids contain spaces.
    - **Where:** `src/components/community/cm/onboarding/onboarding-flow.tsx:220`, `src/components/community/cm/people/settings-community.tsx:25-26`.
    - **Fix:** use slug ids.

13. **Write page: flair chips are role=radio but carry `aria-pressed`** (axe critical), and the Tiptap `div` has an `aria-label` with no role (S11).
    - **Where:** `src/components/community/cm/editor/post-editor.tsx:194,90`.
    - **Fix:** drop `aria-pressed` and give the editor `role="textbox"`.

14. **The gone page reads "404 ... Nothing else from the space was touched. Back to Community"** (board: 410, "Back to STAY space"). The same page appears for any unknown /community/{x} path (S09).
    - **Where:** `src/components/community/cm/pages/post-gone.tsx:13-16`, `src/app/(site)/community/[space]/[[...rest]]/not-found.tsx`.
    - **Fix:** answer 410 for removed posts, name the space, and use a plain 404 for unknown paths.

15. **Mute banners lose the rule.** The chat banner gets `rule: null`, and the space page prints "Rule 5." instead of "Rule R5: fan wars." (S22).
    - **Where:** `src/components/community/cm/chat/chat-room.tsx:157`, `src/components/community/cm/chat/chat-island.tsx:92`, `src/components/community/cm/space/sanction-banner.tsx:38`.
    - **Fix:** pass `sanction.rule` and use lane D's `sanctionBanner()` on the space page too.

16. **Onboarding step 4 reads "Because you play STAY space quizzes:" and step 3 has no level chip** (S15).
    - **Where:** `src/components/community/cm/pages/welcome-page.tsx:27`; the look step in `src/components/community/cm/onboarding/onboarding-flow.tsx`.
    - **Fix:** use the group name, and add the "Lv N · Title" chip.

17. **The staff header reads "@ · Mod"** with no handle (S25).
    - **Where:** `src/components/community/cm/pages/mod-page.tsx:35` passes `handle: ''`.
    - **Fix:** pass the viewer's username.

18. **The chat history-error state also shows "No messages yet"** (S06; the board says never).
    - **Where:** `src/components/community/cm/chat/small.tsx:31`.
    - **Fix:** hide the liveness line when the history failed.

19. **Post page: no cover, and the staff menu has only Pin plus a "Mod tools" link** (S09).
    - **Where:** `src/components/community/cm/post/post-view.tsx:54-74`, `src/components/community/cm/post/post-menu.tsx`.
    - **Fix:** draw the generated or credited cover, and add Hide, Lock, Feature, Move and Mark spoiler.

20. **Board page: no "Posting in STAY space" panel, and a guest's Write goes to an H1-less page** (S05).
    - **Where:** `src/components/community/cm/board/board.tsx`, `src/components/community/cm/editor/post-editor.tsx:169`.
    - **Fix:** add the panel, and open the sign-in sheet for guests.

21. **Requests page has no "Search a group", no full group list and no votes-left line** (S23).
    - **Where:** `src/components/community/cm/pages/requests-page.tsx:37`.
    - **Fix:** list every group with a search field and always print the votes-left line.

22. **Settings reads "Rules accepted." and "Age declared." without dates** (S36).
    - **Where:** `src/components/community/cm/people/settings-community.tsx:106,113`.
    - **Fix:** print the dates.

23. **Hub featured posts link relative to bunnyverse.org, so they would 404** (S01, code only).
    - **Where:** `src/components/community/cm/pages/hub-home-page.tsx:94`, `src/components/community/cm/board/post-card.tsx:18`.
    - **Fix:** use `crossHref` to the post's own site.

24. **The report sheet has no item context, and the action sheet's Esc leaves focus on the page** (S20, S26).
    - **Where:** `src/components/community/cm/mod/chat-mod-sheets.tsx`, `src/components/community/cm/mod/action-sheet.tsx`.
    - **Fix:** pass the author/where line, and return focus to Act on close.

25. **A one-day-old notice says the content "was wiped after the appeal window"** (S21).
    - **Where:** `src/components/community/cm/safety/notice-model.ts`.
    - **Fix:** use separate wording when there is no content (a warning) and when it has really expired.

26. **Contrast failures:** console accent buttons 3.77 (light) and 3.05 (dark); rules R-chips 4.43; anime spoiler pill 4.38; the chat pending row 2.51 (S29 to S32, S38, S10, S08).
    - **Where:** the console `bg-accent` buttons, `.cm-pill` (warn tone), `.cmc-wait`.
    - **Fix:** darken the tokens to AA.

27. **SEO:**
    - Post titles can exceed 60 characters with the suffix. **Where:** `src/lib/community/indexability.ts:86-92`. **Fix:** cut at 60 minus the suffix length.
    - The rules lead is 29 words. **Fix:** a 40 to 60 word lead.
    - og:title is missing or the site default. **Where:** `src/lib/community/seo/meta.ts:34-37`. **Fix:** set `openGraph` there.
    - The hub rules page has only 2 inbound links, and TARGETS.md has no community row.

28. **Smaller:**
    - Meta rows use spacing where the board uses " · ".
    - The resting copy is generic ("The talk goes on in the Lounge").
    - The quiet chat has no prompt chips.
    - The write page has no Space select and is one column.
    - The S40 GIF switch sub-text differs.
    - /notifications has no Community filter.
    - Anime headings are Inter, not M PLUS Rounded.
    - S30 repeats probation banners.
    - S31's Traffic gate is never measured.
    - The server's mention-limit text ("up to 3 people") differs from the board ("3 fans").

Not counted, because a correction or ruling changed them: the join line (correction 7), the jump text (correction 9), the "Joining" line at Done (correction 4, though the name is wrong), alerts saved with onboarding (correction 5), the updated-rules screen (correction 6), local times (correction 10), and the 8-domain link list (FREEZE ruling 2).