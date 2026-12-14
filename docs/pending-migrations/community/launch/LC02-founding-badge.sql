-- launch/LC02-founding-badge.sql (COMMUNITY-1, lane A; plan D-21 and owner decision O-6; OPTIONAL, run after LC01)
--
-- What:   defines the "Founding member" badge in public.badge_definitions, one row per site: founding_member (kpop), anime_founding_member (anime),
--         hub_founding_member (hub). The ids follow the rule of award_world_xp (007): the kpop id has no prefix, another site's id is <site>_<rule>.
-- Rule:   a fan earns it by joining a space of that site in its first 30 days (cm_spaces.opened_at to opened_at + 30 days). It gives no XP
--         (D-21: no XP for community activity). The code that awards it reads cm_members.joined_at against cm_spaces.opened_at; this file only
--         defines the badge so the shelf can show it. Nothing is awarded by this file.
-- Why:    the owner said yes to the badge on 2026-11-24 (O-6): it is real (earned), never a reward for chatting more.
-- Rows:   3 rows inserted into public.badge_definitions. A second run changes nothing.
-- Needs:  the sites kpop, anime and hub, 002a (badge_definitions.site_id), L06 (badge_definitions.icon).
-- Verify: select id, site_id from public.badge_definitions where id like '%founding\_member' order by site_id;   expect anime_founding_member | anime, founding_member | kpop, hub_founding_member | hub
-- Verify: select count(*) from public.badge_definitions where id like '%founding\_member' and site_id <> case id when 'founding_member' then 'kpop' when 'anime_founding_member' then 'anime' else 'hub' end;   expect 0
-- Undo:   launch/LC02-founding-badge.rollback.sql (refused once a member holds one of them)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $lc02$
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.badge_definitions') is null or to_regclass('public.user_badges') is null then raise exception 'LC02: badge_definitions or user_badges is missing (009)'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'badge_definitions' and column_name = 'site_id') then
    raise exception 'LC02: badge_definitions.site_id is missing (002a)';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'badge_definitions' and column_name = 'icon') then
    raise exception 'LC02: badge_definitions.icon is missing (L06)';
  end if;
  if (select count(*) from public.sites where id in ('kpop', 'anime', 'hub')) <> 3 then raise exception 'LC02: the sites kpop, anime and hub are not all there'; end if;
  if exists (select 1 from public.badge_definitions where id in ('founding_member', 'anime_founding_member', 'hub_founding_member')
               and site_id <> case id when 'founding_member' then 'kpop' when 'anime_founding_member' then 'anime' else 'hub' end) then
    raise exception 'LC02: a founding_member badge id belongs to another site';
  end if;

  insert into public.badge_definitions (id, name, description, icon_type, color_bg, color_stroke, color_text, sort_order, icon, site_id) values
    ('founding_member',       'Founding member', 'Joined a fan space in its first 30 days', 'globe', '#FBEAF0', '#ED93B1', '#72243E', 20, null, 'kpop'),
    ('anime_founding_member', 'Founding member', 'Joined a fan space in its first 30 days', 'globe', '#FBEAF0', '#ED93B1', '#72243E', 20, null, 'anime'),
    ('hub_founding_member',   'Founding member', 'Joined a fan space in its first 30 days', 'globe', '#FBEAF0', '#ED93B1', '#72243E', 20, null, 'hub')
  on conflict (id) do update
    set name = excluded.name, description = excluded.description, icon_type = excluded.icon_type, color_bg = excluded.color_bg,
        color_stroke = excluded.color_stroke, color_text = excluded.color_text, sort_order = excluded.sort_order, icon = excluded.icon
  where public.badge_definitions.site_id = excluded.site_id
    and (public.badge_definitions.name, public.badge_definitions.description, public.badge_definitions.icon_type, public.badge_definitions.color_bg,
         public.badge_definitions.color_stroke, public.badge_definitions.color_text, public.badge_definitions.sort_order, public.badge_definitions.icon)
        is distinct from (excluded.name, excluded.description, excluded.icon_type, excluded.color_bg, excluded.color_stroke, excluded.color_text, excluded.sort_order, excluded.icon);

  if (select count(*) from public.badge_definitions where id in ('founding_member', 'anime_founding_member', 'hub_founding_member')) <> 3 then
    raise exception 'LC02: the three founding member badges are not all defined';
  end if;
end $lc02$;
