# COMMUNITY-1 security review (train `o1/cm`, HEAD 9833919)

**Verdict: not ready to merge.** I found no way around authentication and no secret in the diff. But 13 of the 33 checklist rows fail, and 7 findings should be fixed before merge: the most severe (high) lets any member publish sasaeng or private-life content by editing a clean post or comment, with no hold and no queue entry.

I read the code only and changed nothing. I used no connector, no supabase, vercel or gh CLI, no database and no sub-agent. I ran these suites in vitest (I did not run tsc):
- `src/lib/community/sql`: 14 files, 245 tests passed.
- The community unit, route and component suites: 66 files, 2012 tests passed.

Path prefixes: `SQL/` = `/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1-cm/docs/pending-migrations/community/` and `SRC/` = `/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1-cm/apps/quiz/src/`.

## Checklist table

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | No dangerouslySetInnerHTML | PASS, one exception | `SRC/components/community/cm/pages/space-page.tsx:139` is a JSON-LD script built with `jsonLdString`, which escapes `<`, `>` and `&` (`SRC/lib/seo/json-ld.ts:10-17`). The static test covers chat and GIF files only (`chat-components.test.ts:156`). |
| 1 | Every write RPC is service_role only | PASS | Every function that takes `p_actor` is granted to service or to nobody: `SQL/C01-core.sql:1513-1568`, `SQL/C02-chat.sql:922-947`, `SQL/C03-posts.sql:1063-1072`, `SQL/C04-safety.sql:1890-1936`, `SQL/C05-growth.sql:835-848`. `cm_mark_read` (authenticated, uses `auth.uid()`) is the exception the plan allows. |
| 1 | Every route uses auth.getUser() | PASS | `SRC/lib/community/server/session.ts:27-37`, `route.ts:79`, `chat-kit.ts:123`, `route-kit.ts:60-71`. Admin routes go through `requireAdmin`. |
| 1 | Origin check on every write | PASS, low gaps | Lane C accepts a missing Origin (`route.ts:66` calls `SRC/lib/passport/api-util.ts:44`, which allows `null`). `route-kit.ts:28` passes when the host header is missing. The digest unsubscribe POST has none by design (HMAC). |
| 1 | No email, age or IP hash in any payload | FAIL | `cm_queue` items carry `notifier_email` (`SQL/C04-safety.sql:1106,1126`). No IP hash is ever returned. Age appears only as the viewer's own `age_lock` (`SQL/C01-core.sql:1053`). |
| 1 | Reporter never sent to the reported fan | PASS | The notice has no reporter field (`SQL/C04-safety.sql:1468-1522`). The auto-hide notification uses a null actor (`:985`). |
| 1 | Links rel="ugc nofollow noopener" | PASS | `post-body.tsx:28` (internal links: `ugc nofollow`, same tab), `message-body.tsx:32`. |
| 1 | aal2 for staff, requireAdmin for owner | PASS | `session.ts:47-57`, `handlers.ts` STAFF_* specs, `posts/[id]/pin/route.ts:11`, `events/route.ts:18`, `chat-handlers.ts:262`, `admin/community/**` |
| 1 | cm_age unreadable by clients | PASS | `SQL/C01-core.sql:792,799` (RLS on, no policy, revoke all). `birth_ym` is read only by `cm_daily` (`SQL/C05-growth.sql:700`). |
| 1 | Invite codes stored as hashes | PASS | `SQL/C05-growth.sql:271`, `admin-handlers.ts:252-260` (72-bit code, only the SHA-256 is stored) |
| 1 | cm_receive policy | PASS | `SQL/C02-chat.sql:738-757` and `SQL/C01-core.sql:396-412`. Chat and event rooms are always `member` (`C01:1095,1379`). The mod room is readable by staff of any space of the site, as plan 4.1 intends. |
| 1 | Team refusal in SQL | PASS | `cm_pre` (`SQL/C01-core.sql:299`) on every write; mentions, search and notifications skip Team accounts |
| 1 | Team refusal in TS | FAIL | No community route calls `isEditorialUser` or `teamRefusal`. `resolveRole` (`SRC/lib/community/permissions.ts:362`) is called only from tests. |
| 2 | Provider key server only, never in a response or log | PASS | `chat-kit.ts:98-104`, `klipy.ts:76-93` (fixed error texts, `no-store`) |
| 2 | Media route forwards nothing, serves only resolved rows | PASS | `chat-handlers.ts:400-466` (row lookup, host allowlist, only user-agent and a validated Range, `redirect: 'error'`) |
| 2 | No client media URL stored (constraint) | PASS | `SQL/C02-chat.sql:52-64,293-312`, `SQL/C03-posts.sql:282-289`, strict `gifInput` |
| 2 | media-src 'self' on community pages | PASS | `apps/quiz/next.config.ts:260-263` |
| 2 | Fixture provider cannot reach production by accident | FAIL | `SRC/lib/community/flags.ts:77-80`: no environment guard |
| 3 | Security definer with search_path | PASS | My scan of every definer function in C01 to C08 and LC01/LC02 |
| 3 | Checks in the fake store's order | PASS within the shared cases | 63+ shared cases pass on both the fake store and PGlite (`sql/contract-cases.test.ts`). Order for every one of the ~105 RPCs: unconfirmed. |
| 3 | No UPDATE or DELETE without WHERE | PASS | My scan of every statement found none |
| 3 | Internal helpers executable by nobody | PASS | `C04:1921` (`cm_mod_apply`), `C07:115` (`cm_erase_user`), `C01:1568` (`cm_grant_fn`), loops at `C02:943`, `C03:1063`, `C05:846` |
| 3 | RLS of cm_ tables | PASS, leaks noted | Held items, mod notes, other fans' sanctions, reports and ages are not readable. Leaks: `cm_appeals` own rows expose `assigned_to` and `decided_by` (`C04:210-214`); `cm_staff.note` and `granted_by` are public (`C01:813`); staff rows of `cm_members` are public with `last_seen_at` and `probation_until` (`C01:810`). |
| 4 | 15+ only | PASS | `SQL/C01-core.sql:888`, `SQL/C05-growth.sql:288` |
| 4 | Under 13: lock and 7-day deletion | PASS for lock and request; FAIL for the notice email | `C01:838`, `onboard/route.ts:16`, `deletion.ts:21`; the email is broken at `deletion.ts:28-33` |
| 4 | No bio or links for 15 to 17 | PASS on the card | `C01:1324-1327`. Residual gap: the card's "View passport" (`profile-card.tsx:95`) opens `/u/{handle}`, which renders the bio for everyone (`app/(site)/u/[username]/page.tsx:264`). |
| 4 | No age, birth date, email or IP hash in responses or Realtime | PASS | `send.ts:56-90`, `cm_msg_out` (`C02:315-341`) |
| 4 | Profile card redacts | PASS | `C01:1303-1328` |
| 5 | Statement of reasons (six parts, every restriction) | PASS | `C04:1468-1522`, `notices.ts:183-188`, `COURT_LINE` |
| 5 | Art. 16 notice decided and notifier told | FAIL (partly) | `handlers.ts:282`, `admin-handlers.ts:240-250` |
| 6 | Rate limits on every write | FAIL (partly) | Edits, hearts, join and leave have no limit |
| 6 | Filters run before the RPC | FAIL | See finding 1 |
| 6 | XSS (tokenizer, doc schema, GIF metadata, excerpts, emails) | PASS, one low | `chat-format.ts:28-33`, `doc-schema.ts:42-52`, React text, emails go through `esc`. Low: `admin-gifs.ts:88-93`. |
| 6 | Open redirects (legacy routes, returnTo) | PASS | `welcome-page.tsx:16-19`, `legacy.ts:24`, unsubscribe redirects to a fixed path |
| 6 | IDOR on [id] routes | PASS except one | `cm_react` (`C02:588-617`) |
| 7 | C07 deletion | PASS for tombstones, owner refusal (`C07:60`) and the foreign-key self-check (`C07:117-121`); FAIL for edit histories | See finding 7 |
| 8 | Secrets | PASS | 20 values of 8+ characters from `~/kpq-o1/secrets` checked against the diff and the branch history: only 3 matched, all public (a site URL, a site name, a branch name). `cm-e2e-totp.json` was never committed; `seed/sessions.mts:19` reads it from the home folder. |

