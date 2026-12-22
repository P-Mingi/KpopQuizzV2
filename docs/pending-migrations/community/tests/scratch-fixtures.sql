-- scratch-fixtures.sql: what LC01 needs on a branch that has no production data (o1-scratch). NEVER on production, never on o1-dev.
-- Adds, only when missing: the groups bts and stray-kids (kpop), and a profile named mingi (a fixture fan, not a real account).
-- Idempotent. Needed before launch/LC01-launch-spaces.sql and tests/c07-erase.sql on a scratch branch.
-- o1-transaction: single

do $f$
declare v uuid;
begin
  perform set_config('lock_timeout', '5s', true);
  insert into public.groups (name, slug, fandom_name, display_color, text_color, site_id)
  select x.name, x.slug, x.fandom, '#7c3aed', '#ffffff', 'kpop'
    from (values ('BTS', 'bts', 'ARMY'), ('Stray Kids', 'stray-kids', 'STAY')) as x(name, slug, fandom)
   where not exists (select 1 from public.groups g where g.slug = x.slug);
  if not exists (select 1 from public.profiles where username = 'mingi') then
    v := gen_random_uuid();
    insert into auth.users (id, email, raw_user_meta_data) values (v, 'cm-fixture-mingi-' || v || '@example.test', jsonb_build_object('preferred_username', 'mingi'));
    insert into public.profiles (id, username) values (v, 'mingi') on conflict (id) do nothing;
  end if;
end $f$;
