-- AM01-automod.rollback.sql (undo of AM01-automod.sql)
-- Refused while AM02 is applied (roll back AM02-terms.rollback.sql first): AM02 writes cm_filter_terms.mode, which this file drops.
--
-- What:   restores the bodies C04 and C03 had (cm_filter_report, cm_filter_propose, cm_report, cm_c03_filter_row), puts the category checks back to the C04 lists,
--         drops cm_filter_terms.mode and its check, the functions cm_automod_* and the tables cm_automod_rules, cm_automod_settings, cm_automod_decisions and
--         cm_legacy_screen. Refused while a term, a filter hit, a report or a proposal of grooming, doxxing, scam or rumour exists (the old check would refuse the row),
--         while a term has a mode other than on (the column is dropped), and while cm_automod_decisions or cm_legacy_screen holds a row (a journal and a screen are
--         data: delete them on purpose first, the journal through cm_automod_purge or by setting cm.automod_purge to on). cm_automod_rules and cm_automod_settings hold
--         configuration only and go with it.
-- Needs:  nothing later applied that uses AM01: AM02 first. C04 and C05 rollbacks refuse while this file is applied, so this one comes before them.
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\_automod\_%';   expect 0
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode';   expect 0
-- o1-transaction: single, ONE DO block. Idempotent.

do $am01r$
declare r record; v_n bigint; v_oid oid; v_am02 boolean := false;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cm_automod_settings') is not null then
    execute 'select exists (select 1 from public.cm_automod_settings where key = ''am02_terms_seed'')' into v_am02;
    if v_am02 then raise exception 'AM01 rollback refused: AM02 is still applied, roll back AM02 first'; end if;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode') then
    execute 'select count(*) from public.cm_filter_terms where mode <> ''on''' into v_n;
    if v_n > 0 then raise exception 'AM01 rollback refused: % term rows have a mode other than on (AM02 or the owner set it)', v_n; end if;
  end if;
  if to_regclass('public.cm_automod_decisions') is not null then execute 'select count(*) from public.cm_automod_decisions' into v_n; if v_n > 0 then raise exception 'AM01 rollback refused: cm_automod_decisions holds % rows', v_n; end if; end if;
  if to_regclass('public.cm_legacy_screen') is not null then execute 'select count(*) from public.cm_legacy_screen' into v_n; if v_n > 0 then raise exception 'AM01 rollback refused: cm_legacy_screen holds % rows', v_n; end if; end if;
  if to_regclass('public.cm_filter_terms') is not null then select count(*) into v_n from public.cm_filter_terms where category in ('grooming', 'doxxing', 'scam', 'rumour'); if v_n > 0 then raise exception 'AM01 rollback refused: cm_filter_terms holds % rows of a new category', v_n; end if; end if;
  if to_regclass('public.cm_filter_hits') is not null then select count(*) into v_n from public.cm_filter_hits where category in ('grooming', 'doxxing', 'scam', 'rumour'); if v_n > 0 then raise exception 'AM01 rollback refused: cm_filter_hits holds % rows of a new category', v_n; end if; end if;
  if to_regclass('public.cm_reports') is not null then select count(*) into v_n from public.cm_reports where filter_category in ('grooming', 'doxxing', 'scam', 'rumour'); if v_n > 0 then raise exception 'AM01 rollback refused: cm_reports holds % rows of a new category', v_n; end if; end if;
  if to_regclass('public.cm_filter_proposals') is not null then select count(*) into v_n from public.cm_filter_proposals where category in ('grooming', 'doxxing', 'scam', 'rumour'); if v_n > 0 then raise exception 'AM01 rollback refused: cm_filter_proposals holds % rows of a new category', v_n; end if; end if;

  -- The category checks back to the C04 lists (every row already satisfies them: the guard above).
  for r in select * from (values
      ('cm_filter_terms', 'cm_filter_terms_category_check', 'category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam']),
      ('cm_filter_hits', 'cm_filter_hits_category_check', 'category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'link', 'gif_term']),
      ('cm_reports', 'cm_reports_filter_category_check', 'filter_category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam']),
      ('cm_filter_proposals', 'cm_filter_proposals_category_check', 'category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam'])
    ) as t(tbl, cname, col, cats) loop
    if to_regclass('public.' || r.tbl) is null then continue; end if;
    select c.oid into v_oid from pg_constraint c where c.conname = r.cname and c.conrelid = ('public.' || r.tbl)::regclass;
    if v_oid is not null and pg_get_constraintdef(v_oid) like '%''rumour''%' then
      execute format('alter table public.%I drop constraint %I', r.tbl, r.cname);
      execute format('alter table public.%I add constraint %I check (%I in (%s))', r.tbl, r.cname, r.col, (select string_agg(quote_literal(x), ', ' order by o) from unnest(r.cats) with ordinality as u(x, o)));
    end if;
  end loop;

  -- The bodies of C04 and C03, as those files wrote them (only when the objects they belong to are still there).
  if to_regprocedure('public.cm_report(uuid,text,text,text,text,bigint,text,jsonb,text)') is not null and to_regclass('public.cm_reports') is not null then
  execute $f$create or replace function public.cm_filter_report(p_site text, p_space bigint, p_target_type text, p_target_id text, p_author uuid, p_category text, p_snapshot jsonb, p_fx jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_fx jsonb := coalesce(p_fx, '{}'::jsonb); v_reason text; v_prio int;
begin
  select m.reason, m.prio into v_reason, v_prio from (values
    ('private_life', 'private_life', 2), ('sasaeng', 'sasaeng', 0), ('contact', 'other', 1), ('self_harm', 'self_harm', 0), ('lyrics', 'lyrics', 3), ('spam', 'spam', 2)
  ) as m(cat, reason, prio) where m.cat = p_category;
  if v_reason is null then return v_fx; end if;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, notifier, reason, details, priority, status, is_notice, source, filter_category, ip_hash, legal_hold)
  values (p_site, p_space, p_target_type, p_target_id, p_author, coalesce(p_snapshot, '{}'::jsonb), null, null, v_reason, null, v_prio, 'open', false, 'filter', p_category, null, false);
  if v_prio = 0 then
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', p_space, 'ref', p_target_type || ':' || p_target_id));
  end if;
  return v_fx;
