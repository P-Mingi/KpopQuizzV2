#!/usr/bin/env bash
# OtakuQuiz import lot 2026-12: proves that the compact quiz files (gen-compact.mjs) write exactly the rows of I03.
#
#   bash scripts/anime/import/prove-compact.sh <dir with the I0x files> <dir with the oqcNN files> [postgres bin dir]
#
# Uses the stand-in tables of prove-local.sh (its setup is read from that file, up to its first check). Runs I01, I02 and
# the I03 files, dumps every quiz row of the lot; empties the quizzes, runs the compact files, dumps again; the two dumps
# must be byte-identical. Then a second run of the compact files must change nothing.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DIR="$(cd "$1" && pwd)"; CDIR="$(cd "$2" && pwd)"
SETUP="$(mktemp)"
sed -n '1,/^fails()/p' "$HERE/prove-local.sh" | sed '$d' | sed "s|^DIR=.*|DIR=\"$DIR\"; BIN=\"${3:-/usr/lib/postgresql/16/bin}\"|" > "$SETUP"
source "$SETUP"
mkdir "$WORK/c"; cp "$CDIR"/oqc[0-9][0-9].sql "$WORK/c/"; chmod -R a+rX "$WORK/c"; CDIR="$WORK/c"
D() { Q "select coalesce(string_agg(p.username || '|' || g.slug || '|' || q.title || '|' || q.slug || '|' || q.quiz_type || '|' || q.questions::text || '|' || q.difficulty || '|' || q.status || '|' || coalesce(q.question_count::text, 'N') || '|' || q.site_id || '|' || coalesce(q.spoiler_arc_ord::text, 'N') || '|' || coalesce(q.spoiler_scope, 'N'), E'\n' order by q.slug), '') from quizzes q join profiles p on p.id = q.creator_id join groups g on g.id = q.group_id"; }
Q "insert into auth.users (email) select 'oq_creator_' || n || '@team.bunnyverse.org' from generate_series(31, 60) n" >/dev/null
F "$DIR/I01-team-accounts.sql"; F "$DIR/I02-series.sql"
for f in "$DIR"/I03-quizzes-[0-9][0-9].sql; do F "$f"; done
D > "$WORK/a.txt"
Q "delete from quizzes" >/dev/null
for f in "$CDIR"/oqc[0-9][0-9].sql; do F "$f"; done
D > "$WORK/b.txt"
N="$(Q "select count(*) || ' quizzes, ' || sum(jsonb_array_length(questions)) || ' questions' from quizzes")"
if cmp -s "$WORK/a.txt" "$WORK/b.txt"; then echo "ok   compact rows are byte-identical to I03 ($N, $(wc -c < "$WORK/a.txt") bytes compared)"; else echo "FAIL: rows differ"; diff "$WORK/a.txt" "$WORK/b.txt" | head -5; exit 1; fi
H1="$(Q "select md5(string_agg(slug || questions::text || updated_at, '|' order by slug)) from quizzes")"
for f in "$CDIR"/oqc[0-9][0-9].sql; do F "$f"; done
H2="$(Q "select md5(string_agg(slug || questions::text || updated_at, '|' order by slug)) from quizzes")"
[ "$H1" = "$H2" ] && echo "ok   second run of the compact files changes nothing" || { echo "FAIL: second run changed rows"; exit 1; }
if grep -q "md5(d::text)" "$CDIR/oqc01.sql"; then
  sed '3s/"question"/"questiom"/; 3s/a/e/' "$CDIR/oqc01.sql" > "$WORK/c/bad.sql"; chmod a+r "$WORK/c/bad.sql"
  if F "$WORK/c/bad.sql" 2>"$WORK/err"; then echo "FAIL: a damaged file ran"; exit 1; fi
  grep -q "damaged on the way" "$WORK/err" && echo "ok   a file with one changed letter is refused before any write" || { echo "FAIL: wrong error"; cat "$WORK/err"; exit 1; }
fi
echo PROVED
