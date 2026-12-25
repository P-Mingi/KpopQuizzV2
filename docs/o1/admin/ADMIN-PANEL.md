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
