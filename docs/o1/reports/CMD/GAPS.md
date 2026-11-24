# CMD gaps (S1 and S2): one line each. Screen or section, what differs, what was built, why.

## Engine and server (lane agent)
- 9.2 links: the base list has 8 domains (plan 9.2 and board S32 list 8); COMMON.md's "9.2" was a section number. Ruling 2 of FREEZE.md confirms it.
- 9.2 lists: no hidden default. The route passes the term set it loaded (`loadFilterData`); `DEFAULT_FILTER_ROWS` is the launch seed and the test fixture. A removed row stops firing, as the S32 confirm says.
- 9.2 mod room: abuse, sexual, private-life, sasaeng and spam are off in the staff room (staff quote what they moderate); contact, links and care stay on.
- 9.2 spam messages are not on any board; mine: "This looks like spam. Edit it and try again. Nothing was sent.", "You already sent that a moment ago. Try something new.", "You can mention up to N people in one message."
- 9.2 runs of 10 identical characters ignore Hangul (ㅋㅋㅋㅋ is ordinary).
- 9.2 punctuated names that fold to 3 letters or fewer ("I.N") are not matched as names (they would match the word "in"); the console adds a longer alias.
- 9.2 "sibling and parent words near the group name" holds "My sister loves BTS too" for staff (plan rule, hold not block).
- 17.4 GIF search: sexual words apply without a name near them, except lemon, thirst, thirsty.
- 6.2 `post_tools` and `move_post` are two actions for the plan's "Y (no move)" probation cell.
- 6.2 `delete` and `age_hold` have no row in the plan matrix; the contract sets both at moderator (decision 12) and `contract-compare.test.ts` checks it.
- Zod is not in the repo (COMMON.md says it is): routes use `server/shape.ts`, a small strict validator.
- Public-notice and fan routes are thin wrappers of `server/handlers.ts` so the same code runs in the route tests.
- Heavy-case email: pointer to the notice page (`noticeLinkMail`) because `cm_my_notice` runs as the fan; full statement needs request D1.
- Undo-aware email: `bundleUndone` is a heuristic over the audit rows until request D2.
- Decision email to the notifier of the public form (art. 16): only the acknowledgement is sent; the decision needs request D4.
- GIFs tab: reads `cm_gif_blocks` and `cm_gif_media` with the service role (request D3).
- Escalation "Resolve" is a `report_dismiss` decision whose reason carries the outcome and note; a legal hold has no contract action (request to confirm with the owner; see RISK-ASSESSMENT section 12).
- Digest unsubscribe route added (`/api/community/digest/unsubscribe`), not in `CM_ROUTES` (request D7).
- Anime and hub pages: one file at the root of `app/sites/[site]/community/` (one path cannot have two files, like `/terms`), TWINS rows CM-1 to CM-4 and H-CM-1 to H-CM-4.
- Admin lock tests: counts 22 to 23 pages and 51 to 54 routes (owner rule: brief D.md S2).

## Screens (written by the helpers, checked by the lane agent; their own lines are in the sections U1 to U3 of docs/o1/requests/CMD.md)
- S20: the offline line, "See your reports" link to `/settings#community` (lane C), and the missing "paused" detail are mine; reasons and sent text are the board's.
- S21: the appeal card is in the HTML on desktop and a sheet on the phone, switched by CSS.
- S22: the board has no text for a community mute or an ended mute; plain sentences added.
- S24: answers start empty (the board shows prefilled ones); three of the five scenarios per applicant.
- S25 to S28 and S39 and S40 (staff): context paging and the reveal log need routes (U2 requests 2 and 3); Stats tab shows the floor sentence until `floors.ts` exists.
- S29 to S32: the Traffic gate reads "Plays: not connected yet" (no 90-day plays source in the repo), so no space shows Ready; KPIs that the stats route does not supply read "Not measured yet"; staff proposals strip is empty; the Sanctions tab has no board and follows the style of S30.
- S37: no reference number (the API does not return one).
- S38: one floor sentence ("Numbers appear after the first full month.") replaces the per-site sentences; who-moderates shows no handles until a public staff reader exists.
