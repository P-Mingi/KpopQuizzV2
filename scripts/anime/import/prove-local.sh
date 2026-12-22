#!/usr/bin/env bash
# OtakuQuiz import lot 2026-12: runs the generated SQL of the lot against a throwaway local Postgres.
#
#   bash scripts/anime/import/prove-local.sh <dir with the I0x files> [postgres bin dir]
#
# The base tables are not in the repo as one file, so this uses STAND-IN tables that carry the columns and the unique
# keys the files touch (sites, auth.users, profiles, groups, series, quizzes, editorial_accounts, world_memberships,
# quiz_bank, trivia, arcs, characters) and a stand-in create_profile_for_site. The series checks are copied from
# docs/pending-migrations/multisite/011-anime-series.sql. It proves: every file parses and runs as one statement, the
# guards fire in the right order, a second run changes nothing, the rollbacks undo the lot. It does NOT prove the
# production constraints the stand-ins do not carry. Prints one line per step; exit 0 only when every step holds.
set -euo pipefail
DIR="$(cd "$1" && pwd)"; BIN="${2:-/usr/lib/postgresql/16/bin}"
WORK="$(mktemp -d)"; PORT=54329
RUN=""; if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$WORK"; chmod 755 "$WORK"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$WORK/data" -A trust -U postgres >/dev/null
$RUN "$BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -c listen_addresses='' -k $WORK" -w start >/dev/null
P() { $RUN psql -X -q -v ON_ERROR_STOP=1 -h "$WORK" -p "$PORT" -U postgres -d postgres "$@"; }
Q() { P -At -c "$1"; }
F() { P -f "$1" >/dev/null; }

P >/dev/null <<'SQL'
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
create table public.sites (id text primary key);
insert into public.sites values ('anime'), ('kpop');
create table public.profiles (id uuid primary key, username text unique not null, display_name text, avatar_url text);
create table public.groups (id serial primary key, name text not null, slug text unique not null, display_color text, text_color text, site_id text not null);
create table public.series (
  group_id integer primary key references public.groups(id) on delete cascade,
  type text not null check (type in ('anime_manga', 'manga', 'webtoon', 'anime_original', 'franchise')),
  title_en text not null, title_native text, title_romaji text, aliases text[] not null default '{}', studios jsonb not null default '[]'::jsonb,
  director text, authors jsonb not null default '[]'::jsonb, magazine text, publisher text, anime_start_year smallint, anime_end_year smallint,
  manga_start_year smallint, manga_end_year smallint,
  status text not null check (status in ('airing', 'between_seasons', 'finished', 'ongoing', 'hiatus')),
  episodes integer, seasons smallint, volumes smallint, chapters integer, official_url text,
  wikidata_qid text check (wikidata_qid ~ '^Q[0-9]+$'), tier text check (tier in ('A', 'B', 'C')), published boolean not null default false,
  check (jsonb_typeof(studios) = 'array'), check (jsonb_typeof(authors) = 'array'));
create table public.quizzes (id uuid primary key default gen_random_uuid(), creator_id uuid not null references public.profiles(id) on delete cascade,
  group_id integer not null references public.groups(id), title text not null, slug text unique not null, quiz_type text not null, questions jsonb not null,
  difficulty text not null, status text not null, question_count integer, site_id text not null, spoiler_arc_ord integer check (spoiler_arc_ord >= 0), spoiler_scope text check (spoiler_scope = any (array['anime', 'manga', 'both'])),
  play_count integer not null default 0, updated_at timestamptz not null default now());
create table public.editorial_accounts (user_id uuid primary key references public.profiles(id), display_name text, beat text, active boolean, site_id text);
create table public.world_memberships (user_id uuid references public.profiles(id), site_id text, joined_via text, activated_at timestamptz, bio text, header_url text, primary key (user_id, site_id));
create table public.quiz_bank (id serial primary key, group_id integer);
create table public.trivia (id serial primary key, group_id integer);
create table public.arcs (id serial primary key, group_id integer);
create table public.characters (id serial primary key, group_id integer);
create function public.create_profile_for_site(p_username text, p_site text, p_avatar_bg text, p_avatar_text text, p_via text default 'signup', p_via_code text default null, p_user_id uuid default null)
  returns uuid language sql as $$ insert into public.profiles (id, username) values (p_user_id, p_username) returning id $$;
SQL
# the launch series the lot also writes quizzes for, and a quiz of another account
P >/dev/null <<'SQL'
insert into public.groups (name, slug, site_id) select s, s, 'anime' from unnest(array['anime-mix','one-piece','fullmetal-alchemist','sailor-moon','bleach','dragon-ball','inuyasha','fruits-basket','evangelion','naruto','death-note','code-geass','cowboy-bebop','fairy-tail','jojo','attack-on-titan']) s;
SQL

fails() { if F "$1" 2>"$WORK/err"; then echo "FAIL: $2 (the file ran)"; exit 1; else grep -q "$3" "$WORK/err" || { echo "FAIL: $2 (wrong error)"; cat "$WORK/err"; exit 1; }; echo "ok   $2"; fi; }
state() { Q "select md5(coalesce(string_agg(x, '|' order by x), '')) from (select 'p' || username || coalesce(display_name,'') || coalesce(avatar_url,'') x from profiles union all select 'g' || slug || name from groups union all select 's' || group_id || title_en || studios::text from series union all select 'q' || slug || title || questions::text || coalesce(spoiler_arc_ord, -1) || updated_at from quizzes union all select 'e' || user_id || beat from editorial_accounts union all select 'm' || user_id || bio from world_memberships) t"; }