end $$;
  $f$;
  execute $f$
  create or replace function public.cm_c03_filter_row(p_site text, p_space bigint, p_target_type text, p_target_id text, p_author uuid, p_cat text, p_snapshot jsonb, p_fx jsonb, p_reason text default null, p_priority integer default null) returns jsonb
    language plpgsql security definer set search_path = public as $$
  declare
    v_reason text := p_reason;
    v_priority integer := p_priority;
    v_fx jsonb := p_fx;
  begin
    if v_reason is null then
      select m.reason, m.priority into v_reason, v_priority from (values
        ('private_life', 'private_life', 2), ('sasaeng', 'sasaeng', 0), ('contact', 'other', 1), ('self_harm', 'self_harm', 0), ('lyrics', 'lyrics', 3), ('spam', 'spam', 2)
      ) as m(cat, reason, priority) where m.cat = p_cat;
      if v_reason is null then return v_fx; end if;
    end if;
    insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reason, priority, status, is_notice, source, filter_category, legal_hold)
    values (p_site, p_space, p_target_type, p_target_id, p_author, p_snapshot, v_reason, v_priority, 'open', false, 'filter', p_cat, false);
    if v_priority = 0 then
      v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', p_space, 'ref', p_target_type || ':' || p_target_id));
    end if;
    return v_fx;
  end $$;
  $f$;
  execute $f$create or replace function public.cm_filter_propose(p_actor uuid, p_kind text, p_term text default null, p_lang text default null, p_category text default null, p_action text default null, p_near_name boolean default false, p_domain text default null, p_site text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_term text := btrim(regexp_replace(lower(normalize(coalesce(p_term, ''), NFKC)), '\s+', ' ', 'g')); v_id bigint;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_global_role(p_actor)) < 1 and not exists (select 1 from public.cm_spaces s where public.cm_rank(public.cm_role_in(s.id, p_actor)) >= 2) then
    perform public.cm_raise('forbidden', jsonb_build_object('reason', 'not_staff'));
  end if;
  if p_kind = 'term' then
    if v_term = '' or p_lang is null or p_lang not in ('en', 'fr', 'es', 'id', 'pt', 'ko') or p_category is null or p_category not in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam')
       or p_action is null or p_action not in ('block', 'hold', 'flag', 'care') then perform public.cm_raise('body_invalid'); end if;
    if exists (select 1 from public.cm_filter_proposals where status = 'pending' and kind = 'term' and term = v_term and lang = p_lang and category = p_category) then perform public.cm_raise('duplicate'); end if;
    insert into public.cm_filter_proposals (kind, by_user, term, lang, category, action, near_name, note) values ('term', p_actor, v_term, p_lang, p_category, p_action, coalesce(p_near_name, false), p_note) returning id into v_id;
  elsif p_kind = 'link' then
    if p_domain is null or not (p_domain ~ '^[a-z0-9.-]+$') then perform public.cm_raise('body_invalid'); end if;
    if exists (select 1 from public.cm_filter_proposals where status = 'pending' and kind = 'link' and domain = p_domain and site_id is not distinct from p_site) then perform public.cm_raise('duplicate'); end if;
    insert into public.cm_filter_proposals (kind, by_user, domain, site_id, note) values ('link', p_actor, p_domain, p_site, p_note) returning id into v_id;
  else
    perform public.cm_raise('body_invalid');
  end if;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, case when p_kind = 'term' then 'filter_update' else 'link_update' end, case when p_kind = 'term' then 'filter' else 'link' end,
                              case when p_kind = 'term' then p_category || ':' || v_term else p_domain end, null, null, null, false, null, null, null, nextval('public.cm_bundle_seq'), jsonb_build_object('proposal', v_id, 'stage', 'proposed'));
  return jsonb_build_object('proposal', public.cm_c04_proposal_view(v_id));
