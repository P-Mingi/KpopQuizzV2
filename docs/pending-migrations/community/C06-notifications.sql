-- C06-notifications.sql (COMMUNITY-1, lane A; plan 8.9, 11.12)
--
-- What:   widens public.creator_notifications_type_check with the seven community types (cm_mention, cm_reply, cm_comment, cm_space, cm_role,
--         cm_mod, cm_appeal) and teaches public.gate_notification_prefs() the first four: they belong to the category 'community' (a fan can turn
--         it off in the notification preferences); cm_role, cm_mod and cm_appeal have no category, so the gate always lets them through (service
--         notices that a fan can never mute: statements of reasons, appeals, roles). Every other branch of the gate is the live text, untouched.
-- Why:    the community writes its notification rows into creator_notifications (one notification spine, plan D-20). Without this file the check
--         refuses the new types.
-- Rows:   none. One constraint replaced (the old values stay valid, so no row can fail it), one function replaced.
-- Guards: the file refuses to run when production is not what it was written against. The live constraint text must have the md5
--         93713d79693d339a79f11c87aa819477 (read with pg_get_constraintdef on 2026-11-24), the live gate the md5 fd52d5c972842a36df402f1a26f38fdd (md5 of pg_get_functiondef);
--         a constraint or a gate that already carries the community types is left alone (a second run changes nothing).
-- Needs:  122 (creator_notifications, notification_prefs, the gate trigger), the v12 widenings that added verse_watch, battle_beaten,
--         community_reply, community_comment.
-- Verify: select pg_get_constraintdef(oid) = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t
-- Verify: select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t (CM-1b SEC3: added NOT VALID, then validated)
-- Verify: select prosrc like '%WHEN ''cm_mention'' THEN ''community''%' and prosrc like '%WHEN ''community_comment'' THEN ''social''%' from pg_proc where oid = 'public.gate_notification_prefs()'::regprocedure;   expect t
-- Verify: select count(*) from pg_trigger where tgrelid = 'public.creator_notifications'::regclass and tgfoid = 'public.gate_notification_prefs()'::regprocedure and not tgisinternal;   expect 1
-- Undo:   C06-notifications.rollback.sql (refused while a cm_* notification row exists; puts back the live constraint and the live gate text exactly)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm06$
begin
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions and guards.
  if to_regclass('public.creator_notifications') is null or to_regclass('public.notification_prefs') is null then
    raise exception 'C06: creator_notifications or notification_prefs is missing (122)';
  end if;
  if to_regprocedure('public.gate_notification_prefs()') is null then raise exception 'C06: gate_notification_prefs() is missing (122)'; end if;
  if (select count(*) from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass) <> 1 then
    raise exception 'C06: creator_notifications_type_check is missing';
  end if;

  -- The constraint: the live list (md5 guard), or already the new one.
  if md5((select pg_get_constraintdef(oid) from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass)) = '93713d79693d339a79f11c87aa819477' then
    alter table public.creator_notifications drop constraint creator_notifications_type_check;
    alter table public.creator_notifications add constraint creator_notifications_type_check
      check (type in ('milestone', 'rating', 'comment', 'admin_dm', 'new_follower', 'streak_milestone', 'group_mastered', 'followed_new_quiz', 'badge_earned', 'cheer', 'verse_watch', 'battle_beaten', 'community_reply', 'community_comment', 'cm_mention', 'cm_reply', 'cm_comment', 'cm_space', 'cm_role', 'cm_mod', 'cm_appeal')) not valid;
  elsif (select pg_get_constraintdef(oid) from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass) <> 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' then
    raise exception 'C06: the live creator_notifications_type_check is not the one this file was written against (md5 differs); read the live definition and rewrite the list';
  end if;

  -- CM-1b SEC3: the check went in NOT VALID; validate it (a no-op when it is already valid, so a second run changes nothing).
  if exists (select 1 from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass and not convalidated) then
    alter table public.creator_notifications validate constraint creator_notifications_type_check;
  end if;

  -- The gate: the live text (md5 guard), or already the new one.
  if md5(pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) = 'fd52d5c972842a36df402f1a26f38fdd' then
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
    WHEN 'cm_mention' THEN 'community'
    WHEN 'cm_reply' THEN 'community'
    WHEN 'cm_comment' THEN 'community'
    WHEN 'cm_space' THEN 'community'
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
  elsif position('WHEN ''cm_mention'' THEN ''community''' in pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) = 0
     or position('WHEN ''community_comment'' THEN ''social''' in pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) = 0 then
    raise exception 'C06: the live gate_notification_prefs() is not the one this file was written against (md5 differs); read the live definition and rewrite the gate';
  end if;




  -- Self-check.
  if (select pg_get_constraintdef(oid) from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass) <> 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' then
    raise exception 'C06: the type check is not the expected list';
  end if;
  if position('WHEN ''cm_mention'' THEN ''community''' in pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) = 0
     or position('WHEN ''cm_appeal''' in pg_get_functiondef('public.gate_notification_prefs()'::regprocedure)) <> 0 then
    raise exception 'C06: the gate is not the expected text (cm_role, cm_mod and cm_appeal must have no category)';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.creator_notifications'::regclass and tgfoid = 'public.gate_notification_prefs()'::regprocedure and not tgisinternal) <> 1 then
    raise exception 'C06: the gate trigger is not attached exactly once';
  end if;
end $cm06$;
