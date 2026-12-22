# Production definitions for C06 and C07 (read only by ORCH on 2026-11-24, project rdkgouofytwfdpbxbzio)

Read with `pg_get_constraintdef(oid)` and `pg_get_functiondef(oid)`; md5 is `md5()` of exactly that text in production.
The guards of C06 and C07 compare these md5 values and refuse to run when production differs.

## md5 of the live definitions

| Object | md5 |
|---|---|
| constraint `creator_notifications_type_check` (pg_get_constraintdef) | `93713d79693d339a79f11c87aa819477` |
| `public.gate_notification_prefs()` | `fd52d5c972842a36df402f1a26f38fdd` |
| `public.passport_run_deletion(p_user uuid, p_dry_run boolean)` | `6f3228ecfef0fbd97a8c9444494d5d82` |
| `public.passport_world_purge(p_user uuid, p_site text, p_keep boolean, p_dry boolean)` | `476523d31dd35babb915b880dead29e9` |
| `public.passport_request_deletion(p_user uuid, p_from_site text, p_keep_quizzes boolean)` | `3ac36109dec4fa3f994a355128a2acdb` |
| `public.passport_due_deletions(p_limit integer)` | `dfde05a6d7fba3c1e12dacee88c33da4` |
| `public.passport_deletion_status(p_user uuid)` | `7efce5bf892753f08cf73cc11fe1b81f` |
| `public.passport_reassign_quizzes(p_user uuid, p_site text, p_keep boolean, p_dry boolean)` | `bf605f90769d42ed0d3c330fcf31a7ff` |
| `public.passport_site_sentinel(p_site text)` | `6d9421978dd73bdb285ff23576420c72` |
| `public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean)` | `b166900ee8a1172bc9269135e9d83873` |
| `public.ensure_membership(p_site text, p_via text, p_via_code text)` | `bbd0f0fa54d892de3e101a82a679c3ff` |
| `public.is_editorial(uid uuid)` | `3992d487921b4d07315cf6953d073dd6` |

## The live type list (constraint text, verbatim)

```
CHECK ((type = ANY (ARRAY['milestone'::text, 'rating'::text, 'comment'::text, 'admin_dm'::text, 'new_follower'::text, 'streak_milestone'::text, 'group_mastered'::text, 'followed_new_quiz'::text, 'badge_earned'::text, 'cheer'::text, 'verse_watch'::text, 'battle_beaten'::text, 'community_reply'::text, 'community_comment'::text])))
```

C06: the new list is exactly this one plus `cm_mention`, `cm_reply`, `cm_comment`, `cm_space`, `cm_role`, `cm_mod`, `cm_appeal`.

## The live gate (verbatim)

```
CREATE OR REPLACE FUNCTION public.gate_notification_prefs()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  cat TEXT;
  prefs public.notification_prefs%ROWTYPE;
BEGIN
  cat := CASE NEW.type
    WHEN 'milestone' THEN 'your_quizzes'
    WHEN 'rating' THEN 'your_quizzes'
    WHEN 'comment' THEN 'your_quizzes'
    WHEN 'new_follower' THEN 'social'
    WHEN 'cheer' THEN 'social'
    WHEN 'battle_beaten' THEN 'social'
    WHEN 'verse_watch' THEN 'social'
    WHEN 'community_reply' THEN 'social'
    WHEN 'community_comment' THEN 'social'
    WHEN 'badge_earned' THEN 'achievements'
    WHEN 'group_mastered' THEN 'achievements'
    WHEN 'streak_milestone' THEN 'achievements'
    WHEN 'followed_new_quiz' THEN 'following'
    WHEN 'admin_dm' THEN 'announcements'
    ELSE NULL
  END;

  SELECT * INTO prefs FROM public.notification_prefs WHERE user_id = NEW.user_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF cat IS NOT NULL AND (prefs.categories->>cat) = 'false' THEN
    RETURN NULL;
  END IF;
  IF NEW.quiz_id IS NOT NULL AND NEW.quiz_id = ANY(prefs.quiz_mutes) THEN
    RETURN NULL;
  END IF;

  RETURN NEW;
END $function$
```

Note: in production the gate has no `quiz_correction` branch (the plan's "like quiz_correction" means: a type with no category
returns NEW, i.e. it always passes). C06 maps `cm_mention`, `cm_reply`, `cm_comment`, `cm_space` to `community` and lets
`cm_role`, `cm_mod`, `cm_appeal` through (no category).

## The deletion path in production (summary)

- `passport_run_deletion(p_user, p_dry_run)`: for each world site other than kpop, `passport_world_purge`; then kpop quizzes
  pinned to the sentinel; deletes `passport_prefs`, `passport.handoff_codes`, anonymises `passport.handoff_events`; then
  `admin_delete_account(p_user, keep, false)`, which deletes `auth.users` (profiles and every `on delete cascade` table
  follow; `set null` columns are nulled). It refuses when a `no action` or `restrict` foreign key to profiles or auth.users
  still has rows that it does not handle (a list `c_handled`), so every `cm_*` foreign key to profiles must be `cascade` or
  `set null`, never `no action`.
- With `set null` on author columns the text of a deleted fan's message or comment would survive: C07 must wipe it (the plan:
  messages and comments become "deleted fan" tombstones, posts are deleted unless the author asked otherwise, everything
  else deleted). A `before delete` trigger on `public.profiles` that runs the community part is one way that covers every
  deletion path (the passport deletion and the admin delete); extending `passport_run_deletion` is the plan's wording. Your
  choice, documented in CONTRACT.md and the C07 header, with the md5 guards above as preconditions either way.
- The full text of every function above is in the repo files (`docs/pending-migrations/multisite/016-passport-deletion.sql`,
  `017-deletion-kpop.sql`, and the admin delete in `supabase/migrations` or `docs/pending-migrations`); production may differ
  in whitespace, so only the md5 values above are authoritative.

## How C06 and C07 use them (lane A, S2)

- C06 compares `md5(pg_get_constraintdef(oid))` of `creator_notifications_type_check` with `93713d79693d339a79f11c87aa819477` and `md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure))` with `fd52d5c972842a36df402f1a26f38fdd`; a definition that already carries the community types is left alone, any other one stops the file. The PGlite stand-in written from the texts above has exactly these two md5 values.
- C07 compares the md5 of `passport_run_deletion(uuid,boolean)`, `passport_world_purge(uuid,text,boolean,boolean)` and `admin_delete_account(uuid,boolean,boolean)` with the three values of the table; it adds a BEFORE DELETE trigger on `public.profiles` (no production function is edited).
