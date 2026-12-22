-- QC-quiz-corrections-schema.rollback.sql: rollback of QC-quiz-corrections-schema.sql (and of the old quiz-corrections-schema.sql, which wrote
-- the same definitions before C06). OWNER-GATED, like the file it undoes.
-- It drops public.quiz_correction_requests, deletes the quiz_correction notifications (the CHECK
-- without this file does not allow them), and takes its own value and its own lines out of the CHECK and of
-- gate_notification_prefs(): they come back exactly as they were, with the community types if C06 is applied (md5 checked),
-- without them if it is not. Quizzes are not touched. C06 can only be rolled back after this file.
--
-- Guard: it refuses while a quiz is still in draft because of a correction (a request 'drafted' whose quiz
-- is still 'draft'): dropping the table would lose which quizzes the job moved to draft. List them first:
--   select r.quiz_id, z.slug, r.q_index, r.drafted_at from public.quiz_correction_requests r
--   join public.quizzes z on z.id = r.quiz_id where r.status = 'drafted' and z.status = 'draft';
-- then republish them (admin quiz editor) or decide to keep them in draft and delete those request rows,
-- and run this file again.
-- CM-1b CMB7: this file leaves the restored check NOT VALID and stops: a VALIDATE inside this transaction would hold the ACCESS EXCLUSIVE lock of the add for the whole scan of
-- creator_notifications. The validation is a separate paste right after: C06v-validate.sql (it works on the restored definition, validated or not).
-- Verify: select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect f here, then paste C06v-validate.sql and run it again: expect t
-- o1-transaction: single, ONE DO block.

do $qcr$
declare
  held int;
  v_def text;
  v_src text;
  v_old text;
  v_cm boolean;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.quiz_correction_requests') is not null then
    execute $q$select count(*) from public.quiz_correction_requests r join public.quizzes z on z.id = r.quiz_id
             where r.status = 'drafted' and z.status = 'draft'$q$ into held;
    if held > 0 then
      raise exception 'quiz corrections rollback: % quiz(zes) still in draft because of a correction, nothing rolled back (see the header)', held;
    end if;
  end if;

  select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') into v_def from pg_constraint
  where conrelid = 'public.creator_notifications'::regclass and conname = 'creator_notifications_type_check';
  if v_def = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''quiz_correction''::text])))' then
    v_cm := false;
  elsif v_def = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text, ''quiz_correction''::text])))' then
    v_cm := true;
  else
    raise exception 'quiz corrections rollback: creator_notifications_type_check is not one this file wrote, nothing rolled back';
  end if;

  drop table if exists public.quiz_correction_requests;

  -- the gate without the early return, byte for byte the text it had before
  select prosrc into v_src from pg_proc where oid = 'public.gate_notification_prefs()'::regprocedure;
  v_old := replace(v_src, $n$  -- Quiz corrections (2026-10-27): a sourced correction to the recipient's own quiz always gets
  -- through. No category toggle and no per-quiz mute drops it: ignored, it ends with the quiz in
  -- draft after 14 days, so the creator must always receive it.
  IF NEW.type = 'quiz_correction' THEN
    RETURN NEW;
  END IF;

$n$, '');
  if md5(v_old) is distinct from (case when v_cm then '11d7083cec71f1e8ab68f4a399f1f9c5' else 'ec61d1465cb4016fdb26765b5ab7c88c' end) then
    raise exception 'quiz corrections rollback: gate_notification_prefs() would not come back byte for byte, nothing rolled back';
  end if;
  execute format('create or replace function public.gate_notification_prefs() returns trigger language plpgsql security definer set search_path = public as %L', v_old);

  -- the correction notices, then the CHECK without their type
  delete from public.creator_notifications where type = 'quiz_correction';
  alter table public.creator_notifications drop constraint creator_notifications_type_check;
  if v_cm then
    alter table public.creator_notifications add constraint creator_notifications_type_check
      check (type in ('milestone', 'rating', 'comment', 'admin_dm', 'new_follower', 'streak_milestone', 'group_mastered', 'followed_new_quiz', 'badge_earned', 'cheer', 'verse_watch', 'battle_beaten', 'community_reply', 'community_comment', 'cm_mention', 'cm_reply', 'cm_comment', 'cm_space', 'cm_role', 'cm_mod', 'cm_appeal')) not valid;
  else
    alter table public.creator_notifications add constraint creator_notifications_type_check
      check (type in ('milestone', 'rating', 'comment', 'admin_dm', 'new_follower', 'streak_milestone', 'group_mastered', 'followed_new_quiz', 'badge_earned', 'cheer', 'verse_watch', 'battle_beaten', 'community_reply', 'community_comment')) not valid;
  end if;
end $qcr$;
