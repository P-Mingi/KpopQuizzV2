-- AM01-automod.sql (AUTOMOD-1, lane CMA: the database side of the automatic moderation)
--
-- What:   adds, on top of C04: the column cm_filter_terms.mode (on, shadow, off; default on); the four new filter categories grooming, doxxing, scam and rumour
--         in the category checks of cm_filter_terms, cm_filter_hits, cm_reports.filter_category and cm_filter_proposals (drop and re-add, NOT VALID: AM01v-validate.sql
--         validates them in its own paste); the tables cm_automod_rules (the mode overrides of the rule registry), cm_automod_settings (night window, report tenure,
--         daily minor_risk cap; seeded), cm_automod_decisions (the append-only journal of the engine: no text, 730 days, legal_hold kept) and cm_legacy_screen (the
--         verdicts of the owner-run legacy screen, read by C08); and the functions cm_automod_is_night, cm_automod_log, cm_automod_escalate, cm_automod_purge,
--         cm_automod_rule_set, cm_automod_overview (all service role only) and the internal helper cm_automod_int.
--         It replaces, with the same signatures (create or replace), four functions of earlier files: cm_filter_report (C04) and cm_c03_filter_row (C03) file a queue row
--         for EVERY category (MOD11: abuse to insult P1, sexual_idol to sexual P1, grooming to minor_risk P0, doxxing to private_life P1, scam to spam P2, rumour to
--         other P2) and every P0 filter row except self_harm is under legal_hold (MOD9, AM1-05); cm_filter_propose (C04) accepts the new categories; cm_report (C04) lets fans of 13 and 14
--         report (MOD12), puts every P0 report except self_harm under legal_hold (MOD9, AM1-05), counts for the auto-hide only a reporter who has been a member of the space for
--         report_tenure_days (not the age of the quiz account) and at most minor_risk_reports_per_day minor_risk and as many sasaeng reports of one reporter per day (MOD8, AM1-04), and hides
--         at once on ONE minor_risk or sasaeng report at night (MOD2; self_harm and other still never hide).
--         cm_send, cm_post_create, cm_post_edit, cm_comment_create and cm_comment_edit need no change: they pass p_hold and p_flag to cm_filter_report or
--         cm_c03_filter_row without any list of categories, so the widened mapping reaches them.
-- Why:    docs/challenge/2026-12-13/automod (prototype.md, architecture.md section 1 and 4, listes/regles.md section 8). Every rule and term row born in AUTOMOD-1
--         starts in shadow; the owner turns them on one by one (cm_automod_rule_set, cm_filter_terms.mode).
-- Rows:   inserts 3 cm_automod_settings rows (night = {"day_start": "08:00", "day_end": "24:00", "tz": "Europe/Paris"}, report_tenure_days = 7,
--         minor_risk_reports_per_day = 3); nothing else is inserted and no existing row is changed. Existing cm_filter_terms rows get mode 'on'.
--         cm_automod_decisions keeps author_id as a plain uuid (no foreign key, like cm_mod_actions: it is append-only) for 730 days; C07's erasure does not touch it.
-- Needs:  C01 to C04 (the owner pastes it after C07, see README.md). Not C05: nothing here calls it, but C05's rollback refuses while this file is applied.
-- WHEN:   apply by the owner after a backup, never between 23:50 and 00:30 UTC (the block refuses to run then), then AM01v-validate.sql in its own paste, then AM02-terms.sql, then the Verify lines.
-- Verify: select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_automod_rules','cm_automod_settings','cm_automod_decisions','cm_legacy_screen') and relrowsecurity;   expect 4
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode';   expect 1
-- Verify: select count(*) from pg_constraint where connamespace = 'public'::regnamespace and conname in ('cm_filter_terms_category_check','cm_filter_hits_category_check','cm_reports_filter_category_check','cm_filter_proposals_category_check') and pg_get_constraintdef(oid) like '%''rumour''%';   expect 4
-- Verify: select value ->> 'tz', value ->> 'day_start', value ->> 'day_end' from public.cm_automod_settings where key = 'night';   expect Europe/Paris, 08:00, 24:00
-- Verify: select public.cm_automod_is_night('2026-12-14 12:00:00+01'), public.cm_automod_is_night('2026-12-14 01:30:00+01'), public.cm_automod_is_night('2026-12-14 23:59:00+01');   expect f, t, f
-- Verify: select has_function_privilege('authenticated', 'public.cm_automod_log(jsonb)', 'execute'), has_function_privilege('anon', 'public.cm_automod_purge()', 'execute'), has_function_privilege('service_role', 'public.cm_automod_escalate(text,bigint,uuid,text,text,text,jsonb)', 'execute');   expect f, f, t
-- Verify: select pg_get_functiondef('public.cm_report(uuid,text,text,text,text,bigint,text,jsonb,text)'::regprocedure) like '%''13_14'', ''15_17'', ''18p''%' and pg_get_functiondef('public.cm_report(uuid,text,text,text,text,bigint,text,jsonb,text)'::regprocedure) like '%cm_automod_is_night()%';   expect t
-- Verify: select count(*) from pg_trigger where tgname = 'cm_automod_decisions_append_only' and tgrelid = 'public.cm_automod_decisions'::regclass;   expect 1
-- Undo:   AM01-automod.rollback.sql (refused while AM02 is applied, while a mode other than on is set, while a row of a new category exists, or while cm_automod_decisions or cm_legacy_screen holds a row)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $am01$
declare
  r record; v_oid oid;
