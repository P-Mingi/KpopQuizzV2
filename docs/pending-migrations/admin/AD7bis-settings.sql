-- AD7bis-settings.sql (lane ADMIN AD-7 bis). Run once in the Supabase SQL Editor, the whole file.
--
-- What:   one new table, public.admin_settings: the on/off switches of the admin panel. Additive: nothing existing is
--         changed. The keys are a fixed list (the four Discord rooms); a new switch needs a new SQL file.
--         A missing table or a missing row means "on", so applying this file changes no behaviour.
-- Rows:   none written.
-- Access: RLS on, no policy, nothing for anon or authenticated. The server reads and writes it with the service key
--         (select, insert, update; no delete), a write only after requireAdmin.
-- Refused: between 23:50 and 00:30 UTC, and if public.admin_settings already exists (a second run changes nothing).
-- Undo:   AD7bis-settings.rollback.sql.
--
-- Verify: select relrowsecurity from pg_class where oid = 'public.admin_settings'::regclass;   expect true
-- Verify: select count(*) from pg_policy where polrelid = 'public.admin_settings'::regclass;   expect 0
-- Verify: select count(*) from unnest(array['anon', 'authenticated']) r where has_table_privilege(r, 'public.admin_settings', 'select, insert, update, delete, truncate, references, trigger');   expect 0
-- Verify: select has_table_privilege('service_role', 'public.admin_settings', 'select') and has_table_privilege('service_role', 'public.admin_settings', 'insert') and has_table_privilege('service_role', 'public.admin_settings', 'update');   expect true
-- Verify: select has_table_privilege('service_role', 'public.admin_settings', 'delete, truncate, references, trigger');   expect false
-- Verify: select count(*) from public.admin_settings;   expect 0

do $ad7b$
declare
  v_utc time := (clock_timestamp() at time zone 'utc')::time;
begin
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'AD7bis: refused between 23:50 and 00:30 UTC (nightly tasks), run it later';
  end if;
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.admin_settings') is not null then
    raise exception 'AD7bis: public.admin_settings already exists, nothing was changed (already applied?)';
  end if;

  create table public.admin_settings (
    key text constraint admin_settings_pkey primary key
      constraint admin_settings_key_check check (key in ('discord.urgent', 'discord.queue', 'discord.partners', 'discord.daily')),
    enabled boolean not null,
    updated_at timestamptz not null default now(),
    updated_by uuid
  );
  alter table public.admin_settings enable row level security;
  revoke all on table public.admin_settings from public, anon, authenticated, service_role;
  grant select, insert, update on table public.admin_settings to service_role;
  raise notice 'AD7bis: done';
end
$ad7b$;
