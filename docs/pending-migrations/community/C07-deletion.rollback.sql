-- C07-deletion.rollback.sql: drops the deletion trigger and its two functions. Rows a deletion already wiped stay wiped (nothing can bring them back).
-- o1-transaction: single, ONE DO block.

do $cm07r$
begin
  perform set_config('lock_timeout', '5s', true);

  drop trigger if exists cm_profiles_before_delete on public.profiles;
  drop function if exists public.cm_profiles_before_delete();
  drop function if exists public.cm_erase_user(uuid);
  if exists (select 1 from pg_trigger where tgname = 'cm_profiles_before_delete') or to_regprocedure('public.cm_erase_user(uuid)') is not null then
    raise exception 'C07 rollback: something is still there';
  end if;




end $cm07r$;
