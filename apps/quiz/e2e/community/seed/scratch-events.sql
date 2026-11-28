-- scratch-events.sql: an ended event and a cancelled event in STAY space, for the card states of board S33 (crops 5 and 6) on o1-scratch.
-- SCRATCH ONLY: never production, never o1-dev. Every write goes through cm_event_upsert as the fixture `mingi` (LC01 owner), so the cancel path is the real one.
-- Run after scratch-seed.sql. One DO block, no temp table, every UPDATE and DELETE has a WHERE (there is none). The dates are refreshed on every run (the ended
-- event is always 2 hours old, so it stays inside the 24 hours of "Read the room", and its status is reset to 'scheduled' each run, so a daily pass that made it
-- 'done' does not break the self-check); nothing else changes on a second run.
--   'Office hours with Mingi'      scheduled, ended 2 hours ago: the Ended card with "Read the room" (the daily pass would make it 'done' after the end)
--   'Quiz night, second round'     cancelled by @mingi in 3 days with the note "See you next Friday." : the Cancelled card
-- Verify: the list of the space holds both with the cancelled one carrying the handle `mingi` and the note.
-- o1-transaction: single
do $ev$
declare
  u_owner uuid; v_stay bigint; v_e bigint; v_list jsonb; v_row jsonb;
begin
  select id into u_owner from public.profiles where username = 'mingi';
  if u_owner is null or not exists (select 1 from auth.users where id = u_owner and email like 'cm-fixture-mingi-%@example.test') then
    raise exception 'scratch-events: the fixture mingi is missing: this is not o1-scratch';
  end if;
  select id into v_stay from public.cm_spaces where site_id = 'kpop' and slug = 'stray-kids';
  if v_stay is null then raise exception 'scratch-events: run scratch-seed.sql first (stray-kids is missing)'; end if;

  -- The ended event.
  select id into v_e from public.cm_events where space_id = v_stay and title = 'Office hours with Mingi' order by id limit 1;
  perform public.cm_event_upsert(p_actor => u_owner, p_space => v_stay, p_kind => 'office_hours', p_title => 'Office hours with Mingi',
    p_starts_at => now() - interval '3 hours', p_ends_at => now() - interval '2 hours', p_event => v_e, p_body => 'Ask anything about the space.', p_status => 'scheduled');

  -- The cancelled event: created, then cancelled with its note (the first cancel records who and the note).
  select id into v_e from public.cm_events where space_id = v_stay and title = 'Quiz night, second round' order by id limit 1;
  if v_e is null then
    perform public.cm_event_upsert(p_actor => u_owner, p_space => v_stay, p_kind => 'quiz_night', p_title => 'Quiz night, second round',
      p_starts_at => now() + interval '3 days', p_ends_at => now() + interval '3 days 1 hour', p_body => 'Ten more questions.');
    select id into v_e from public.cm_events where space_id = v_stay and title = 'Quiz night, second round' order by id limit 1;
  end if;
  perform public.cm_event_upsert(p_actor => u_owner, p_space => v_stay, p_kind => 'quiz_night', p_title => 'Quiz night, second round',
    p_starts_at => now() + interval '3 days', p_ends_at => now() + interval '3 days 1 hour', p_event => v_e, p_body => 'Ten more questions.',
    p_status => 'cancelled', p_cancel_note => 'See you next Friday.');

  -- Self-check through the public read.
  v_list := public.cm_list_events(p_space => v_stay);
  select e into v_row from jsonb_array_elements(v_list -> 'events') e where e ->> 'title' = 'Office hours with Mingi';
  if v_row is null or v_row ->> 'status' <> 'scheduled' or (v_row ->> 'live')::boolean then raise exception 'scratch-events: the ended event is not in the list'; end if;
  select e into v_row from jsonb_array_elements(v_list -> 'events') e where e ->> 'title' = 'Quiz night, second round';
  if v_row is null or v_row ->> 'status' <> 'cancelled' or v_row ->> 'cancelled_by' <> 'mingi' or v_row ->> 'cancel_note' <> 'See you next Friday.' then
    raise exception 'scratch-events: the cancelled event is wrong: %', v_row;
  end if;
  raise notice 'scratch-events: ok (ended and cancelled events in stray-kids)';
end $ev$;
