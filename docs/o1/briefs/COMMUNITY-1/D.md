# COMMUNITY-1 lane D (CMD): safety and admin

Read `docs/o1/briefs/COMMUNITY-1/COMMON.md` first. Worktree `.claude/worktrees/o1-cmd`, branch `o1/cmd`, agent id `CMD`.

## Your files (no other lane edits them)

`apps/quiz/src/lib/community/filters/**`, `permissions.ts`, `tiers.ts`, `limits.ts`, `unlock.ts`, `quiet.ts`,
`server/{notify,notices,email,session}.ts`, `components/community/cm/{mod,safety,staff}/**`,
`app/api/community/{reports,notice,notices,appeals,apply,mod}/**` (including `mod/gifs/block`), `app/(site)/admin/community/**`,
`app/api/admin/community/**` (including `gifs/**`), `app/api/cron/community-*/**`, the three cron rows of
`apps/quiz/vercel.json` (commit as ORCH), the `/community/rules` and `/community/report` pages on the three sites (kpop
`app/(site)/community/rules`, `report`, their anime twins and the hub copies: coordinate the routing with lane C, which owns
the `[space]/[[...rest]]` dispatcher and the community route map), `docs/community/MOD-HANDBOOK.md`,
`docs/community/RISK-ASSESSMENT.md` (draft for the owner), the terms and privacy paragraphs and the R7 text as PR text
(`docs/o1/reports/CMD/PR-TEXT.md`). GIF part (17.15): `filterGifQuery`, `filterGifMeta` and their suite, the 6.2 GIF rows,
the staff menu item and confirm sheet "Block this GIF everywhere", `/api/community/mod/gifs/block`, the statement of reasons
for `gif_block`, queue and context rendering of GIFs, the console GIFs tab and `/api/admin/community/gifs/*`, the purge lines
in `cm_daily` (request them from lane A: the SQL is A's), the privacy and R7 texts as PR text.

Boards: cm-s20 to cm-s22, cm-s24 to cm-s32, cm-s37, cm-s38, the moderation parts of cm-s39 and cm-s40, and
`flow-moderation.dc.html`. Apply corrections 2 and 3 in the UI (bundled decisions, one notice per bundle; the appeal's
assigned staff member and the 7-day timer in the queue).

## Step S1 (in parallel with lane A, before the freeze): what unblocks B and C

1. The filter engine signature first, then the engine itself: `lib/community/filters/engine.ts` (and `normalise.ts`
   reusing `lib/verse/banned-match.ts`, `proximity.ts`, `contact.ts`, `links.ts`, `lyrics.ts`): one entry point the write
   routes call, e.g. `filterText(text, ctx) -> { verdict: 'pass' | 'block' | 'hold' | 'flag' | 'care', category, rule,
   priority, spans, message }` with `ctx` = site, space entity names, tier, channel kind, link allowlist; plus
   `filterGifQuery(q, ctx)` and `filterGifMeta(item, ctx)`. Commit the types and the exported signatures early (a real,
   working minimal engine, not a stub: start with normalise, contact, links and the abuse list, then add categories) and tell
   ORCH the commit, so lane A can reference it in CONTRACT.md.
2. `permissions.ts`: the 6.2 matrix (participation and moderation tables, plus the GIF rows of 17.8) as data, `can(role,
   action, ctx)`, table-driven tests cell by cell; `tiers.ts`; `limits.ts` (6.3 + the GIF caps of 17.3; lane A mirrors these
   numbers in SQL and a test compares them).
3. Report S1 to ORCH (commits and the exported API).

## Step S2 (after the freeze, on the fake store)

The rest of the lane: the filter suite of 60+ sentences (EN, FR, KO: 30 pass, 30 caught, including "dating sim", "Hotel
Del Luna", "Airport Song", "Sexy Love", Scunthorpe) and the GIF query suite of 40 (17.14); the report sheet (S20) and the
public notice form (S37: Origin check, honeypot, IP-hash limiter with `NET_IP_HASH_SALT`, 5 an hour); the mod queue (S25) with
the context view; the action sheet with the notice preview (S26, undo 10 s for hide); sanctions and their banners (S22, the
components C and B place); notices and appeals (S21: the statement of reasons in 6 parts for every action, a unit test per
action; `server/notices.ts`); the audit log view (S28); space settings (S27); the moderator application (S24); the owner
console at `/admin/community` behind `requireAdmin` aal2 (S29 spaces and the create wizard, S30 roles and applications, S31
unlock queue, S32 filters with the term tester, links, escalations, appeals, stats, the GIFs tab); the three crons
(`community-daily-thread` 00:20, `community-daily` 03:35, `community-digest` Monday 08:17; `disabled` when flags are off);
emails (digest, notices for heavy cases, P0 alerts) only when `NET_COMMUNITY_EMAIL` is on, same sender, HMAC unsubscribe and
no tracking as the daily reminders (L27); the transparency block of the rules page (complete months only); the handbook, the
risk assessment draft, the PR texts. Staff routes answer 404 to everyone but staff at aal2 (`server/session.ts`); extend the
admin lock tests to the new admin routes (404 for everyone but an aal2 admin). Every staff write goes through the route
(filters, Origin, `auth.getUser()`, aal2) then the service-role RPC.