end $$;
  $f$;
  execute $f$create or replace function public.cm_report(p_actor uuid, p_site text, p_target_type text, p_target_id text, p_reason text, p_space bigint default null, p_details text default null, p_notifier jsonb default null, p_ip_hash text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_fx jsonb := '{}'::jsonb;
  v_space public.cm_spaces%rowtype; v_has_space boolean := false; v_author uuid; v_snap jsonb := '{}'::jsonb; v_site text;
  v_tstatus text; v_tbody text; v_tgif jsonb; v_ttitle text; v_tflair text; v_ttext text; v_content boolean := false; v_csp bigint;
  v_prio int; v_tier text; v_cap int; v_retry int; v_rep bigint; v_paused timestamptz;
  v_pband text; v_ponb timestamptz; v_reporters uuid[]; v_u uuid; v_weight int := 0; v_trusted int := 0; v_rule text; v_fast boolean; v_bundle bigint; v_res jsonb; v_cnt int; v_act_id bigint;
begin
  if p_actor is not null then perform public.cm_pre(p_actor); end if;
  if p_reason is null or not (p_reason = any (array['insult','hate','sexual','minor_risk','private_life','sasaeng','spam','spoiler','lyrics','self_harm','illegal','impersonation','other'])) then
    perform public.cm_raise('reason_invalid');
  end if;
  if char_length(coalesce(p_details, '')) > 500 then perform public.cm_raise('too_long', jsonb_build_object('limit', 500)); end if;
  if p_actor is null and (p_notifier is null or p_notifier ->> 'good_faith' is distinct from 'true' or btrim(coalesce(p_notifier ->> 'explanation', '')) = '' or p_ip_hash is null) then
    perform public.cm_raise('body_invalid');
  end if;
  if p_space is not null then
    select * into v_space from public.cm_spaces where id = p_space;
    if not found then perform public.cm_raise('space_not_found'); end if;
    v_has_space := true;
  end if;
  -- the target
  if p_target_type in ('message', 'post', 'comment') then
    if p_target_type = 'message' then select space_id, author_id, status, body, gif into v_csp, v_author, v_tstatus, v_tbody, v_tgif from public.cm_messages where id = p_target_id::bigint;
    elsif p_target_type = 'comment' then select space_id, author_id, status, body, gif into v_csp, v_author, v_tstatus, v_tbody, v_tgif from public.cm_comments where id = p_target_id::bigint;
    else select space_id, author_id, status, title, flair, left(coalesce(body_text, ''), 2000) into v_csp, v_author, v_tstatus, v_ttitle, v_tflair, v_ttext from public.cm_posts where id = p_target_id::bigint;
    end if;
    if v_csp is null then perform public.cm_raise('not_found'); end if;
    select * into v_space from public.cm_spaces where id = v_csp;
    v_has_space := true; v_content := true;
    v_snap := case when p_target_type = 'post' then jsonb_build_object('kind', 'post', 'title', v_ttitle, 'body_text', v_ttext, 'flair', v_tflair)
                   else jsonb_build_object('kind', p_target_type, 'body', v_tbody, 'gif', v_tgif) end;
  elsif p_target_type = 'member' then
    if not exists (select 1 from public.profiles where id = p_target_id::uuid) then perform public.cm_raise('not_found'); end if;
    v_author := p_target_id::uuid;
    v_snap := jsonb_build_object('kind', 'member', 'handle', (select username from public.profiles where id = v_author));
  elsif p_target_type = 'space' then
    select * into v_space from public.cm_spaces where id = p_target_id::bigint;
    if not found then perform public.cm_raise('space_not_found'); end if;
    v_has_space := true;
  elsif p_actor is null and p_target_type = 'url' and char_length(p_target_id) between 1 and 500 then
    v_snap := jsonb_build_object('kind', 'url', 'url', p_target_id);
  else
    perform public.cm_raise('not_found');
  end if;
  v_site := coalesce(case when v_has_space then v_space.site_id end, p_site);
  if p_actor is not null then
    if v_author is not distinct from p_actor then perform public.cm_raise('cannot_report_self'); end if;
    -- F3: the reporter is onboarded, 15 or more, and can read what they report
    select age_band, onboarded_at into v_pband, v_ponb from public.cm_profiles where user_id = p_actor;
    if v_ponb is null then perform public.cm_raise('not_onboarded'); end if;
    if v_pband not in ('15_17', '18p') then perform public.cm_raise('under_age'); end if;
    if p_target_type = 'message' and not public.cm_can_read_channel((select channel_id from public.cm_messages where id = p_target_id::bigint), p_actor) then perform public.cm_raise('not_found'); end if;
    select reports_paused_until into v_paused from public.cm_profiles where user_id = p_actor;
    if v_paused is not null and v_paused > now() then perform public.cm_raise('report_paused', jsonb_build_object('until', public.cm_iso(v_paused))); end if;
    if exists (select 1 from public.cm_reports r where r.reporter_id = p_actor and r.target_type = p_target_type and r.target_id = p_target_id) then perform public.cm_raise('already_reported'); end if;
    v_tier := case when v_has_space and exists (select 1 from public.cm_members m where m.space_id = v_space.id and m.user_id = p_actor and m.status = 'active') then public.cm_tier(v_space.id, p_actor) else 'member' end;
    v_cap := public.cm_limit_num('reportsPerDay', v_tier);
    if v_cap is not null then
      v_retry := public.cm_window_retry(array(select r.created_at from public.cm_reports r where r.reporter_id = p_actor and r.created_at > now() - interval '1 day'), jsonb_build_array(jsonb_build_object('seconds', 86400, 'max', v_cap)));
      if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
    end if;
  end if;
  v_prio := case p_reason when 'minor_risk' then 0 when 'sasaeng' then 0 when 'self_harm' then 0 when 'insult' then 1 when 'hate' then 1 when 'sexual' then 1 when 'illegal' then 1
                          when 'private_life' then 2 when 'spam' then 2 when 'spoiler' then 2 when 'impersonation' then 2 else 3 end;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, notifier, reason, details, priority, status, is_notice, source, filter_category, ip_hash, legal_hold)
  values (v_site, case when v_has_space then v_space.id end, p_target_type, p_target_id, v_author, v_snap, p_actor, case when p_actor is null then p_notifier end, p_reason, p_details, v_prio,
          'open', p_actor is null, case when p_actor is null then 'notice' else 'fan' end, null, case when p_actor is null then p_ip_hash end, p_reason = 'minor_risk')
  returning id into v_rep;
  if v_prio = 0 then
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', case when v_has_space then v_space.id end, 'ref', 'report:' || v_rep));
  end if;
  -- auto-hide while waiting (9.3)
  if p_actor is not null and v_content and v_tstatus = 'visible' and v_has_space then
    select array_agg(distinct r.reporter_id) into v_reporters from public.cm_reports r
     join public.profiles pr on pr.id = r.reporter_id
     where r.source = 'fan' and r.target_type = p_target_type and r.target_id = p_target_id and r.reporter_id is not null
       and r.created_at > now() - interval '24 hours' and pr.created_at <= now() - interval '7 days'
       and exists (select 1 from public.cm_members mm where mm.space_id = v_space.id and mm.user_id = r.reporter_id and mm.status = 'active');
    v_cnt := coalesce(array_length(v_reporters, 1), 0);
    foreach v_u in array coalesce(v_reporters, '{}'::uuid[]) loop
      if public.cm_tier(v_space.id, v_u) = 'trusted' then v_weight := v_weight + 2; v_trusted := v_trusted + 1; else v_weight := v_weight + 1; end if;
    end loop;
    v_fast := p_reason in ('minor_risk', 'sasaeng') and (v_trusted >= 1 or v_cnt >= 2);
    v_rule := case p_reason when 'insult' then 'R1' when 'hate' then 'R1' when 'sexual' then 'R4' when 'minor_risk' then 'R4' when 'private_life' then 'R2' when 'sasaeng' then 'R3'
                            when 'spam' then 'R9' when 'spoiler' then 'R8' when 'lyrics' then 'R7' when 'illegal' then 'LAW' when 'impersonation' then 'R1' else null end;
    if v_rule is null then
      select case r.reason when 'insult' then 'R1' when 'hate' then 'R1' when 'sexual' then 'R4' when 'minor_risk' then 'R4' when 'private_life' then 'R2' when 'sasaeng' then 'R3'
                           when 'spam' then 'R9' when 'spoiler' then 'R8' when 'lyrics' then 'R7' when 'illegal' then 'LAW' when 'impersonation' then 'R1' else null end into v_rule
        from public.cm_reports r
       where r.source = 'fan' and r.target_type = p_target_type and r.target_id = p_target_id and r.reporter_id is not null and r.created_at > now() - interval '24 hours'
         and r.reason not in ('self_harm', 'other')
       order by r.id limit 1;
    end if;
    if (v_weight >= 3 or v_fast) and v_rule is not null then
      v_bundle := nextval('public.cm_bundle_seq');
      v_res := public.cm_mod_apply(null, 'system', v_space.site_id, v_space.id, 'hide', p_target_type, p_target_id, v_author, v_rule,
                                   'Hidden automatically after ' || v_cnt || case when v_cnt = 1 then ' report' else ' reports' end || ', waiting for a moderator.', true, null, v_rep, null, v_bundle,
                                   '{"auto": true}'::jsonb, v_fx);
      v_fx := v_res -> 'fx';
      update public.cm_reports set action_id = (v_res ->> 'id')::bigint where id = v_rep;
      if public.cm_notify(v_author, 'cm_mod', v_space.site_id, 'mod:bundle:' || v_bundle, null, 'bundle:' || v_bundle, jsonb_build_object('bundle_id', v_bundle, 'space_id', v_space.id), false, null) then
        v_fx := public.cm_fx_add(v_fx, 'pings', jsonb_build_object('user_id', v_author, 'type', 'cm_mod'));
      end if;
    end if;
  end if;
  return jsonb_build_object('report_id', v_rep, 'reference', 'N-' || to_char(now() at time zone 'UTC', 'YYMM') || '-' || lpad(v_rep::text, 4, '0'), 'hidden', v_bundle is not null, 'bundle_id', v_bundle, 'effects', v_fx);
end $$;
  $f$;
  end if;

  drop trigger if exists cm_automod_decisions_append_only on public.cm_automod_decisions;
  drop table if exists public.cm_legacy_screen;
  drop table if exists public.cm_automod_decisions;
  drop table if exists public.cm_automod_settings;
  drop table if exists public.cm_automod_rules;
  for r in select p.oid::regprocedure::text as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
              and p.proname = any (array['cm_automod_int', 'cm_automod_is_night', 'cm_automod_log', 'cm_automod_escalate', 'cm_automod_purge', 'cm_automod_rule_set', 'cm_automod_overview', 'cm_automod_decisions_append_only']) loop
    execute format('drop function if exists %s', r.sig);
  end loop;
  if to_regclass('public.cm_filter_terms') is not null then
    alter table public.cm_filter_terms drop constraint if exists cm_filter_terms_mode_check;
    alter table public.cm_filter_terms drop column if exists mode;
  end if;

  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\_automod\_%')
     or to_regclass('public.cm_automod_rules') is not null or to_regclass('public.cm_legacy_screen') is not null or to_regclass('public.cm_automod_decisions') is not null then
    raise exception 'AM01 rollback self-check: something is still there';
  end if;
end $am01r$;
