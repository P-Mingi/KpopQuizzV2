// AUTOMOD-1 (lane CMA): the generator of AM02-terms.sql and AM02-terms.rollback.sql. Pure functions: rows in, SQL text out. Test code and a tool only;
// nothing in the app imports it. am02.test.ts fails when the committed files differ from what these functions write for the current DEFAULT_FILTER_ROWS.
import type { FilterTermRow } from '../filters/types';

export interface SeedRow { term: string; lang: string; category: string; action: string; near_name: boolean; mode: string; note: string | null }

export const LANGS = ['en', 'fr', 'es', 'id', 'pt', 'ko'];
export const CATEGORIES = ['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'];
export const ACTIONS = ['block', 'hold', 'flag', 'care'];
export const MODES = ['on', 'shadow', 'off'];

/** The term as cm_filter_upsert stores it: NFKC, lower case, one space between words, trimmed. */
export const normTerm = (t: string): string => t.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * The rows of cm_filter_terms for a list of FilterTermRow: normalised, lang in lower case, mode defaulting to on, one row per (term, category).
 * Two rows for the same term and category are merged only when they agree on action, near_name and mode (the language of the first wins, as C04's
 * `on conflict do nothing` did for `hotel` in four languages); a disagreement throws, because the table cannot hold both.
 */
export function seedRows(input: readonly (FilterTermRow & { note?: string | null })[]): SeedRow[] {
  const out: SeedRow[] = [];
  const seen = new Map<string, SeedRow>();
  for (const r of input) {
    const row: SeedRow = { term: normTerm(r.term), lang: r.lang.toLowerCase(), category: r.category, action: r.action, near_name: r.nearName, mode: r.mode ?? 'on', note: r.note ?? null };
    if (!row.term) throw new Error('AM02: an empty term');
    if (!LANGS.includes(row.lang)) throw new Error(`AM02: language "${r.lang}" of "${r.term}" is not one of ${LANGS.join(', ')} (cm_filter_terms_lang_check)`);
    if (!CATEGORIES.includes(row.category)) throw new Error(`AM02: category "${row.category}" of "${r.term}" is not accepted by cm_filter_terms_category_check`);
    if (!ACTIONS.includes(row.action)) throw new Error(`AM02: action "${row.action}" of "${r.term}" is not accepted`);
    if (!MODES.includes(row.mode)) throw new Error(`AM02: mode "${row.mode}" of "${r.term}" is not accepted`);
    if (row.note !== null && row.note.length > 2000) row.note = row.note.slice(0, 2000);
    if (row.term.includes('$j$') || (row.note ?? '').includes('$j$')) throw new Error('AM02: a term holds the dollar tag $j$');
    const key = `${row.term}\u0000${row.category}`;
    const prev = seen.get(key);
    if (prev) {
      if (prev.action !== row.action || prev.near_name !== row.near_name || prev.mode !== row.mode) {
        throw new Error(`AM02: "${row.term}" (${row.category}) is listed twice with a different action, near_name or mode: ${JSON.stringify(prev)} against ${JSON.stringify(row)}`);
      }
      continue;
    }
    seen.set(key, row);
    out.push(row);
  }
  return out;
}

export interface StarterRow { term: string; lang: string; category: string; action: string; near_name: boolean }

/** The 238 starter rows C04 inserts: read from its `values` list. */
export function starterRows(c04: string): StarterRow[] {
  const start = c04.indexOf('insert into public.cm_filter_terms (term, lang, category, action, near_name)');
  const end = c04.indexOf(') as v(term, lang, category, action, near_name)', start);
  if (start < 0 || end < 0) throw new Error('AM02: the starter list of C04 was not found');
  const out: StarterRow[] = [];
  const re = /\('((?:[^']|'')*)', '(\w+)', '(\w+)', '(\w+)', (true|false)\)/g;
  for (const m of c04.slice(start, end).matchAll(re)) out.push({ term: m[1]!.replaceAll("''", "'"), lang: m[2]!, category: m[3]!, action: m[4]!, near_name: m[5] === 'true' });
  if (out.length < 200) throw new Error(`AM02: only ${out.length} starter rows found in C04`);
  return out;
}

const jsonLines = (rows: readonly object[]): string => `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`;
const countBy = (rows: readonly SeedRow[], f: (r: SeedRow) => string): string => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(f(r), (m.get(f(r)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, n]) => `${k} ${n}`).join(', ');
};

export const REGENERATE = 'AM02_WRITE=1 ./node_modules/.bin/vitest run src/lib/community/sql/am02.test.ts < /dev/null   (from apps/quiz)';

