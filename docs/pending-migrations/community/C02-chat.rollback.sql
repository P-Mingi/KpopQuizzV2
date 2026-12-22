-- C02-chat.rollback.sql: undoes C02-chat.sql.
-- Refused while C07 is still applied (roll back C07 first): C07 depends on the objects of this file.
-- Refused while any chat row, reaction, edit, pin, read marker, event, reminder or GIF row exists: those are fans' words and a table with data is
-- never dropped silently. Drops the policy cm_receive (the Live mode policy live_rooms_receive is not touched), the functions and the tables of C02.
-- o1-transaction: single, ONE DO block.

do $cm02r$
declare
  v_t text;
  v_n bigint;
  v_oid oid;
  v_fn text;
begin
  perform set_config('lock_timeout', '5s', true);
  -- CM-1b SEC1: C07 (the deletion trigger and cm_erase_user) calls the objects of this file; it must be rolled back first.
  if exists (select 1 from pg_trigger where tgname = 'cm_profiles_before_delete' and not tgisinternal) or to_regprocedure('public.cm_erase_user(uuid)') is not null then
    raise exception 'C02 rollback refused: C07 is still applied, roll back C07 first';
  end if;
  foreach v_t in array array['cm_messages', 'cm_message_edits', 'cm_reactions', 'cm_pins', 'cm_reads', 'cm_events', 'cm_event_reminders', 'cm_gif_media'] loop
    if to_regclass('public.' || v_t) is not null then
      execute format('select count(*) from public.%I', v_t) into v_n;
      if v_n > 0 then raise exception 'C02 rollback refused: public.% holds % rows', v_t, v_n; end if;
    end if;
  end loop;

  if exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'cm_receive') then
    drop policy cm_receive on realtime.messages;
  end if;

  -- The functions that take a row type of these tables go first (a table cannot be dropped under them); cm_gif_shape_ok goes last (a check constraint uses it).
  foreach v_fn in array array['cm_send', 'cm_edit_message', 'cm_delete_message', 'cm_react', 'cm_pin', 'cm_mark_read', 'cm_history', 'cm_around', 'cm_member_search',
                              'cm_reactors', 'cm_topic_ok', 'cm_event_upsert', 'cm_event_remind', 'cm_list_events', 'cm_gif_gate', 'cm_gif_media_upsert',
                              'cm_gif_check', 'cm_gif_stamps', 'cm_gif_duplicate', 'cm_norm', 'cm_eff_status', 'cm_slow_active', 'cm_chat_raid_slow', 'cm_msg_out',
                              'cm_msg_view', 'cm_join_lines', 'cm_history_build', 'cm_event_json', 'cm_message_ctx', 'cm_message_out', 'cm_room_state'] loop
    for v_oid in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = v_fn loop
      execute format('drop function if exists %s', v_oid::regprocedure);
    end loop;
  end loop;

  drop table if exists public.cm_event_reminders;
  drop table if exists public.cm_events;
  drop table if exists public.cm_reads;
  drop table if exists public.cm_pins;
  drop table if exists public.cm_reactions;
  drop table if exists public.cm_message_edits;
  drop table if exists public.cm_messages;
  drop table if exists public.cm_gif_media;
  drop function if exists public.cm_reactions_count_trg();
  drop function if exists public.cm_gif_shape_ok(jsonb);

  if to_regclass('public.cm_messages') is not null or to_regclass('public.cm_events') is not null then raise exception 'C02 rollback self-check: a table is still there'; end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_send', 'cm_history', 'cm_topic_ok')) then raise exception 'C02 rollback self-check: a function is still there'; end if;
end $cm02r$;
