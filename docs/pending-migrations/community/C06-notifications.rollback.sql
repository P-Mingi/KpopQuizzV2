-- C06-notifications.rollback.sql: puts back the live notification types and the live gate (the texts C06 replaced).
-- Refused while a community notification row (type cm_*) exists. Guards: the constraint and the gate must be the ones C06 wrote
-- (a different definition means someone changed them since: nothing is touched). After the swap the md5 of both must equal
-- the live values (93713d79693d339a79f11c87aa819477 and fd52d5c972842a36df402f1a26f38fdd).
-- CM-1b CMB7: this file leaves the restored check NOT VALID and stops: a VALIDATE inside this transaction would hold the ACCESS EXCLUSIVE lock of the add for the whole scan of
-- creator_notifications. The validation is a separate paste right after: C06v-validate.sql (it works on the restored definition, validated or not).
-- Verify: select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect f here, then paste C06v-validate.sql and run it again: expect t
-- o1-transaction: single, ONE DO block.

do $cm06r$
begin
  perform set_config('lock_timeout', '5s', true);

  if exists (select 1 from public.creator_notifications where type like 'cm\_%') then raise exception 'C06 rollback: community notification rows exist'; end if;
  if (select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass) = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' then
    alter table public.creator_notifications drop constraint creator_notifications_type_check;
    alter table public.creator_notifications add constraint creator_notifications_type_check
      check (type in ('milestone', 'rating', 'comment', 'admin_dm', 'new_follower', 'streak_milestone', 'group_mastered', 'followed_new_quiz', 'badge_earned', 'cheer', 'verse_watch', 'battle_beaten', 'community_reply', 'community_comment')) not valid;
  elsif md5((select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass)) <> '93713d79693d339a79f11c87aa819477' then
    raise exception 'C06 rollback: the type check is neither the one of C06 nor the live one';
  end if;
  if position('WHEN ''cm_mention'' THEN ''community''' in pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) > 0 then
    execute $f$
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

    $f$;
  elsif md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) <> 'fd52d5c972842a36df402f1a26f38fdd' then
    raise exception 'C06 rollback: the gate is neither the one of C06 nor the live one';
  end if;
  if md5((select regexp_replace(pg_get_constraintdef(oid), ' NOT VALID$', '') from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass)) <> '93713d79693d339a79f11c87aa819477'
     or md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) <> 'fd52d5c972842a36df402f1a26f38fdd' then
    raise exception 'C06 rollback: the restored definitions do not have the live md5';
  end if;




end $cm06r$;
