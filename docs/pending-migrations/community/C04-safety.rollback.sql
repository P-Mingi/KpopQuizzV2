-- C04-safety.rollback.sql (undo of C04-safety.sql)
-- Refused while C07 is still applied (roll back C07 first): C07 depends on the objects of this file.
-- Refused while AM01 is still applied (roll back AM01 first): AM01 builds on the tables and functions of this file.
--
-- What:   drops the C04 functions and the eight safety tables. Refused while cm_reports, cm_appeals, cm_blocks or cm_gif_blocks holds a row (a report, an appeal, a block
--         or a blocked GIF is evidence: delete them on purpose first). cm_filter_terms, cm_link_allow, cm_filter_hits and cm_rate_buckets hold configuration and counters only and go with it.
--         The 42-action check of cm_mod_actions belongs to C01 and is left as it is.
-- Needs:  nothing later applied: C05 to C07 and C08 call these functions; undo them first.
-- Verify: select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_reports','cm_appeals','cm_blocks','cm_filter_terms','cm_filter_hits','cm_link_allow','cm_gif_blocks','cm_rate_buckets','cm_filter_proposals');   expect 0
-- o1-transaction: single, ONE DO block. Idempotent.

do $cm04r$
declare r record; v_n bigint;
begin
  perform set_config('lock_timeout', '5s', true);
  -- CM-1b SEC1: C07 (the deletion trigger and cm_erase_user) calls the objects of this file; it must be rolled back first.
  if exists (select 1 from pg_trigger where tgname = 'cm_profiles_before_delete' and not tgisinternal) or to_regprocedure('public.cm_erase_user(uuid)') is not null then
    raise exception 'C04 rollback refused: C07 is still applied, roll back C07 first';
  end if;
  -- AUTOMOD-1: AM01 widens the checks of these tables, adds cm_filter_terms.mode and replaces cm_report and cm_filter_report; it must be rolled back first.
  if to_regclass('public.cm_automod_settings') is not null then
    raise exception 'C04 rollback refused: AM01 is still applied, roll back AM01 first';
  end if;
  if to_regclass('public.cm_reports') is not null then execute 'select count(*) from public.cm_reports' into v_n; if v_n > 0 then raise exception 'C04 rollback refused: cm_reports holds % rows', v_n; end if; end if;
  if to_regclass('public.cm_appeals') is not null then execute 'select count(*) from public.cm_appeals' into v_n; if v_n > 0 then raise exception 'C04 rollback refused: cm_appeals holds % rows', v_n; end if; end if;
  if to_regclass('public.cm_blocks') is not null then execute 'select count(*) from public.cm_blocks' into v_n; if v_n > 0 then raise exception 'C04 rollback refused: cm_blocks holds % rows', v_n; end if; end if;
  if to_regclass('public.cm_gif_blocks') is not null then execute 'select count(*) from public.cm_gif_blocks' into v_n; if v_n > 0 then raise exception 'C04 rollback refused: cm_gif_blocks holds % rows', v_n; end if; end if;
  for r in select p.oid::regprocedure::text as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (array['cm_c04_audit', 'cm_c04_actor_role', 'cm_c04_touch', 'cm_c04_flairs', 'cm_filter_report', 'cm_mod_apply', 'cm_c04_reliability', 'cm_mod_act', 'cm_report', 'cm_filter_hit', 'cm_block', 'cm_mod_undo', 'cm_queue_claim', 'cm_c04_staff_spaces', 'cm_queue', 'cm_c04_staff_msg', 'cm_c04_queue_groups', 'cm_c04_notice', 'cm_report_notifier', 'cm_notice_take', 'cm_c04_proposal_view', 'cm_filter_propose', 'cm_filter_proposals', 'cm_filter_decide', 'cm_c04_two_step', 'cm_notice_of', 'cm_gif_block_list', 'cm_public_staff', 'cm_queue_reveal', 'cm_queue_item', 'cm_audit', 'cm_member_list', 'cm_member_note', 'cm_staff_list', 'cm_sanction_list', 'cm_c04_pick_decider', 'cm_appeal', 'cm_appeal_decide', 'cm_my_notice', 'cm_my_reports', 'cm_my_blocks', 'cm_filter_upsert', 'cm_filter_list', 'cm_link_upsert', 'cm_gif_blocklist', 'cm_gif_block', 'cm_gif_unblock', 'cm_gif_term_upsert', 'cm_rate_take']) loop
    execute format('drop function if exists %s', r.sig);
  end loop;
  drop table if exists public.cm_rate_buckets;
  drop table if exists public.cm_filter_proposals;
  drop table if exists public.cm_notice_hits;
  drop table if exists public.cm_gif_blocks;
  drop table if exists public.cm_link_allow;
  drop table if exists public.cm_filter_hits;
  drop table if exists public.cm_filter_terms;
  drop table if exists public.cm_blocks;
  drop table if exists public.cm_appeals;
  drop table if exists public.cm_reports;
  if to_regclass('public.cm_reports') is not null or to_regclass('public.cm_gif_blocks') is not null then raise exception 'C04 rollback self-check: a table is still there'; end if;
end $cm04r$;
