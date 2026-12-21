# OtakuQuiz import lot 2026-12 (owner request of 2026-12-20)

NOT APPLIED. Owner-run, in this order. Every SQL file is one DO block, atomic and safe to run twice.

## What the lot is

- 269 quizzes (2459 questions) rewritten in original wording from an owner supplied list of 2887 questions.
  Each new question asks about the same fact as its source and keeps the same right answer; 428 source questions were
  dropped (duplicates, opinion or crude questions, lyrics, answers that looked wrong, and on the owner's rule of 2026-12-21 every answer that was not certain). The reason for every drop is in
  `docs/anime/import/2026-12/reports/<series>.json`.
- 37 new series with their basic sheet only (title, studios, authors, years, counts): no arc, no character, no opening.
- 30 new Team accounts (oq_creator_31 to 60) that sign the quizzes. They are Team personas like the first 30: Team badge,
  off every board. No play, score, follower or other statistic is written for them.

## What is different from the launch content (owner decision, 2026-12-20)

- The questions cite no fact and no source, and nothing was checked online. They therefore do not go through
  `scripts/anime/editorial/check.mjs` or `apps/quiz/e2e/o1/L1/content-sql.mjs`, and the lot lives in
  `docs/anime/import/2026-12`, not in `docs/anime/data`. No gate was edited.
- The checks that still apply are in `scripts/anime/import/validate.mjs`: shape, no dash, no emoji, distinct options,
  at most one short quoted line per quiz, unique slugs and titles, and a copy guard that fails a question whose wording
  stays close to its source (the same thresholds as check C7).
- The series sheets were written from general knowledge. A field that was not known for sure is left out.
- Spoiler tags: the launch series use their real arcs; the new series have no arcs, so their questions are tagged
  spoiler free (arc 0) and a quiz that reveals late events says "spoilers" in its description (kept in the files; the
  quizzes table has no description column).

## Steps

1. Deploy the branch first (the 60 SVG files of the new accounts are in `apps/quiz/public/brand/anime/creators`).
2. Create the 30 auth users (same script as launch day, pointed at the lot):
   `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node apps/quiz/e2e/o1/L1/team-auth.mjs --project-ref <ref> --data docs/anime/import/2026-12 --apply`
   (without `--apply` it only prints how many users it would create).
3. `I01-team-accounts.sql`, then `I02-series.sql`, then `I03-quizzes-01.sql` to `I03-quizzes-08.sql` in order. Each file has its `Verify:` line.
4. Add the series pictures in the admin (Photos). Until then each new series page draws its art from the slug.

Undo, in reverse order: the `I03-*.rollback.sql` files (refused once a quiz has been played), `I02-series.rollback.sql`,
`I01-team-accounts.rollback.sql`.

## Regenerate

`node scripts/anime/import/build.mjs` (series, accounts, signatures), `node scripts/anime/import/validate.mjs --final`,
`node scripts/anime/import/gen-sql.mjs`, `bash scripts/anime/import/prove-local.sh docs/pending-migrations/otakuquiz-import-2026-12`
(proof on stand-in tables: `docs/proofs/otakuquiz-import-2026-12/prove-local.txt`).