begin
  -- AM1-11: the daily jobs run 23:50 to 00:30 UTC; this block refuses to run in that window.
  if (now() at time zone 'UTC')::time >= time '23:50' or (now() at time zone 'UTC')::time < time '00:30' then
    raise exception 'AM01: refused between 23:50 and 00:30 UTC (the daily jobs run then); paste it again after 00:30 UTC';
  end if;
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.cm_filter_terms') is null or to_regclass('public.cm_filter_hits') is null or to_regclass('public.cm_reports') is null or to_regclass('public.cm_filter_proposals') is null then
    raise exception 'AM01: C04 is not applied';
  end if;
  if to_regclass('public.cm_mod_actions') is null or to_regclass('public.cm_members') is null or to_regclass('public.cm_spaces') is null or to_regclass('public.cm_posts') is null then
    raise exception 'AM01: C01 to C03 are not applied';
  end if;
  if to_regprocedure('public.cm_report(uuid,text,text,text,text,bigint,text,jsonb,text)') is null
     or to_regprocedure('public.cm_filter_report(text,bigint,text,text,uuid,text,jsonb,jsonb)') is null
     or to_regprocedure('public.cm_filter_propose(uuid,text,text,text,text,text,boolean,text,text,text)') is null
     or to_regprocedure('public.cm_c03_filter_row(text,bigint,text,text,uuid,text,jsonb,jsonb,text,integer)') is null then
    raise exception 'AM01: the functions of C03 and C04 this file replaces are missing';
  end if;
  if to_regprocedure('public.cm_raise(text,jsonb)') is null or to_regprocedure('public.cm_grant_fn(text,text)') is null or to_regprocedure('public.cm_fx_add(jsonb,text,jsonb)') is null
     or to_regprocedure('public.cm_c04_audit(uuid,text,text,bigint,text,text,text,uuid,text,text,boolean,integer,bigint,bigint,bigint,jsonb)') is null then
    raise exception 'AM01: the helpers of C01 and C04 are missing';
  end if;
  if to_regclass('public.cm_bundle_seq') is null then raise exception 'AM01: public.cm_bundle_seq is missing (C01)'; end if;

  -- The mode of a term row.
  alter table public.cm_filter_terms add column if not exists mode text not null default 'on';
  if not exists (select 1 from pg_constraint where conname = 'cm_filter_terms_mode_check' and conrelid = 'public.cm_filter_terms'::regclass) then
    alter table public.cm_filter_terms add constraint cm_filter_terms_mode_check check (mode in ('on', 'shadow', 'off'));
  end if;

  -- The four new categories, added to the category checks WITHOUT touching the existing rows: drop and re-add the named check NOT VALID (AM01v validates it).
  -- A second run finds 'rumour' in the definition and changes nothing.
  for r in select * from (values
      ('cm_filter_terms', 'cm_filter_terms_category_check', 'category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour']),
      ('cm_filter_hits', 'cm_filter_hits_category_check', 'category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'link', 'gif_term', 'grooming', 'doxxing', 'scam', 'rumour']),
      ('cm_reports', 'cm_reports_filter_category_check', 'filter_category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour']),
      ('cm_filter_proposals', 'cm_filter_proposals_category_check', 'category', array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'])
    ) as t(tbl, cname, col, cats) loop
    select c.oid into v_oid from pg_constraint c where c.conname = r.cname and c.conrelid = ('public.' || r.tbl)::regclass;
    if v_oid is null then raise exception 'AM01: the check % of % is missing (C04)', r.cname, r.tbl; end if;
    if pg_get_constraintdef(v_oid) not like '%''rumour''%' then
      execute format('alter table public.%I drop constraint %I', r.tbl, r.cname);
      execute format('alter table public.%I add constraint %I check (%I in (%s)) not valid', r.tbl, r.cname, r.col, (select string_agg(quote_literal(x), ', ' order by o) from unnest(r.cats) with ordinality as u(x, o)));
    end if;
  end loop;

  -- Tables.
  if to_regclass('public.cm_automod_rules') is null then
    create table public.cm_automod_rules (
      id text primary key constraint cm_automod_rules_id_check check (id ~ '^[a-z][a-z0-9_]{0,62}$'),
      mode text not null constraint cm_automod_rules_mode_check check (mode in ('on', 'shadow', 'off')),
      note text constraint cm_automod_rules_note_check check (char_length(note) <= 500),
      updated_by uuid constraint cm_automod_rules_updated_by_fkey references public.profiles(id) on delete set null,
      updated_at timestamptz not null default now()
    );
  end if;

  if to_regclass('public.cm_automod_settings') is null then
    create table public.cm_automod_settings (
      key text primary key constraint cm_automod_settings_key_check check (key ~ '^[a-z][a-z0-9_]{0,62}$'),
      value jsonb not null,
      updated_by uuid constraint cm_automod_settings_updated_by_fkey references public.profiles(id) on delete set null,
      updated_at timestamptz not null default now()
    );
  end if;
  insert into public.cm_automod_settings (key, value) values
    ('night', '{"day_start": "08:00", "day_end": "24:00", "tz": "Europe/Paris"}'::jsonb),
    ('report_tenure_days', '7'::jsonb),
    ('minor_risk_reports_per_day', '3'::jsonb)
  on conflict (key) do nothing;

  if to_regclass('public.cm_automod_decisions') is null then
    create table public.cm_automod_decisions (
      id bigint generated always as identity primary key,
      at timestamptz not null default now(),
      site_id text,
      space_id bigint,
      surface text not null constraint cm_automod_decisions_surface_check check (char_length(surface) between 1 and 40),
      target_type text constraint cm_automod_decisions_target_type_check check (char_length(target_type) <= 40),
      target_id text constraint cm_automod_decisions_target_id_check check (char_length(target_id) <= 80),
      author_id uuid,
      verdict text not null constraint cm_automod_decisions_verdict_check check (verdict in ('pass', 'block', 'hold', 'flag', 'care')),
      effect text constraint cm_automod_decisions_effect_check check (char_length(effect) <= 40),
      rules jsonb not null default '[]'::jsonb constraint cm_automod_decisions_rules_check check (jsonb_typeof(rules) = 'array' and char_length(rules::text) <= 4000),
      engine_version text constraint cm_automod_decisions_engine_version_check check (char_length(engine_version) <= 40),
      night boolean not null default false,
      spans jsonb not null default '[]'::jsonb constraint cm_automod_decisions_spans_check check (jsonb_typeof(spans) = 'array' and char_length(spans::text) <= 4000),
      legal_hold boolean not null default false
    );
  end if;
  create index if not exists cm_automod_decisions_at_idx on public.cm_automod_decisions (at);
  create index if not exists cm_automod_decisions_author_idx on public.cm_automod_decisions (author_id, at desc) where author_id is not null;

  if to_regclass('public.cm_legacy_screen') is null then
    create table public.cm_legacy_screen (
      source_table text not null constraint cm_legacy_screen_source_table_check check (char_length(source_table) between 1 and 64),
      source_id text not null constraint cm_legacy_screen_source_id_check check (char_length(source_id) between 1 and 64),
      verdict text not null constraint cm_legacy_screen_verdict_check check (verdict in ('pass', 'hold', 'flag', 'block')),
      category text constraint cm_legacy_screen_category_check check (category in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour')),
      reason text constraint cm_legacy_screen_reason_check check (char_length(reason) <= 200),
      screened_at timestamptz not null default now(),
      primary key (source_table, source_id)
    );
  end if;

  -- Append-only journal: only cm_automod_purge (which sets cm.automod_purge for its own statement) may delete.
  execute $f$
    create or replace function public.cm_automod_decisions_append_only() returns trigger language plpgsql security definer set search_path = public as $$
    begin
      if coalesce(current_setting('cm.automod_purge', true), '') = 'on' then
        if tg_op = 'DELETE' then return old; end if;
        return new;
      end if;
      perform public.cm_raise('forbidden', jsonb_build_object('reason', 'append_only'));
      return null;
    end $$;
  $f$;
  if not exists (select 1 from pg_trigger where tgname = 'cm_automod_decisions_append_only' and tgrelid = 'public.cm_automod_decisions'::regclass) then
    create trigger cm_automod_decisions_append_only before update or delete on public.cm_automod_decisions for each row execute function public.cm_automod_decisions_append_only();
  end if;

  -- Row level security: nothing is readable or writable by a browser role; the service role reads and writes through the functions below.
  alter table public.cm_automod_rules enable row level security;
  alter table public.cm_automod_settings enable row level security;
  alter table public.cm_automod_decisions enable row level security;
  alter table public.cm_legacy_screen enable row level security;
  revoke all on table public.cm_automod_rules, public.cm_automod_settings, public.cm_automod_decisions, public.cm_legacy_screen from public, anon, authenticated;

  -- Functions.
  execute $f$create or replace function public.cm_automod_int(p_key text, p_default int)
returns int language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  select value into v from public.cm_automod_settings where key = p_key;
  if v is null or jsonb_typeof(v) <> 'number' then return p_default; end if;
  return greatest(0, round((v #>> '{}')::numeric)::int);
exception when others then
  return p_default;
end $$;
  $f$;

  -- Night = outside the moderators' day window (cm_automod_settings.night), in the time zone of the setting. A missing or broken setting means 08:00 to 24:00 Europe/Paris.
  execute $f$create or replace function public.cm_automod_is_night(p_at timestamptz default now())
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_tz text; v_start time; v_end time; v_t time;
begin
  select value into v from public.cm_automod_settings where key = 'night';
  begin
    v_tz := coalesce(v ->> 'tz', 'Europe/Paris');
    v_start := coalesce(v ->> 'day_start', '08:00')::time;
    v_end := coalesce(v ->> 'day_end', '24:00')::time;
    v_t := (coalesce(p_at, now()) at time zone v_tz)::time;
  exception when others then
    v_start := time '08:00'; v_end := time '24:00'; v_t := (coalesce(p_at, now()) at time zone 'Europe/Paris')::time;
  end;
  if v_start = v_end then return false; end if;
  if v_start < v_end then return not (v_t >= v_start and v_t < v_end); end if;
  return not (v_t >= v_start or v_t < v_end);
end $$;
  $f$;

  -- The journal: p_rows is a JSON array of at most 500 objects (site_id, space_id, surface, target_type, target_id, author_id, verdict, effect, rules, engine_version,
  -- night, spans, legal_hold); the time is now(). One bad row refuses the whole batch (cm:body_invalid). There is no text in a row.
  execute $f$create or replace function public.cm_automod_log(p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then perform public.cm_raise('body_invalid'); end if;
  if exists (select 1 from jsonb_array_elements(p_rows) e where jsonb_typeof(e) <> 'object') then perform public.cm_raise('body_invalid'); end if;
  insert into public.cm_automod_decisions (site_id, space_id, surface, target_type, target_id, author_id, verdict, effect, rules, engine_version, night, spans, legal_hold)
  select e ->> 'site_id', nullif(e ->> 'space_id', '')::bigint, e ->> 'surface', e ->> 'target_type', e ->> 'target_id', nullif(e ->> 'author_id', '')::uuid, e ->> 'verdict', e ->> 'effect',
         coalesce(e -> 'rules', '[]'::jsonb), e ->> 'engine_version', coalesce((e ->> 'night')::boolean, false), coalesce(e -> 'spans', '[]'::jsonb), coalesce((e ->> 'legal_hold')::boolean, false)
           and not (jsonb_typeof(e -> 'rules') = 'array' and jsonb_array_length(e -> 'rules') > 0 and not exists (select 1 from jsonb_array_elements(e -> 'rules') x where x ->> 'category' is distinct from 'self_harm'))
    from jsonb_array_elements(p_rows) e;
  get diagnostics v_n = row_count;
  return v_n;
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range or datatype_mismatch then
  perform public.cm_raise('body_invalid');
  return 0;
end $$;
  $f$;

  -- A refused text that must still reach a human: a P0 report, source filter, under legal hold, with the p0 alert. The snapshot carries the evidence.
  execute $f$create or replace function public.cm_automod_escalate(p_site text, p_space bigint, p_author uuid, p_category text, p_reason text, p_surface text, p_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_fx jsonb := '{}'::jsonb;
begin
  if p_site is null or not exists (select 1 from public.sites where id = p_site) or p_author is null then perform public.cm_raise('body_invalid'); end if;
  if p_category is null or not (p_category = any (array['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'])) then perform public.cm_raise('body_invalid'); end if;
  if p_reason is null or not (p_reason = any (array['insult', 'hate', 'sexual', 'minor_risk', 'private_life', 'sasaeng', 'spam', 'spoiler', 'lyrics', 'self_harm', 'illegal', 'impersonation', 'other'])) then perform public.cm_raise('body_invalid'); end if;
  if p_space is not null and not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, notifier, reason, details, priority, status, is_notice, source, filter_category, ip_hash, legal_hold)
  values (p_site, p_space, 'member', p_author::text, p_author,
          jsonb_build_object('kind', 'escalation', 'surface', left(coalesce(p_surface, ''), 40)) || coalesce(p_snapshot, '{}'::jsonb), null, null, p_reason, null, 0, 'open', false, 'filter', p_category, null, p_category <> 'self_harm' and p_reason <> 'self_harm')
  returning id into v_id;
  v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', p_space, 'ref', 'report:' || v_id));
  return jsonb_build_object('report_id', v_id, 'effects', v_fx);
end $$;
  $f$;

  -- Retention: 730 days, a row under legal_hold is kept. The only code that may delete from the journal.
  execute $f$create or replace function public.cm_automod_purge()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n int; v_kept bigint;
begin
  perform set_config('cm.automod_purge', 'on', true);
  with d as (delete from public.cm_automod_decisions where at < now() - interval '730 days' and not legal_hold returning 1) select count(*) into v_n from d;
  perform set_config('cm.automod_purge', 'off', true);
  select count(*) into v_kept from public.cm_automod_decisions where legal_hold and at < now() - interval '730 days';
  return jsonb_build_object('deleted', v_n, 'kept_legal_hold', v_kept);
end $$;
  $f$;

  -- The owner or a global admin sets the mode of a rule of the registry; the change is written to the audit log.
  execute $f$create or replace function public.cm_automod_rule_set(p_actor uuid, p_id text, p_mode text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id text := lower(btrim(coalesce(p_id, ''))); v_prev text; v_row public.cm_automod_rules%rowtype;
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  if v_id !~ '^[a-z][a-z0-9_]{0,62}$' or p_mode is null or p_mode not in ('on', 'shadow', 'off') then perform public.cm_raise('body_invalid'); end if;
  if char_length(coalesce(p_note, '')) > 500 then perform public.cm_raise('too_long', jsonb_build_object('limit', 500)); end if;
  select mode into v_prev from public.cm_automod_rules where id = v_id;
  insert into public.cm_automod_rules (id, mode, note, updated_by, updated_at) values (v_id, p_mode, p_note, p_actor, now())
  on conflict (id) do update set mode = excluded.mode, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at
  returning * into v_row;
  perform public.cm_c04_audit(p_actor, public.cm_c04_actor_role(null, p_actor), 'kpop', null, 'filter_update', 'filter', 'rule:' || v_id, null, null, p_note, false, null, null, null, nextval('public.cm_bundle_seq'),
                              jsonb_build_object('rule', v_id, 'mode', p_mode, 'previous', v_prev));
  return jsonb_build_object('ok', true, 'rule', jsonb_build_object('id', v_row.id, 'mode', v_row.mode, 'note', v_row.note, 'updated_at', public.cm_iso(v_row.updated_at)));
end $$;
  $f$;

  -- The console: the overrides and, per rule and mode, how many decisions of the last 7 days listed it.
  execute $f$create or replace function public.cm_automod_overview(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm_pre(p_actor);
  if public.cm_rank(public.cm_role_in(null, p_actor)) < 4 then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
  return jsonb_build_object(
    'rules', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'mode', r.mode, 'note', r.note, 'updated_at', public.cm_iso(r.updated_at)) order by r.id) from public.cm_automod_rules r), '[]'::jsonb),
    'counts', coalesce((select jsonb_agg(jsonb_build_object('rule_id', q.rule_id, 'mode', q.mode, 'n_7d', q.n) order by q.rule_id, q.mode)
                          from (select x ->> 'id' as rule_id, x ->> 'mode' as mode, count(distinct d.id)::int as n
                                  from public.cm_automod_decisions d, jsonb_array_elements(d.rules) x
                                 where d.at > now() - interval '7 days' and x ->> 'id' is not null group by 1, 2) q), '[]'::jsonb));
end $$;
  $f$;

  execute $f$create or replace function public.cm_filter_report(p_site text, p_space bigint, p_target_type text, p_target_id text, p_author uuid, p_category text, p_snapshot jsonb, p_fx jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_fx jsonb := coalesce(p_fx, '{}'::jsonb); v_reason text; v_prio int;
begin
  -- MOD11: every filter category files a queue row. MOD9: a P0 row (sasaeng, grooming) is under legal hold; AM1-05: self_harm is P0 for the alert but never under legal hold.
  select m.reason, m.prio into v_reason, v_prio from (values
    ('private_life', 'private_life', 2), ('sasaeng', 'sasaeng', 0), ('contact', 'other', 1), ('self_harm', 'self_harm', 0), ('lyrics', 'lyrics', 3), ('spam', 'spam', 2),
    ('abuse', 'insult', 1), ('sexual_idol', 'sexual', 1), ('grooming', 'minor_risk', 0), ('doxxing', 'private_life', 1), ('scam', 'spam', 2), ('rumour', 'other', 2)
  ) as m(cat, reason, prio) where m.cat = p_category;
  if v_reason is null then return v_fx; end if;
  insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reporter_id, notifier, reason, details, priority, status, is_notice, source, filter_category, ip_hash, legal_hold)
  values (p_site, p_space, p_target_type, p_target_id, p_author, coalesce(p_snapshot, '{}'::jsonb), null, null, v_reason, null, v_prio, 'open', false, 'filter', p_category, null, v_prio = 0 and p_category <> 'self_harm');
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
      -- MOD11: every filter category files a queue row. MOD9: a P0 row (sasaeng, grooming) is under legal hold; AM1-05: self_harm is P0 for the alert but never under legal hold.
      select m.reason, m.priority into v_reason, v_priority from (values
        ('private_life', 'private_life', 2), ('sasaeng', 'sasaeng', 0), ('contact', 'other', 1), ('self_harm', 'self_harm', 0), ('lyrics', 'lyrics', 3), ('spam', 'spam', 2),
    ('abuse', 'insult', 1), ('sexual_idol', 'sexual', 1), ('grooming', 'minor_risk', 0), ('doxxing', 'private_life', 1), ('scam', 'spam', 2), ('rumour', 'other', 2)
      ) as m(cat, reason, priority) where m.cat = p_cat;
      if v_reason is null then return v_fx; end if;
    end if;
    insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reason, priority, status, is_notice, source, filter_category, legal_hold)
    values (p_site, p_space, p_target_type, p_target_id, p_author, p_snapshot, v_reason, v_priority, 'open', false, 'filter', p_cat, coalesce(v_priority = 0 and p_cat <> 'self_harm', false));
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
    if v_term = '' or p_lang is null or p_lang not in ('en', 'fr', 'es', 'id', 'pt', 'ko') or p_category is null or p_category not in ('abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour')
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
  v_pband text; v_ponb timestamptz; v_reporters uuid[]; v_u uuid; v_weight int := 0; v_trusted int := 0; v_rule text; v_fast boolean; v_bundle bigint; v_res jsonb; v_cnt int; v_act_id bigint; v_night boolean := false; v_tenure int; v_mrcap int;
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
    -- F3 and MOD12: the reporter is onboarded, 13 or more, and can read what they report
    select age_band, onboarded_at into v_pband, v_ponb from public.cm_profiles where user_id = p_actor;
    if v_ponb is null then perform public.cm_raise('not_onboarded'); end if;
    if v_pband not in ('13_14', '15_17', '18p') then perform public.cm_raise('under_age'); end if;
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
          'open', p_actor is null, case when p_actor is null then 'notice' else 'fan' end, null, case when p_actor is null then p_ip_hash end, v_prio = 0 and p_reason <> 'self_harm')
  returning id into v_rep;
  if v_prio = 0 then
    v_fx := public.cm_fx_add(v_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', case when v_has_space then v_space.id end, 'ref', 'report:' || v_rep));
  end if;
  -- MOD9: a P0 report (minor_risk, sasaeng) is under legal hold. AM1-05: not a self_harm one, a help card is no evidence and is kept like any other row.
  -- auto-hide while waiting (9.3)
  if p_actor is not null and v_content and v_tstatus = 'visible' and v_has_space then
    v_tenure := public.cm_automod_int('report_tenure_days', 7);
    v_mrcap := public.cm_automod_int('minor_risk_reports_per_day', 3);
    v_night := public.cm_automod_is_night();
    -- MOD8: a reporter counts only when a member of this space for report_tenure_days (not the age of the quiz account), and a minor_risk or sasaeng report counts
    -- only among the first minor_risk_reports_per_day reports of that reason of its reporter in the last day (AM1-04: sasaeng shares the one setting, each reason
    -- counted on its own, so one reporter cannot hide many messages at night by filing many reports).
    select array_agg(distinct r.reporter_id) into v_reporters from public.cm_reports r
     where r.source = 'fan' and r.target_type = p_target_type and r.target_id = p_target_id and r.reporter_id is not null
       and r.created_at > now() - interval '24 hours'
       and exists (select 1 from public.cm_members mm where mm.space_id = v_space.id and mm.user_id = r.reporter_id and mm.status = 'active' and mm.joined_at <= now() - make_interval(days => v_tenure))
       and (r.reason not in ('minor_risk', 'sasaeng') or (select count(*) from public.cm_reports q where q.reporter_id = r.reporter_id and q.reason = r.reason and q.id <= r.id and q.created_at > now() - interval '1 day') <= v_mrcap);
    v_cnt := coalesce(array_length(v_reporters, 1), 0);
    foreach v_u in array coalesce(v_reporters, '{}'::uuid[]) loop
      if public.cm_tier(v_space.id, v_u) = 'trusted' then v_weight := v_weight + 2; v_trusted := v_trusted + 1; else v_weight := v_weight + 1; end if;
    end loop;
    -- MOD2: at night ONE counted report of minor_risk or sasaeng hides at once, waiting for a moderator.
    v_fast := p_reason in ('minor_risk', 'sasaeng') and (v_trusted >= 1 or v_cnt >= 2 or (v_night and p_actor = any (coalesce(v_reporters, '{}'::uuid[]))));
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

  -- Grants: the service role only (the browser roles never reach the automatic moderation).
  perform public.cm_grant_fn('cm_automod_is_night', 'service');
  perform public.cm_grant_fn('cm_automod_log', 'service');
  perform public.cm_grant_fn('cm_automod_escalate', 'service');
  perform public.cm_grant_fn('cm_automod_purge', 'service');
  perform public.cm_grant_fn('cm_automod_rule_set', 'service');
  perform public.cm_grant_fn('cm_automod_overview', 'service');
  perform public.cm_grant_fn('cm_automod_int', 'none');
  perform public.cm_grant_fn('cm_automod_decisions_append_only', 'none');
  perform public.cm_grant_fn('cm_filter_report', 'none');
  perform public.cm_grant_fn('cm_c03_filter_row', 'none');
  perform public.cm_grant_fn('cm_filter_propose', 'service');
  perform public.cm_grant_fn('cm_report', 'service');

  -- Self-check.
  if (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('cm_automod_rules', 'cm_automod_settings', 'cm_automod_decisions', 'cm_legacy_screen') and relrowsecurity) <> 4 then
    raise exception 'AM01 self-check: the four tables must have row level security';
  end if;
  if (select count(*) from public.cm_automod_settings where key in ('night', 'report_tenure_days', 'minor_risk_reports_per_day')) <> 3 then raise exception 'AM01 self-check: a setting is missing'; end if;
  if (select count(*) from pg_constraint where connamespace = 'public'::regnamespace and conname in ('cm_filter_terms_category_check', 'cm_filter_hits_category_check', 'cm_reports_filter_category_check', 'cm_filter_proposals_category_check')
         and pg_get_constraintdef(oid) like '%''rumour''%') <> 4 then
    raise exception 'AM01 self-check: a category check was not widened';
  end if;
  if has_function_privilege('authenticated', 'public.cm_automod_log(jsonb)', 'execute') or has_function_privilege('anon', 'public.cm_automod_purge()', 'execute')
     or has_function_privilege('authenticated', 'public.cm_automod_rule_set(uuid,text,text,text)', 'execute') or has_function_privilege('anon', 'public.cm_automod_overview(uuid)', 'execute') then
    raise exception 'AM01 self-check: an automod function is executable by a browser role';
  end if;
  if not has_function_privilege('service_role', 'public.cm_automod_log(jsonb)', 'execute') or not has_function_privilege('service_role', 'public.cm_automod_escalate(text,bigint,uuid,text,text,text,jsonb)', 'execute') then
    raise exception 'AM01 self-check: a grant is missing';
  end if;
  if pg_get_functiondef('public.cm_report(uuid,text,text,text,text,bigint,text,jsonb,text)'::regprocedure) not like '%cm_automod_is_night()%'
     or pg_get_functiondef('public.cm_filter_report(text,bigint,text,text,uuid,text,jsonb,jsonb)'::regprocedure) not like '%''grooming''%'
     or pg_get_functiondef('public.cm_c03_filter_row(text,bigint,text,text,uuid,text,jsonb,jsonb,text,integer)'::regprocedure) not like '%''grooming''%' then
    raise exception 'AM01 self-check: a replaced function does not carry the new body';
  end if;
end $am01$;
