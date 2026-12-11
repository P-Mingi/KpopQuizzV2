-- 141-new-types.rollback.sql (undoes 141-new-types.sql: the variant rows, the quiz tables, the functions, the trigger, the column and puts the old key back)
--
-- Refuses (exception, nothing changed) while a player owns a variant card, or a quiz try is stored: dropping would lose player data. It names the count.
-- Verify: select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cards_catalog' and column_name = 'variant';   expect 0
-- Verify: select count(*) from pg_constraint where conrelid = 'public.cards_catalog'::regclass and conname = 'cards_catalog_entity_rarity_part_key';   expect 1
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_quiz_norm', 'cards_variant_guard', 'cards_variant_today', 'cards_variant_open', 'cards_quiz_unlock');   expect 0
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_quiz_answers', 'cards_quiz_tries');   expect 0
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $r141$
declare
  v_n integer;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.cards_quiz_answers') is null then
    raise notice '141-new-types.rollback: already rolled back, nothing changed';
    return;
  end if;
  select count(*) into v_n from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no where c.variant is not null;
  if v_n > 0 then
    raise exception '141-new-types.rollback: % cards of a new type are owned by players, nothing changed', v_n;
  end if;
  select count(*) into v_n from public.cards_quiz_tries;
  if v_n > 0 then
    raise exception '141-new-types.rollback: % quiz tries are stored, nothing changed', v_n;
  end if;

  drop trigger if exists cards_variant_guard on public.cards_catalog;
  drop function if exists public.cards_quiz_unlock(uuid, text, integer, text, timestamptz);
  drop function if exists public.cards_variant_open(integer, date, boolean);
  drop function if exists public.cards_variant_today(date, boolean);
  drop function if exists public.cards_quiz_norm(text);
  drop function if exists public.cards_variant_guard();
  drop table public.cards_quiz_tries;
  drop table public.cards_quiz_answers;
  delete from public.cards_catalog where variant is not null;
  drop index public.cards_catalog_entity_rarity_part_variant_key;
  alter table public.cards_catalog drop constraint cards_catalog_variant_check;
  alter table public.cards_catalog drop column variant;
  alter table public.cards_catalog add constraint cards_catalog_entity_rarity_part_key unique (entity_id, rarity, part);
  notify pgrst, 'reload schema';
  raise notice '141-new-types.rollback: the new types are gone, the key of 102 is back';
end $r141$;