## Findings, most severe first

1. **High: filter bypasses on posts and comments**
   - **Edits drop holds.** The PATCH routes drop `hold` and `flag`, and `cm_post_edit` and `cm_comment_edit` take neither: `SRC/app/api/community/posts/[id]/route.ts:36-43`, `SRC/app/api/community/comments/[id]/route.ts:12-14`.
     - Scenario: a member posts a clean text, then edits it to sasaeng or private-life text. Those categories are `hold` (`filters/defaults.ts:27,41`), but the edit is published at once and queued nowhere. Posts have no edit window.
   - **GIF alt text.** A GIF-only comment skips the filter completely (`posts/[id]/comments/route.ts:31`). In a post, the GIF node's `alt` is never added to the filtered text (`doc-schema.ts:172-179`, `spaces/[id]/posts/route.ts:35`).
   - **Poll options** are never filtered (`spaces/[id]/posts/route.ts:35,40`).
   - **Owner terms.** Lane C loads only the seed lists, never `cm_filter_terms` (`server/guard.ts:64`). Terms the owner adds in the console therefore apply to chat but not to posts and comments.
   - Fix: refuse `hold` on post and comment edits as chat does, filter every alt and poll label, and build lane C's context from `filters/load.ts`.

2. **Medium: moderator identity reaches the sanctioned fan**
   - `cm_notify` stores the moderator's uuid in `creator_notifications.sources[].actor` for `cm_mod`, `cm_appeal` and GIF blocks (`SQL/C04-safety.sql:879,1460,1825`). The fan can read their own notification rows (`supabase/migrations/047_community_features.sql:95`).
   - `cm_appeals` own rows expose `assigned_to` and `decided_by` (`C04:210-214`), even though the route deliberately hides the assignee (`handlers.ts:178-179`).
   - Scenario: a banned fan selects their notifications, takes the actor uuid, and gets the moderator's handle from the public `cm_profile_card`.
   - Fix: pass a null actor on service notifications, and drop the staff columns from what the own-row policies return (a view or column grants).

