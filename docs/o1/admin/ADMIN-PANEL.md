# The one admin panel (lot AD-1)

Lives on the hub build (bunnyverse.org) behind the secret address `ADMIN_PATH` (a server variable of that project, never written in the
repo, a log or a report). Every page, action and route asks `requireAdmin` (listed account and login code); a refusal is a 404. The panel
also needs `ADMIN_USER_IDS` on that project. The old panels stay until lot AD-8.

## Journal (public.admin_actions)

- One line per admin write: who (account id), what (a short code), target (an id only), site, when. No email, username or text.
- The API role can read and add lines, never change or delete them.
- **Retention: 2 years**, not forever, because the lines hold account ids. The purge is not built yet: a later AD lot adds it as a
  reserved database function called by an existing cron. The API stays append-only.

## Automatic tasks (existing crons only)

| Task | Cron that calls it | Frequency |
| --- | --- | --- |
| Daily figures (`admin_refresh_daily_stats`, yesterday and today only) | `/api/cron/plays-counter-reconcile`, kpop build, 04:15 UTC | once a day |
| Lifting of expired suspensions | `/api/cron/community-sweep`, kpop build, minute 41 | every hour |

The figures are never refreshed more often: `duel_votes` has no index on the date, so each refresh scans it (about 130 000 rows).
The daily cron runs at night; do not call the function by hand during a deploy.

## For the next lots

- A suspension must set `profiles.banned_at` to the same instant as `account_suspensions.starts_at` (the lift only clears a ban that is
  not newer than the suspension) and list in `removed_quiz_ids` the quizzes it removed.
- A new admin write route or server action records a line (`journal-coverage.static.test.ts` fails otherwise).

## Discord (AD-7 bis)

- Morning report: `/api/cron/admin-daily-report`, kpop build, 07:12 UTC, one message a day (the lock is its line in `admin_cron_runs`;
  a Discord failure is noted there and not retried). A figure without a row computed after its day ended is "non mesuré".
  "Tâches automatiques en échec" reads `admin_cron_runs`: only the tasks that record their runs appear (the report itself today).
- Variables. kpopquiz: `DISCORD_DAILY_REPORT_WEBHOOK_URL`, `DISCORD_PARTNERS_WEBHOOK_URL`, `DISCORD_MOD_URGENT_WEBHOOK_URL`,
  `DISCORD_MOD_QUEUE_WEBHOOK_URL`, `ADMIN_RELAY_SECRET`. fandomverse: `ADMIN_RELAY_SECRET` only (same value, 16 characters or more).
- Switches: `admin_settings` (`docs/pending-migrations/admin/AD7bis-settings.sql`). Without the table or a row, the room is on. The
  partners room has no sender yet: the Partners lot must send through `lib/community/server/discord.ts` and read its switch.
- Test button (Système): the hub signs the room and the time, kpopquiz checks and sends a fixed text, once a minute per room.