export function am02Sql(rows: readonly SeedRow[], starter: readonly StarterRow[]): string {
  const n = rows.length;
  const byMode = ['on', 'shadow', 'off'].map((m) => rows.filter((r) => r.mode === m).length);
  const keys = rows.map((r) => [r.term, r.category]);
  return `-- AM02-terms.sql (AUTOMOD-1, lane CMA): the term lists of AUTOMOD-1 in cm_filter_terms
--
-- GENERATED from DEFAULT_FILTER_ROWS (apps/quiz/src/lib/community/filters/defaults.ts) by apps/quiz/src/lib/community/sql/am02-seed.ts. Do not edit by hand:
--         ${REGENERATE}
--         writes this file and AM02-terms.rollback.sql; the test am02.test.ts fails when the committed files differ from the generator.
--
-- What:   brings cm_filter_terms to the rows of DEFAULT_FILTER_ROWS (${n} rows: ${byMode[0]} on, ${byMode[1]} shadow, ${byMode[2]} off), against the 238 starter rows of C04: inserts what is new,
--         updates what changed (lang, action, near_name, mode, note), deletes what was removed from the lists. Terms are in the form cm_filter_upsert stores (NFKC, lower
--         case, single spaces), languages in lower case. The rows born in AUTOMOD-1 are shadow: they are logged as "would have" and change nothing until the owner sets
--         their mode to on (cm_filter_terms.mode).
-- Owned:  only a row with no author (created_by is null) is ever updated or deleted, so a row the owner added or edited in the console (cm_filter_upsert records the author)
--         is never touched, and a row of the same term and category that the owner owns makes the seed row of that pair a no-op. A row is deleted only when it is one this
--         file or C04 put there: C04's starter list, or the list recorded in cm_automod_settings under am02_terms_seed by the previous run of this file.
-- Why:    docs/challenge/2026-12-13/automod (listes/regles.md), plan 9.2. The abuse rows (category abuse) are in this table too: the engine reads them next to
--         verse_banned_terms.
-- Rows:   inserts, updates and deletes rows of cm_filter_terms with no author; writes one cm_automod_settings row (am02_terms_seed: the rows and the keys this run seeded).
-- Needs:  AM01 (cm_filter_terms.mode, the four new categories, cm_automod_settings). The checks AM01 added NOT VALID do not need to be validated first.
-- WHEN:   apply by the owner after AM01 and AM01v, outside 23:50 to 00:30 UTC (the block refuses to run then), then the Verify lines. A second run changes nothing.
-- Verify: select count(*) filter (where mode = 'on'), count(*) filter (where mode = 'shadow'), count(*) filter (where mode = 'off') from public.cm_filter_terms where created_by is null;   expect ${byMode.join(', ')}
-- Verify: select string_agg(category || ' ' || n, ', ' order by category) from (select category, count(*) n from public.cm_filter_terms where created_by is null group by category) q;   expect ${countBy(rows, (r) => r.category)}
-- Verify: select value ->> 'rows' from public.cm_automod_settings where key = 'am02_terms_seed';   expect ${n}
-- Verify: select count(*) from public.cm_filter_terms where lang <> lower(lang) or term <> lower(term);   expect 0
-- Undo:   AM02-terms.rollback.sql (puts the 238 C04 starter rows back and removes what this file added; refused to touch anything the owner owns)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $am02$
declare
  v_rows jsonb := $j$${jsonLines(rows)}$j$::jsonb;
  v_keys jsonb := $j$${JSON.stringify(keys)}$j$::jsonb;
  v_starter jsonb := $j$${JSON.stringify(starter.map((r) => [r.term, r.category]))}$j$::jsonb;
  v_old jsonb; v_ins int; v_upd int; v_del int;
begin
  -- AM1-11: the daily jobs run 23:50 to 00:30 UTC; this block refuses to run in that window.
  if (now() at time zone 'UTC')::time >= time '23:50' or (now() at time zone 'UTC')::time < time '00:30' then
    raise exception 'AM02: refused between 23:50 and 00:30 UTC (the daily jobs run then); paste it again after 00:30 UTC';
  end if;
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.cm_filter_terms') is null or to_regclass('public.cm_automod_settings') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode') then
    raise exception 'AM02: AM01 is not applied (cm_filter_terms.mode or cm_automod_settings is missing)';
  end if;
  if pg_get_constraintdef((select c.oid from pg_constraint c where c.conname = 'cm_filter_terms_category_check' and c.conrelid = 'public.cm_filter_terms'::regclass)) not like '%''rumour''%' then
    raise exception 'AM02: cm_filter_terms_category_check does not accept the new categories (AM01 is not applied)';
  end if;

  -- The rows a previous run of this file seeded (none the first time).
  select coalesce(value -> 'keys', '[]'::jsonb) into v_old from public.cm_automod_settings where key = 'am02_terms_seed';
  v_old := coalesce(v_old, '[]'::jsonb);

  -- Deleted: a row with no author, put there by C04 (its 238 starter keys) or by the previous run, that the lists no longer hold.
  with new_keys as (select k ->> 0 as term, k ->> 1 as category from jsonb_array_elements(v_keys) k),
       seeded as (select k ->> 0 as term, k ->> 1 as category from jsonb_array_elements(v_starter || v_old) k)
  delete from public.cm_filter_terms t
   where t.created_by is null
     and exists (select 1 from seeded s where s.term = t.term and s.category = t.category)
     and not exists (select 1 from new_keys n where n.term = t.term and n.category = t.category);
  get diagnostics v_del = row_count;

  -- New and changed: an owned row (created_by not null) is never changed.
  insert into public.cm_filter_terms (term, lang, category, action, near_name, mode, note)
  select x.term, x.lang, x.category, x.action, x.near_name, x.mode, x.note
    from jsonb_to_recordset(v_rows) as x(term text, lang text, category text, action text, near_name boolean, mode text, note text)
  on conflict (term, category) do update
     set lang = excluded.lang, action = excluded.action, near_name = excluded.near_name, mode = excluded.mode, note = excluded.note
   where public.cm_filter_terms.created_by is null
     and (public.cm_filter_terms.lang, public.cm_filter_terms.action, public.cm_filter_terms.near_name, public.cm_filter_terms.mode, public.cm_filter_terms.note)
         is distinct from (excluded.lang, excluded.action, excluded.near_name, excluded.mode, excluded.note);
  get diagnostics v_ins = row_count;

  insert into public.cm_automod_settings (key, value, updated_at) values ('am02_terms_seed', jsonb_build_object('rows', jsonb_array_length(v_rows), 'keys', v_keys), now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at where public.cm_automod_settings.value is distinct from excluded.value;

  raise notice 'AM02: % rows inserted or updated, % deleted', v_ins, v_del;

  -- Self-check: every seed row is in the table as the lists say, unless the owner owns that term and category.
  if exists (select 1 from jsonb_to_recordset(v_rows) as x(term text, lang text, category text, action text, near_name boolean, mode text, note text)
              where not exists (select 1 from public.cm_filter_terms t where t.term = x.term and t.category = x.category
                                   and (t.created_by is not null
                                        or (t.lang, t.action, t.near_name, t.mode, t.note) is not distinct from (x.lang, x.action, x.near_name, x.mode, x.note)))) then
    raise exception 'AM02 self-check: a seed row is missing or differs';
  end if;
end $am02$;
`;
}

