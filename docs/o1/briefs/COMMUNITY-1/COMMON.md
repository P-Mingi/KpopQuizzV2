# COMMUNITY-1: rules for every lane (ORCH, 2026-11-24)

The owner validated the whole plan on 2026-11-24 and wants it built exactly, 100 %, in one train. No scope cut, no "later"
except what the plan itself places after S7. You build; you do not re-decide.

## Sources (read what your lane needs in full before writing code)

| What | Path |
|---|---|
| The lot prompt (owner, French) | `/Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/community/COMMUNITY-1-prompt.txt` |
| The plan | `docs/community/PLAN-community.md` once lane A has committed it (until then `Claude outputs/community/PLAN-community.md`) |
| Section 17, GIFs | `docs/community/PLAN-community-GIF.md` (until then `Claude outputs/community/PLAN-community-GIF.md`) |
| The contract (after S1) | `docs/community/CONTRACT.md`, `apps/quiz/src/lib/community/contract.types.ts`, `fake-store.ts` |
| The boards (the owner's prototype, one per screen, desktop 1440 and phone 390, numbered states, exact texts, callouts a, b, c, a build note) | `/Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/community/prototype/*.dc.html` (HTML: open or read them) |
| The same boards as plain text (visible text + the data block, styles stripped): faster to read | `/private/tmp/claude-501/-Users-louis-IT/1c194dbf-f1c6-4918-a72e-85a0ed70b346/scratchpad/boards-slim/*.txt` |
| The SEO rulebook (before touching any public page) | `.claude/skills/kpopquiz-seo/SKILL.md` |
| Repo laws | `CLAUDE.md`, `.claude/skills/verse-laws/SKILL.md` |

Reading rule: **the plan wins for rules, data and security; the board wins for layout, states and texts.** Write every gap
between plan and board, and every choice you had to make, in `docs/o1/reports/<LANE>/GAPS.md` (one line each: screen or
section, what differs, what you built, why).

## Owner decisions already taken (do not ask again)

- D-01 to D-30 (plan section 0) and D-31 to D-39 (section 17) validated, including the rewrite of R7 and of 8.1 (one GIF from
  the picker per message or comment, never an image upload).
- O-1: the community is 15+ everywhere (kpopquiz.org, OtakuQuiz, hub). The quiz play age does not change in this lot.
- O-2: a fan who declares under 13: community locked and the passport deletion started, with the existing 7-day cancel window
  and the clear notice of S16.
- O-3: launch set K-pop Lounge, BTS, Stray Kids (kpopquiz.org) and Anime Lounge (OtakuQuiz). Bunnyverse Lounge built but closed
  (`planned`). A fandom space never opens without 2 trained volunteers. Mingi (handle `mingi`) is owner everywhere.
- O-4: Realtime spend cap on (500 connections, alert at 350) until 2 weeks above 350 at peak.
- O-5: "Space" for a fandom space, "Lounge" for the global rooms; reactions Love, Haha, Shook, Crying, Fire, Cheer (6 drawn
  icons, never emoji).
- O-6: "Founding member" badge yes (LC02, earned by joining a space in its first 30 days, no XP). Weekly digest email after
  the first clean week (S8).

## Plan corrections found while drawing the boards (they override the plan)

1. RPC names: one internal function `cm_mod_apply` (not exposed), called by `cm_mod_act` and by the auto-hide of `cm_report`.
2. Grouped decisions: one decision can create several `cm_mod_actions` rows (Hide + Mute 24 h). `cm_mod_actions.bundle_id`.
   One notice per bundle listing each action; `cm_appeals` is unique on `bundle_id`, not on `action_id`.
3. Who decides an appeal: `cm_appeals.assigned_to`. The appeal goes to a staff member of the space other than the decider,
   with a power at least equal to the action (a probation moderator never decides a ban appeal); else the space admin, then the
   owner. 7 days (9.6), shown in the queue. A reversal on appeal is not "a disagreement between two staff" (6.6); it counts in
   the decider's reversal rate (S30).
4. Onboarding step 4: the space the fan clicked Join on is joined at Done (fixed line "Joining STAY space"); the other
   suggestions stay unticked by default.
5. The two alerts of step 4 ("Mentions and replies in the bell", "Weekly email digest") are saved by `/api/community/onboard`
   (payload fields), and later by the Settings section through a new `PATCH /api/community/me/prefs` (lane C).
6. New rules version for an onboarded fan: `POST /api/community/rules/accept` calling `cm_accept_rules` (lane C), screen S13
   "We updated the rules".
7. The system line "3 fans joined today" is not a stored message: `cm_history` adds it at read, one per room and per day, from
   `cm_members.joined_at`, only when the space's join notices are on (S27), at most 3 handles then "and N more", never a fan
   who blocked the reader, and only from 3 joins.
8. A reply to a comment follows the rule of a reply to a message: one `cm_reply` notification row and the `n` ping on
   `cm:u:{user}`.
9. Site jump text (S01, flow step 2): guest "Same passport on every Bunnyverse site."; signed-in fan "Same passport. You stay
   signed in."
10. Times: the UI shows the reader's local time ("until 24 Nov, 18:40"); the notice and the email add the UTC line; everything
    is stored as timestamptz.

## Flags (11.11 + 17.15), all off by default

`NET_COMMUNITY`, `NEXT_PUBLIC_NET_COMMUNITY`, `NET_COMMUNITY_CHAT`, `NET_COMMUNITY_EMAIL`, `NET_COMMUNITY_INDEXING`,
`NET_COMMUNITY_GIFS`, plus `NET_COMMUNITY_GIF_PROVIDER` (`klipy` or `fixture`; unset = GIFs off). Flags off: kpop and anime
`/community` render exactly today's page; the hub `/community` is a 404; every new `/api/community/*` route answers 404
(`/api/community/fans` unchanged); crons answer `disabled`. The code is inert without the SQL (readers fail closed, like
`isMissingTable` in v12). Both UX flags (`NEXT_PUBLIC_UX_V1`, `NEXT_PUBLIC_UX_V12`) stay required.

## Laws (all in force; a breach rejects the lane)

- RATCHET: never edit, weaken or delete an existing test, gate or proof to go green. A test changes only on an owner rule,
  named in the commit message. Never `--no-verify`.
- NO PLACEHOLDER: no stub to pass a gate, no fake implementation, no hardcoded "passing" result. If something truly cannot be
  done, write `docs/o1/reports/<LANE>/BLOCKED.md` and say so.
- No write to any production database, no production data read by any test. No connector, no `supabase`, `vercel` or `gh`
  CLI, no `git push`. ORCH alone pushes, opens the PR and runs anything on o1-dev (`scripts/o1/migrate-dev.sh`). No secret
  printed; never read the root `.env.local`; `apps/quiz/scripts/check-docs-secrets.mts` is never modified.
- No new npm dependency (TipTap v3, supabase-js, zod, vitest, Playwright, PGlite are already there).
- Visible text: no em dash (U+2014), no en dash (U+2013), no ellipsis character (U+2026), no emoji. Short plain sentences.
  The boards' exact texts are the copy.
- Numbers come from data with the floors of plan 13.3 (`lib/community/floors.ts`): under the floor the plan's sentence
  replaces the number, never a zero. Never an online or presence counter.
- The 9 Team accounts never join, like, reply, vote or react in a space (SQL `is_editorial()` and TS `isEditorialUser()`);
  they appear only in the existing labelled "From the Team" strip.
- No group logo: `SpaceInitials` (initials in the group colours). No idol or character picture except licensed photos with
  credit. KPop Demon Hunters: text only.
- Fixtures, tests, docs and screenshots: only the invented handles of plan 14.1 and `mingi`. No real handle, no email.
- No idol birth date anywhere.
- Rule 16: sister sites link only in context; never `NEXT_PUBLIC_NET_FOOTER` on kpopquiz.org.
- GIFs: no agent creates the KLIPY account, sees or handles a key; the fixture provider serves every test; the browser never
  loads a provider media (everything goes through `/api/community/gifs/m/`); no media URL from the client is ever stored.
- Twins rule 18: anime pages are twins of their kpop pages and import the shared components (no fork); new routes get rows
  in `docs/o1/contracts/TWINS.md` and `twins.json`.

## Git and ownership

- Work only in your lane worktree (`.claude/worktrees/o1-<lane>`, branch `o1/<lane>`). Commit often, small and green.
- Your agent id is `CMA`, `CMB`, `CMC` or `CMD`: set it with `git config --worktree o1.agent <ID>` (never the shared
  `.git/config`). The pre-commit guard checks each commit's paths against `docs/o1/OWNERSHIP.json`.
- Files owned elsewhere: commit them **alone** in a separate commit with the owner id set for that commit, then set your id
  back. `docs/o1/contracts/**` and `apps/quiz/src/lib/site/registry.ts`: `F0`. `apps/quiz/vercel.json`,
  `apps/quiz/next.config.ts`, `apps/quiz/src/middleware.ts`, `apps/quiz/src/lib/route-allowlist.ts`,
  `apps/quiz/playwright.config.ts`, `apps/quiz/package.json`: `ORCH`. Say in the commit subject which lane asked and why.
- Inside `apps/quiz/src/**` the four lanes split files by the table of plan 12.1 and 17.15 (your brief repeats your part).
  Never edit another lane's file: write the request in `docs/o1/requests/<LANE>.md` (what, why, the exact change) and tell
  ORCH in your report. ORCH relays.
- After S1, lanes B, C and D build against `fake-store.ts`. Never change the contract yourself: request it from lane A.

## Tools and environment

- `python3` is blocked by a hook: use `uv run python -I`. There is no `timeout` command.
- Builds: `scripts/o1/build-lock.sh run <label> -- scripts/o1/env.sh offline -- bash -c 'cd apps/quiz && npm run build'`
  with `NEXT_PUBLIC_SITE_ID` set to `kpop`, `anime` or `hub` and the UX flags on. Run a build only when your lane needs it
  (it is slow and the lock is shared).
- Typecheck: `cd apps/quiz && npx tsc --noEmit --incremental false`. Unit tests: `npx vitest run <paths>`.
- SQL tests run locally on PGlite (`apps/quiz/src/lib/dle/pglite-harness.ts` shows the pattern); ORCH applies the files on
  o1-dev in S3.
- Dash scan before every report: `git diff origin/main -- . | grep -nP '[\x{2013}\x{2014}\x{2026}]'` must print nothing.

## Report

When your step is done (or blocked), write `docs/o1/reports/<LANE>.md` (commit it) and answer ORCH with: the commits (SHA
and subject), what is built against the plan and the boards, the tests and gates you ran with their real output, the gaps
file, the requests you filed, and what is left. Never claim a gate you did not run.
