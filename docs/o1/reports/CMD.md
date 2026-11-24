# CMD report, step S1 (COMMUNITY-1, lane D)

## Built

- `apps/quiz/src/lib/community/filters/`: types, normalise, proximity, contact, links, spam, lyrics, defaults, messages, engine, index.
- `apps/quiz/src/lib/community/{permissions,tiers,limits}.ts` with tests.
- `apps/quiz/src/lib/verse/banned-match.ts`: one word changed (`export` on `wordMatches`), so the filter reuses its rules.

Import the engine from `@/lib/community/filters` (index.ts). Names are frozen; add, never rename.

## API

- `filterText(text, ctx: FilterContext): FilterResult` (chat, event, board, comment, mod, gif_alt)
- `filterGifQuery(q, ctx: GifFilterContext): FilterResult`
- `filterGifMeta({ title, tags, alt }, ctx: GifFilterContext): FilterResult`
- `FilterResult`: `verdict` (pass|block|hold|flag|care), `category`, `rule` (R1 R2 R3 R4 R6 R7 R9 or null), `priority` (P0..P3 or null), `spans` (UTF-16 offsets of the original text, role term|name|pattern), `term`, `reason`, `message` (the board text), `repeat` ({hits, hours, priority} for contact and spam), `care` (true whenever a self-harm term fired), `hits` (every category, winner first).
- `FilterContext`: site, channel (chat|event|board|comment|mod|gif_alt), tier (new|member|trusted|staff), terms (`FilterTermSet`: abuse = verse_banned_terms, rows = cm_filter_terms), names (string[] or `compileNames()`), titles?, nearbyText?, linkAllow? (domains or {domain, site}; base list when omitted), recentKeys? (`duplicateKey()` of the last 60 s).
- Helpers: `buildTermSet(abuse, rows = DEFAULT_FILTER_ROWS)`, `compileNames`, `duplicateKey`, `countMentions`, `BASE_LINK_ALLOW`, `FILTER_MESSAGES`, `CARE_CARD`, `PROTECTED_TITLES`.
- Permissions: `can(role, action, ctx?) -> Decision {allowed, code, limit, max, per, note, reason}`, `canDo`, `MATRIX`, `ROLES`, `ACTIONS`, `resolveRole(facts)`, `canDecideAppeal`, `lockdownCapMinutes`.
- Action names: read_board read_chat join_space send_message mention post_link share_card react write_post create_poll comment edit_own delete_own report vote_space apply_moderator block_user post_gif see_queue hide_restore approve_held warn mute_short mute_7d ban_temp ban_permanent community_sanction platform_ban post_tools move_post pin slow_temp slow_permanent lockdown feature_post manage_rooms edit_space_texts appoint_moderators appoint_space_admins appoint_global_admins manage_space read_audit decide_appeal edit_filters see_reporters act_on_staff block_gif unblock_gif.
- Roles: owner global_admin space_admin moderator probation trusted member new_member signed_in guest muted banned under15 team.
- `tiers.ts`: `tierOf`, `isNewMember`, `isTrusted`, `tierOfRole`, `reportWeight`, `postNeedsHold`, `mayChatYet`, `isProbation`, `mayBecomeSpaceAdmin`.
- `limits.ts`: CHAT_RATE, MENTIONS_PER_MESSAGE, LINKS, REACTIONS_PER_MINUTE, POSTS_PER_DAY, COMMENT_RATE, REPORTS_PER_DAY, EDIT_WINDOW_MINUTES, DUPLICATE_WINDOW_SECONDS, SLOW_MODE_SECONDS, AUTO_SLOW_MODE, SIZES, POLLS, MODERATION, EARNING, GIF.

## Choices (no GAPS.md needed beyond these; copy to docs/o1/reports/CMD/GAPS.md in S2)

- The base link list has 8 domains (plan 9.2 and board S32 list 8; COMMON.md says 9).
- Lists have no hidden default: the route passes the term set it loaded; `DEFAULT_FILTER_ROWS` is the launch seed and the test fixture. A removed row stops firing.
- Mod room: abuse, sexual, private-life, sasaeng and spam are off (staff quote what they moderate); contact, links and care stay on.
- Spam block messages (not on a board): "This looks like spam. Edit it and try again. Nothing was sent.", "You already sent that a moment ago. Try something new.", "You can mention up to N people in one message."
- GIF search: sexual_idol words apply without a name (nsfw alone is caught), except lemon, thirst, thirsty.
- Runs of 10+ identical characters ignore Hangul (ㅋㅋㅋㅋ is ordinary).
- Staff are filtered like everyone (no hold exemption).
- Priorities when stored: abuse P1, sexual P1, private_life P2, sasaeng P0, contact P1, self_harm P0, lyrics P3, spam P2. A block stores nothing: `priority` null, and `repeat` carries the 3-in-24-h P1 (contact) and the repeat P2 (spam) for the RPC to count.
- Edits to `@/lib/verse/banned-match.ts`: export only.

## Gates (real output)

- `npx tsc --noEmit --incremental false`: no output (clean).
- engine.test.ts 110, permissions.test.ts 695 (every cell of 6.2 plus the GIF rows), limits.test.ts 8, tiers.test.ts 8, banned-match.test.ts 60: all passed (881 in the first four plus banned-match run together).
- Dash scan (`git diff origin/main` and COMMON.md): prints nothing.

## For lanes A, B, C

- A: mirror CHAT_RATE, COMMENT_RATE, MENTIONS_PER_MESSAGE, POSTS_PER_DAY, REPORTS_PER_DAY, GIF.*, SLOW_MODE_SECONDS, AUTO_SLOW_MODE and MODERATION.* in SQL; `cm_filter_hits.channel_kind` takes the FilterChannelKind words plus gif_search and gif_meta; `p_hold` = `result.category`; priorities as above.
- B and C: the route calls `filterText`, then maps: block = 422 with `message` and the spans (the composer keeps the text), hold = store hidden with `p_hold`, flag = publish and queue, care = publish and show `CARE_CARD`; also when `care` is true on a block or a hold. A fan's own text is never changed. Use `can(role, action, ctx)` after `resolveRole`.
- Not done (S2): the 60-sentence suite, GIF suite of 40, the rest of the lane.