export function am02RollbackSql(starter: readonly StarterRow[]): string {
  const rows = starter.map((r) => ({ term: r.term, lang: r.lang, category: r.category, action: r.action, near_name: r.near_name }));
  const keys = starter.map((r) => [r.term, r.category]);
  return `-- AM02-terms.rollback.sql (AUTOMOD-1, lane CMA): puts the ${rows.length} starter rows of C04 back and removes everything AM02 seeded
--
-- GENERATED together with AM02-terms.sql (see its header: ${REGENERATE}). Do not edit by hand.
-- What:   every row with no author (created_by is null) that is not one of the C04 starter rows is deleted; the starter rows get their C04 values back
--         (lang, action, near_name, mode on, no note); the marker am02_terms_seed is removed. A row the owner created or edited in the console is never touched.
-- Order:  roll back AM02 first, then AM01 (AM01's rollback refuses while the marker exists), then C04.
-- Verify: select count(*) from public.cm_filter_terms where created_by is null;   expect ${rows.length}
-- Verify: select count(*) from public.cm_automod_settings where key = 'am02_terms_seed';   expect 0
-- o1-transaction: single, ONE DO block. A second run changes nothing.

do $am02r$
declare
  v_rows jsonb := $j$${jsonLines(rows)}$j$::jsonb;
  v_keys jsonb := $j$${JSON.stringify(keys)}$j$::jsonb;
begin
  perform set_config('lock_timeout', '5s', true);
  if to_regclass('public.cm_filter_terms') is null then raise exception 'AM02 rollback: cm_filter_terms is missing'; end if;

  delete from public.cm_filter_terms t
   where t.created_by is null
     and not exists (select 1 from jsonb_array_elements(v_keys) k where k ->> 0 = t.term and k ->> 1 = t.category);

  insert into public.cm_filter_terms (term, lang, category, action, near_name)
  select x.term, x.lang, x.category, x.action, x.near_name
    from jsonb_to_recordset(v_rows) as x(term text, lang text, category text, action text, near_name boolean)
  on conflict (term, category) do update set lang = excluded.lang, action = excluded.action, near_name = excluded.near_name
   where public.cm_filter_terms.created_by is null
     and (public.cm_filter_terms.lang, public.cm_filter_terms.action, public.cm_filter_terms.near_name) is distinct from (excluded.lang, excluded.action, excluded.near_name);

  if to_regclass('public.cm_automod_settings') is not null then
    delete from public.cm_automod_settings where key = 'am02_terms_seed';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode') then
    execute 'update public.cm_filter_terms set mode = ''on'', note = null where created_by is null and (mode <> ''on'' or note is not null)';
  end if;

  if exists (select 1 from jsonb_to_recordset(v_rows) as x(term text, lang text, category text, action text, near_name boolean)
              where not exists (select 1 from public.cm_filter_terms t where t.term = x.term and t.category = x.category)) then
    raise exception 'AM02 rollback self-check: a starter row is missing';
  end if;
end $am02r$;
`;
}
