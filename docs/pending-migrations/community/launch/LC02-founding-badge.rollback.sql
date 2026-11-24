-- launch/LC02-founding-badge.rollback.sql: removes the three Founding member badge definitions. Refused once a member holds one (user_badges).
-- o1-transaction: single, ONE DO block.

do $lc02r$
begin
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.badge_definitions') is null then raise exception 'LC02 rollback: badge_definitions is missing'; end if;
  if to_regclass('public.user_badges') is not null and exists (select 1 from public.user_badges where badge_id in ('founding_member', 'anime_founding_member', 'hub_founding_member')) then
    raise exception 'LC02 rollback: a member holds a founding member badge';
  end if;
  delete from public.badge_definitions where id in ('founding_member', 'anime_founding_member', 'hub_founding_member');
  if exists (select 1 from public.badge_definitions where id in ('founding_member', 'anime_founding_member', 'hub_founding_member')) then raise exception 'LC02 rollback: a badge is still there'; end if;
end $lc02r$;