3. **Medium: blind reports can auto-hide members-only content**
   - `cm_report` never checks that the reporter can read the target, or is onboarded or 15+ (`C04:889-952`).
   - The fast path counts any 2 reporters with accounts 7+ days old (`C04:960-967`); plan 9.3 says "2 members".
   - Scenario: 3 aged accounts (2 with reason `sasaeng`) report message ids of a members-only room they cannot see. The message is hidden for everyone and the author gets a notice.
   - Fix: require the reporter to be able to read the item, and count only members in the fast path.

4. **Medium: the public notice form is an email relay**
   - The form takes any email and any text of 8 to 500 characters in `url` (`handlers.ts:77-85`), and sends that text inside a site-branded email (`handlers.ts:153`, `email.ts:122-131`).
   - The only limit is in-memory per serverless instance (`handlers.ts:87-100`).
   - Fix: validate `url` as an http(s) URL of the site, leave it out of the email, and use a shared limiter.

5. **Medium: notifier email shown to all space staff**
   - `notifier_email` is returned to every staff member with rank 1 or more in the space, probation moderators included, through `GET /api/community/mod/queue` (`C04:1106,1126`).
   - Fix: return it only to global staff, or never (the server reads it to send the decision).

6. **Medium: the under-13 deletion notice is likely never sent**
   - `deletion.ts:28` signs the fan out globally before `deletion.ts:32` reads their email from the same cleared session. The existing passport flow reads the email first.
   - The code order is verified. That `getUser` then returns null is my reading of supabase-js and GoTrue behaviour; I did not run it.
   - Fix: read the email before the sign-out.

7. **Medium: deleted text survives in edit histories**
   - `cm_erase_user` keeps `cm_message_edits.old_body`, `cm_post_edits.old_title` and `cm_post_edits.old_body` (`C07:57-100`). The same happens on an author delete (`C02:572-584`, `C03:680-693`).
   - `cm_daily` purges only message edits (`C05:741`). Post edit history is never purged and grows on every edit without a limit.
   - Fix: delete both histories in `cm_erase_user` and in the delete RPCs, and purge post edits too.

8. **Low: fixture provider has no production guard.** `NET_COMMUNITY_GIF_PROVIDER=fixture` is accepted in any build (`flags.ts:77-80`), and SQL accepts provider `fixture` rows. Fix: refuse it when `VERCEL_ENV` is `production`.

9. **Low: Team refusal only in SQL.** No TS refusal (see the table). Separately, C08 imports legacy posts and comments of Team, platform-banned and under-15 authors as visible space content (`C08-legacy-import.sql:44-140`). Fix: skip those authors in C08 and call `teamRefusal` in the write routes.

10. **Low: reacting to staff-room messages.** `cm_react` checks only membership of the space (`C02:597`), not readability. A Lounge member can react to mod-room messages by guessing ids, learns their reaction counts, and the reaction is broadcast to that room. Fix: call `cm_can_read_channel` and refuse `mod` rooms.

11. **Low: art. 16 notifier not always told.** The decision email finds the report only within the first 100 queue items (`handlers.ts:282`). The owner console's escalation resolve sends nothing (`admin-handlers.ts:240-250`). Fix: read the notifier by report id inside the RPC result.

12. **Low: chat filter fails open.** If the `verse_banned_terms` read errors, the chat filter silently runs without abuse terms for 5 minutes (`chat-kit.ts:62-73`). Fix: fail closed as `guard.ts:31-42` does.

13. **Low: missing rate limits.** None on `cm_edit_message`, `cm_post_edit`, `cm_comment_edit`, `cm_heart`, join or leave. Fix: add tier windows.

14. **Low: owner still route can serve SVG.** It serves upstream `image/*` (SVG included) with no `nosniff` and no sandbox CSP (`admin-gifs.ts:88-93`). Fix: allow webp, jpeg and png only, and add the media route's headers.

15. **Low: SQL does not check media hosts.** `cm_gif_media_upsert` checks https only, not the provider host list that plan 11.2 assigns to the RPC (`C02:866-871`). TS checks it, so this is a defence-in-depth gap.

16. **Low: platform-banned users keep reading.** `cm_can_read_channel` and `cm_topic_ok` never check `profiles.banned_at`, so a platform-banned member keeps chat history and Realtime access (`C01:396-412`).

17. **Low: weaker Origin checks in two shells.** Lane C accepts a missing Origin and lane D passes a request with no host header (table, row 4). Fix: refuse both, as lane B's `originGate` does.

18. **Unconfirmed:** `cm_request_board` runs for anon with one `plays` count per group of the site (`C05:382-395`, `:259`), which could be costly per call. Its real cost depends on table sizes I did not query.

19. **Not security, but broken:** invite codes are base64url (`admin-handlers.ts:256`), yet the join and redeem bodies refuse `_` (`bodies.ts:45-46`). About 17% of codes cannot be redeemed.