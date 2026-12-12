-- 002-idol-birth-facts.sql (lot INSTA-1, lane A; B1-DATASET.md section 4 and 6; the closed table of the birthday import)
--
-- What:   in ONE DO block, one CLOSED table, one function, one trigger:
--           idol_birth_facts   one row per idol (idols.id): the Wikidata QID, the MusicBrainz id, the date each source gives (with its precision:
--                              11 day, 10 month, 9 year), the agreed date (birth_date, set only when both sources give the same full date, or when
--                              the owner arbitrates), and the flags deceased, controversy, needs_review (with review_reason). status is verified
--                              or review. minor_at_check marks the rows whose person was under 18 at the last check.
--                              Rule kept by a CHECK: a date is stored in birth_date only when resolution = 'sources' and both sources agree on a
--                              day-precision date, or resolution = 'owner' with the arbitrating account recorded.
--           idol_birthdays_upcoming(p_from, p_days)   the only way out: the usable birthdays of a window, as idol id, month, day and the date of
--                              the celebration. Never a year, never an age. Usable = verified, not deceased, no controversy, no review flag, and
--                              an adult on the day of the celebration (birth date at least 18 years before it).
--         public.idols is readable by anon for active rows, so no date is ever written there: this table is the only place, and minors stay in it.
-- Why:    the owner lifted the date rule on 2026-12-07 for adults, for the birthday posts only; minors' dates stay closed.
-- Rows:   0 rows written. No existing table is touched.
-- Needs:  public.idols (supabase/migrations/124_verse_entity_foundation.sql). Without it nothing changes.
-- Access: RLS on, no policy. anon and authenticated lose every privilege, on the table and on the function; only the service role reads and writes.
-- Undo:   002-idol-birth-facts.rollback.sql
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'idol_birth_facts';   expect 1
-- Verify: select relrowsecurity from pg_class where relname = 'idol_birth_facts';   expect true
-- Verify: select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'idol_birth_facts' and grantee in ('anon','authenticated');   expect 0
-- Verify: select count(*) from pg_policy where polrelid = 'public.idol_birth_facts'::regclass;   expect 0
-- Verify: select has_function_privilege('anon', 'public.idol_birthdays_upcoming(date, integer)', 'execute') or has_function_privilege('authenticated', 'public.idol_birthdays_upcoming(date, integer)', 'execute');   expect false
-- Verify: select has_function_privilege('service_role', 'public.idol_birthdays_upcoming(date, integer)', 'execute');   expect true
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c002$
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regclass('public.idols') is null then
    raise exception '002-idol-birth-facts: public.idols is missing (supabase/migrations/124 first), nothing applied';
  end if;
  if to_regclass('public.idol_birth_facts') is not null then
    raise notice '002-idol-birth-facts: already applied, nothing changed';
    return;
  end if;

  create table public.idol_birth_facts (
    idol_id                 integer primary key references public.idols(id) on delete cascade,
    wikidata_qid            text not null check (wikidata_qid ~ '^Q[0-9]+$'),
    musicbrainz_mbid        text check (musicbrainz_mbid ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
    wikidata_birth_date     date,
    wikidata_precision      smallint check (wikidata_precision in (9, 10, 11)),
    musicbrainz_birth_date  date,
    musicbrainz_precision   smallint check (musicbrainz_precision in (9, 10, 11)),
    birth_date              date,
    resolution              text not null default 'sources' check (resolution in ('sources', 'owner')),
    resolved_by             uuid,
    resolved_at             timestamptz,
    status                  text not null default 'review' check (status in ('verified', 'review')),
    deceased                boolean not null default false,
    controversy             boolean not null default false,
    needs_review            boolean not null default true,
    review_reason           text check (char_length(review_reason) <= 200),
    minor_at_check          boolean not null default false,
    checked_at              timestamptz,
    wikidata_checked_at     timestamptz,
    musicbrainz_checked_at  timestamptz,
    created_at              timestamptz not null default now(),
    updated_at              timestamptz not null default now(),
    constraint idol_birth_facts_two_sources check (
      birth_date is null
      or (resolution = 'owner' and resolved_by is not null)
      or (resolution = 'sources' and coalesce(wikidata_birth_date = musicbrainz_birth_date and birth_date = wikidata_birth_date
          and wikidata_precision = 11 and musicbrainz_precision = 11, false))
    ),
    constraint idol_birth_facts_verified_ok check (status <> 'verified' or (birth_date is not null and not needs_review)),
    constraint idol_birth_facts_owner_ok check (resolution = 'sources' or resolved_by is not null)
  );
  create index idol_birth_facts_review_idx on public.idol_birth_facts (status) where status = 'review';
  create index idol_birth_facts_qid_idx on public.idol_birth_facts (wikidata_qid);

  create function public.idol_birth_facts_touch() returns trigger language plpgsql as $f$
  begin
    new.updated_at := now();
    return new;
  end
  $f$;
  create trigger idol_birth_facts_touch before update on public.idol_birth_facts for each row execute function public.idol_birth_facts_touch();

  -- The only way out. A celebration date d in [p_from, p_from + p_days - 1]. A 29 February birth is celebrated on 28 February of a common year.
  create function public.idol_birthdays_upcoming(p_from date default current_date, p_days integer default 14)
    returns table (idol_id integer, month smallint, day smallint, on_date date)
    language sql stable as $f$
    select f.idol_id, extract(month from d.on_date)::smallint, extract(day from d.on_date)::smallint, d.on_date
      from (select (p_from + n)::date as on_date from generate_series(0, greatest(1, least(coalesce(p_days, 14), 60)) - 1) n) d
      join public.idol_birth_facts f
        on f.status = 'verified' and not f.deceased and not f.controversy and not f.needs_review and f.birth_date is not null
       and f.birth_date <= (d.on_date - interval '18 years')::date
       and ((extract(month from f.birth_date) = extract(month from d.on_date) and extract(day from f.birth_date) = extract(day from d.on_date))
         or (extract(month from f.birth_date) = 2 and extract(day from f.birth_date) = 29
             and extract(month from d.on_date) = 2 and extract(day from d.on_date) = 28
             and (make_date(extract(year from d.on_date)::integer, 3, 1) - 1) = d.on_date))
     order by d.on_date, f.idol_id
  $f$;

  alter table public.idol_birth_facts enable row level security;
  revoke all on public.idol_birth_facts from anon, authenticated;
  grant all on public.idol_birth_facts to service_role;
  revoke all on function public.idol_birth_facts_touch() from public, anon, authenticated;
  revoke all on function public.idol_birthdays_upcoming(date, integer) from public, anon, authenticated;
  grant execute on function public.idol_birthdays_upcoming(date, integer) to service_role;

  notify pgrst, 'reload schema';
end $c002$;