QFILES=$(ls "$DIR"/I03-quizzes-*.sql | grep -v rollback)
FIRSTQ=$(echo "$QFILES" | head -1)
EXP() { node -e "console.log(JSON.parse(require('fs').readFileSync('$DIR/expected-counts.json','utf8'))['$1'])"; }

fails "$DIR/I01-team-accounts.sql" "I01 refuses without the auth users" "auth users are missing"
Q "insert into auth.users (email) select 'oq_creator_' || n || '@team.bunnyverse.org' from generate_series(31, 60) n" >/dev/null
fails "$FIRSTQ" "I03 refuses before I01" "apply I01 first"
F "$DIR/I01-team-accounts.sql"; echo "ok   I01 applied: $(Q "select count(*) from editorial_accounts where site_id = 'anime' and active") Team accounts, $(Q "select count(*) from world_memberships") memberships"
[ "$(Q "select count(*) from editorial_accounts")" = "$(EXP accounts)" ] || { echo "FAIL: account count"; exit 1; }
fails "$FIRSTQ" "I03 refuses before I02" "apply I02"
Q "update groups set name = 'KEEP ME' where slug = 'one-piece'" >/dev/null
F "$DIR/I02-series.sql"; echo "ok   I02 applied: $(Q "select count(*) from series") series, $(Q "select count(*) from groups") groups in all"
[ "$(Q "select count(*) from series")" = "$(EXP series)" ] || { echo "FAIL: series count"; exit 1; }
for f in $QFILES; do F "$f"; done
echo "ok   I03 applied: $(Q "select count(*) from quizzes where status = 'published' and site_id = 'anime'") quizzes, $(Q "select coalesce(sum(question_count), 0) from quizzes") questions, $(Q "select count(distinct creator_id) from quizzes") accounts sign them"
[ "$(Q "select count(*) from quizzes")" = "$(EXP quizzes)" ] && [ "$(Q "select sum(question_count) from quizzes")" = "$(EXP questions)" ] && [ "$(Q "select sum(jsonb_array_length(questions)) from quizzes")" = "$(EXP questions)" ] || { echo "FAIL: quiz or question count differs from expected-counts.json"; exit 1; }
[ "$(Q "select count(*) from quizzes q, jsonb_array_elements(q.questions) x where x ? 'src' or not (x ? 'spoiler') or not (x ? 'kind')")" = "0" ] || { echo "FAIL: a stored question has a src key or lacks its tags"; exit 1; }
[ "$(Q "select name from groups where slug = 'one-piece'")" = "KEEP ME" ] || { echo "FAIL: an existing group was changed"; exit 1; }
A=$(state); F "$DIR/I01-team-accounts.sql"; F "$DIR/I02-series.sql"; for f in $QFILES; do F "$f"; done; B=$(state)
[ "$A" = "$B" ] && echo "ok   second run of every file changes nothing" || { echo "FAIL: the second run changed rows"; exit 1; }
# a slug owned by someone else stops the file
SLUG=$(Q "select slug from quizzes order by slug limit 1")
Q "insert into auth.users (email) values ('fan@example.org'); insert into profiles (id, username) select id, 'some_fan' from auth.users where email = 'fan@example.org'; update quizzes set creator_id = (select id from profiles where username = 'some_fan') where slug = '$SLUG'" >/dev/null
for f in $QFILES; do if grep -q "'$SLUG'" "$f"; then fails "$f" "I03 refuses a slug that belongs to another account" "already belongs to another account"; break; fi; done
Q "delete from quizzes where slug = '$SLUG'" >/dev/null
fails "$DIR/I01-team-accounts.rollback.sql" "I01 rollback refuses while the accounts have quizzes" "still has quizzes"
fails "$DIR/I02-series.rollback.sql" "I02 rollback refuses while quizzes use the groups" "still use these groups"
Q "update quizzes set play_count = 1 where slug = (select slug from quizzes order by slug desc limit 1)" >/dev/null
N=0; for f in "$DIR"/I03-quizzes-*.rollback.sql; do if F "$f" 2>/dev/null; then :; else N=$((N + 1)); fi; done
[ "$N" = "1" ] && echo "ok   the rollback of the file with a played quiz is refused, the others ran" || { echo "FAIL: $N quiz rollbacks refused, expected 1"; exit 1; }
Q "update quizzes set play_count = 0" >/dev/null
for f in "$DIR"/I03-quizzes-*.rollback.sql; do F "$f"; done; F "$DIR/I02-series.rollback.sql"; F "$DIR/I01-team-accounts.rollback.sql"
[ "$(Q "select count(*) from quizzes")" = "0" ] && [ "$(Q "select count(*) from series")" = "0" ] && [ "$(Q "select count(*) from editorial_accounts")" = "0" ] && [ "$(Q "select count(*) from profiles")" = "1" ] && [ "$(Q "select count(*) from groups")" = "16" ] \
  && echo "ok   rollbacks: no quiz, series, Team row or profile of the lot is left; the 16 launch groups stay" || { echo "FAIL: the rollbacks left rows"; exit 1; }
echo "PROVED (stand-in tables, local Postgres $($RUN "$BIN/postgres" --version | awk '{print $3}'))"
