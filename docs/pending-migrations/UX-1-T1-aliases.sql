-- UX-1-T1-aliases.sql (KpopQuiz, lot UX-1 C, item T1, 2026-12-14; additive only, no rollback file needed: undo = drop table public.group_aliases)
--
-- What:   a new table public.group_aliases (group_id, alias, alias_key, kind, source_url) and its first 47 rows, in ONE DO block, so a
--         search for a nickname, a romanization, a Korean name or a fandom finds the group: "bangtan" and "방탄소년단" find BTS, "svt"
--         finds SEVENTEEN, "snsd" Girls' Generation, "skz" Stray Kids. Read by /search, /api/search and the /groups field
--         (apps/quiz/src/lib/search/group-search.ts, cached 10 min, cache tags 'groups' and 'group-aliases').
-- Before: the code already runs without this file: while the table is missing the read gives no alias and every search finds what
--         it found before. Nothing else reads or writes the table.
-- Key:    alias_key is a generated column: NFKC, lower case, without spaces, apostrophes, parentheses, hyphens, dots or "&"
--         ("f(x)" -> "fx", "스트레이 키즈" -> "스트레이키즈"). The code computes the same key (group-match.ts aliasKey; the PGlite test
--         ux1-t1-aliases-sql.test.ts checks both agree on every row).
-- Kinds:  abbr (a short or other English name: SVT, SKZ, Tomorrow X Together), romanization (Bangtan, Sonyeo Sidae), hangul (the
--         Korean name), fandom (ARMY, CARAT, BLINK, STAY). A short alias (3 characters or fewer) only matches the same spelling.
-- Source: one per row, in source_url: the group's Wikidata item (its Korean label) or its English Wikipedia article (the lead's
--         romanization, "also known as", the fandom name). Never a fan wiki or a profile site. Checked by ORCH on 2026-12-14 against
--         the Wikidata API (labels and aliases of the 29 items: every QID is the right group) and the wikitext of the 13 English
--         Wikipedia articles, outside reference titles: every row is stated by its source. Four sources were corrected then (the
--         hangul of NCT, ITZY and RIIZE is in their Wikipedia lead, not in Wikidata; (여자)아이들 is a Wikidata alias of Q51885404).
-- Not in: 방탄 (BTS), SoShi and SONE (Girls' Generation): no source checked for them. "방탄" still finds BTS: two Hangul syllables are
--         a prefix of 방탄소년단 (group-match.ts).
-- Rows:   47 inserted on the first run; a slug missing from public.groups is skipped with a notice (the count is then lower).
--         Idempotent: on conflict (group_id, alias_key) do nothing; a second run adds nothing.
-- Access: RLS on, one policy: anon and authenticated may select (public facts, like public.groups). No write policy: rows are added by
--         a file like this one, in the SQL Editor.
-- Refuses: between 23:50 and 00:30 UTC; when public.groups is missing.
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). No temp table.
--
-- Verify: select count(*) from public.group_aliases;   expect 47 (the notice "rows added", fewer only for a slug named in a "skipped" notice)
-- Verify: select a.alias_key, g.slug from public.group_aliases a join public.groups g on g.id = a.group_id where a.alias_key in ('bangtan', '방탄소년단', 'svt', 'snsd', 'skz', 'army', 'tomorrowxtogether', '여자아이들') order by 1;   expect army bts, bangtan bts, skz stray-kids, snsd girls-generation, svt seventeen, tomorrowxtogether txt, 방탄소년단 bts, 여자아이들 g-i-dle
-- Verify: select kind, count(*) from public.group_aliases group by kind order by kind;   expect abbr 6, fandom 4, hangul 33, romanization 4
-- Verify: select count(*) from public.group_aliases where source_url !~ '^https://(www\.wikidata\.org/wiki/Q[0-9]+|en\.wikipedia\.org/wiki/.+)$';   expect 0
-- Verify: select relrowsecurity from pg_class where oid = 'public.group_aliases'::regclass;   expect t
-- Verify: select has_table_privilege('anon', 'public.group_aliases', 'select'), has_table_privilege('anon', 'public.group_aliases', 'insert');   expect t, f
-- Verify: after applying, revalidate the cache tag 'group-aliases' (or wait 10 minutes): /search?q=bangtan then shows "Best match" BTS
-- Verify: select distinct source_url from public.group_aliases order by 1;   the pages to read (see Source above)

