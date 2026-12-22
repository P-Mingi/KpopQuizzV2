-- C06v-validate.sql (CM-1b SEC3): validates the notification type check that C06 (and QC) added NOT VALID.
--
-- What:   runs `alter table public.creator_notifications validate constraint creator_notifications_type_check` when that constraint exists and is not yet validated.
--         Nothing else: no row, function or definition changes.
-- Why:    C06 and QC add the widened check NOT VALID, so the table is locked only for the short add. The check of the existing rows is this paste. VALIDATE takes
--         SHARE UPDATE EXCLUSIVE: reads and writes on creator_notifications keep going during the scan. Run inside the same transaction as the add, it would keep the
--         ACCESS EXCLUSIVE lock of the add for the whole scan, which is why it is a separate paste.
-- Rows:   none changed.
-- Needs:  C06 applied (a database without the constraint raises).
-- WHEN:   right after C06, and again right after QC-quiz-corrections-schema.sql if QC is pasted (QC adds the check again, NOT VALID). Outside 23:50 to 00:30 UTC like the others.
-- Verify: select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t
-- Verify (after C06 and C06v, QC not applied): select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t
-- Verify (after QC and C06v): select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text, ''quiz_correction''::text])))' from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t
-- Undo:   C06v-validate.rollback.sql (changes nothing: a validated check accepts exactly the rows the NOT VALID one accepted)
-- o1-transaction: single, ONE DO block. Idempotent: a second run changes nothing.

do $cm06v$
begin
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.creator_notifications') is null
     or not exists (select 1 from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass) then
    raise exception 'C06v: creator_notifications_type_check is missing (apply C06 first)';
  end if;
  if exists (select 1 from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass and not convalidated) then
    alter table public.creator_notifications validate constraint creator_notifications_type_check;
  end if;
  if exists (select 1 from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass and not convalidated) then
    raise exception 'C06v self-check: the check is still not validated';
  end if;
end $cm06v$;