do $ux1t1$
declare
  v_utc time := (now() at time zone 'UTC')::time;
  v_rows constant jsonb := $rows$[
  {"slug":"bts","alias":"Bangtan","kind":"romanization","source":"https://en.wikipedia.org/wiki/BTS"},
  {"slug":"bts","alias":"Bangtan Boys","kind":"romanization","source":"https://en.wikipedia.org/wiki/BTS"},
  {"slug":"bts","alias":"Bangtan Sonyeondan","kind":"romanization","source":"https://en.wikipedia.org/wiki/BTS"},
  {"slug":"bts","alias":"방탄소년단","kind":"hangul","source":"https://www.wikidata.org/wiki/Q13580495"},
  {"slug":"bts","alias":"ARMY","kind":"fandom","source":"https://en.wikipedia.org/wiki/BTS"},
  {"slug":"seventeen","alias":"SVT","kind":"abbr","source":"https://en.wikipedia.org/wiki/Seventeen_(South_Korean_band)"},
  {"slug":"seventeen","alias":"세븐틴","kind":"hangul","source":"https://www.wikidata.org/wiki/Q14524548"},
  {"slug":"seventeen","alias":"CARAT","kind":"fandom","source":"https://en.wikipedia.org/wiki/Seventeen_(South_Korean_band)"},
  {"slug":"girls-generation","alias":"SNSD","kind":"abbr","source":"https://en.wikipedia.org/wiki/Girls%27_Generation"},
  {"slug":"girls-generation","alias":"Sonyeo Sidae","kind":"romanization","source":"https://en.wikipedia.org/wiki/Girls%27_Generation"},
  {"slug":"girls-generation","alias":"소녀시대","kind":"hangul","source":"https://en.wikipedia.org/wiki/Girls%27_Generation"},
  {"slug":"stray-kids","alias":"SKZ","kind":"abbr","source":"https://en.wikipedia.org/wiki/Stray_Kids"},
  {"slug":"stray-kids","alias":"스트레이 키즈","kind":"hangul","source":"https://www.wikidata.org/wiki/Q46134670"},
  {"slug":"stray-kids","alias":"STAY","kind":"fandom","source":"https://en.wikipedia.org/wiki/Stray_Kids"},
  {"slug":"g-i-dle","alias":"(여자)아이들","kind":"hangul","source":"https://www.wikidata.org/wiki/Q51885404"},
  {"slug":"g-i-dle","alias":"아이들","kind":"hangul","source":"https://www.wikidata.org/wiki/Q51885404"},
  {"slug":"blackpink","alias":"블랙핑크","kind":"hangul","source":"https://www.wikidata.org/wiki/Q25056945"},
  {"slug":"blackpink","alias":"BLINK","kind":"fandom","source":"https://en.wikipedia.org/wiki/Blackpink"},
  {"slug":"txt","alias":"Tomorrow X Together","kind":"abbr","source":"https://en.wikipedia.org/wiki/Tomorrow_X_Together"},
  {"slug":"txt","alias":"투모로우바이투게더","kind":"hangul","source":"https://www.wikidata.org/wiki/Q60550265"},
  {"slug":"zerobaseone","alias":"ZB1","kind":"abbr","source":"https://en.wikipedia.org/wiki/Zerobaseone"},
  {"slug":"zerobaseone","alias":"제로베이스원","kind":"hangul","source":"https://www.wikidata.org/wiki/Q117808633"},
  {"slug":"nct","alias":"Neo Culture Technology","kind":"abbr","source":"https://en.wikipedia.org/wiki/NCT_(group)"},
  {"slug":"nct","alias":"엔시티","kind":"hangul","source":"https://en.wikipedia.org/wiki/NCT_(group)"},
  {"slug":"exo","alias":"엑소","kind":"hangul","source":"https://www.wikidata.org/wiki/Q494717"},
  {"slug":"twice","alias":"트와이스","kind":"hangul","source":"https://www.wikidata.org/wiki/Q20645861"},
  {"slug":"aespa","alias":"에스파","kind":"hangul","source":"https://www.wikidata.org/wiki/Q100877982"},
  {"slug":"ive","alias":"아이브","kind":"hangul","source":"https://www.wikidata.org/wiki/Q109375061"},
  {"slug":"newjeans","alias":"뉴진스","kind":"hangul","source":"https://www.wikidata.org/wiki/Q113189277"},
  {"slug":"le-sserafim","alias":"르세라핌","kind":"hangul","source":"https://www.wikidata.org/wiki/Q111381707"},
  {"slug":"itzy","alias":"있지","kind":"hangul","source":"https://en.wikipedia.org/wiki/Itzy"},
  {"slug":"enhypen","alias":"엔하이픈","kind":"hangul","source":"https://www.wikidata.org/wiki/Q99479445"},
  {"slug":"red-velvet","alias":"레드벨벳","kind":"hangul","source":"https://www.wikidata.org/wiki/Q17466114"},
  {"slug":"ateez","alias":"에이티즈","kind":"hangul","source":"https://www.wikidata.org/wiki/Q59793088"},
  {"slug":"nmixx","alias":"엔믹스","kind":"hangul","source":"https://www.wikidata.org/wiki/Q109307762"},
  {"slug":"riize","alias":"라이즈","kind":"hangul","source":"https://en.wikipedia.org/wiki/Riize"},
  {"slug":"babymonster","alias":"베이비몬스터","kind":"hangul","source":"https://www.wikidata.org/wiki/Q115967938"},
  {"slug":"illit","alias":"아일릿","kind":"hangul","source":"https://www.wikidata.org/wiki/Q122179261"},
  {"slug":"cortis","alias":"코르티스","kind":"hangul","source":"https://www.wikidata.org/wiki/Q135668928"},
  {"slug":"katseye","alias":"캣츠아이","kind":"hangul","source":"https://www.wikidata.org/wiki/Q123480242"},
  {"slug":"hearts2hearts","alias":"하츠투하츠","kind":"hangul","source":"https://www.wikidata.org/wiki/Q131746784"},
  {"slug":"shinee","alias":"샤이니","kind":"hangul","source":"https://www.wikidata.org/wiki/Q269836"},
  {"slug":"2ne1","alias":"투애니원","kind":"hangul","source":"https://www.wikidata.org/wiki/Q171885"},
  {"slug":"kara","alias":"카라","kind":"hangul","source":"https://en.wikipedia.org/wiki/Kara_(South_Korean_group)"},
  {"slug":"fx","alias":"에프엑스","kind":"hangul","source":"https://en.wikipedia.org/wiki/F(x)_(group)"},
  {"slug":"nct-dream","alias":"엔시티 드림","kind":"hangul","source":"https://www.wikidata.org/wiki/Q47002841"},
  {"slug":"kep1er","alias":"케플러","kind":"hangul","source":"https://www.wikidata.org/wiki/Q109077000"}
]$rows$;
  r jsonb;
  v_gid integer;
  v_added integer := 0;
  v_skipped integer := 0;
  v_n integer;
begin
  perform set_config('lock_timeout', '5s', true);
  if v_utc >= time '23:50' or v_utc < time '00:30' then
    raise exception 'UX-1-T1: refused between 23:50 and 00:30 UTC (it is % UTC now), nothing changed', to_char(v_utc, 'HH24:MI');
  end if;
  if to_regclass('public.groups') is null then
    raise exception 'UX-1-T1: public.groups is missing, nothing changed';
  end if;

  -- 1. The table (additive: created only when missing; an existing one keeps its rows).
  create table if not exists public.group_aliases (
    id bigint generated always as identity primary key,
    group_id integer not null references public.groups(id) on delete cascade,
    alias text not null check (length(btrim(alias)) between 1 and 60),
    alias_key text generated always as (
      regexp_replace(lower(normalize(alias, NFKC)), '[[:space:]''' || chr(8216) || chr(8217) || '().&-]+', '', 'g')
    ) stored,
    kind text not null check (kind in ('abbr', 'romanization', 'hangul', 'fandom')),
    source_url text not null check (source_url ~ '^https://(www\.wikidata\.org/wiki/Q[0-9]+|en\.wikipedia\.org/wiki/.+)$'),
    created_at timestamptz not null default now(),
    constraint group_aliases_key_not_empty check (alias_key <> ''),
    constraint group_aliases_group_key unique (group_id, alias_key)
  );
  create index if not exists group_aliases_alias_key_idx on public.group_aliases (alias_key);
  comment on table public.group_aliases is 'UX-1 T1 (2026-12-14): nicknames, romanizations, Korean names and fandoms a search answers with the group. One source per row (Wikidata or English Wikipedia).';
  alter table public.group_aliases enable row level security;
  drop policy if exists group_aliases_public_read on public.group_aliases;
  create policy group_aliases_public_read on public.group_aliases for select to anon, authenticated using (true);
  grant select on public.group_aliases to anon, authenticated;
  revoke insert, update, delete, truncate on public.group_aliases from anon, authenticated;

  -- 2. The rows, by slug.
  for r in select t.value from jsonb_array_elements(v_rows) as t(value) loop
    select id into v_gid from public.groups where slug = r ->> 'slug';
    if v_gid is null then
      v_skipped := v_skipped + 1;
      raise notice 'UX-1-T1: skipped "%" (no group with slug %)', r ->> 'alias', r ->> 'slug';
      continue;
    end if;
    insert into public.group_aliases (group_id, alias, kind, source_url)
      values (v_gid, r ->> 'alias', r ->> 'kind', r ->> 'source')
      on conflict (group_id, alias_key) do nothing;
    get diagnostics v_n = row_count;
    v_added := v_added + v_n;
  end loop;

  -- 3. Checks after the writes (a failure rolls everything back).
  if exists (select 1 from public.group_aliases where alias_key = '' or source_url = '') then
    raise exception 'UX-1-T1 check: a row has an empty key or source';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.group_aliases'::regclass) then
    raise exception 'UX-1-T1 check: row level security is off';
  end if;
  if has_table_privilege('anon', 'public.group_aliases', 'insert') or has_table_privilege('authenticated', 'public.group_aliases', 'update') then
    raise exception 'UX-1-T1 check: a browser role can write the table';
  end if;
  perform pg_notify('pgrst', 'reload schema');
  raise notice 'UX-1-T1: rows added: % (skipped: %, table total: %)', v_added, v_skipped, (select count(*) from public.group_aliases);
end
$ux1t1$;
