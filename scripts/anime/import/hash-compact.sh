#!/usr/bin/env bash
# OtakuQuiz import lot 2026-12: writes <out dir>/hashes.json, the md5 of each compact file's data as Postgres prints the
# jsonb, then regenerates the compact files with that check inside.
#
#   bash scripts/anime/import/hash-compact.sh <out dir> [postgres bin dir]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$(mkdir -p "$1" && cd "$1" && pwd)"; BIN="${2:-/usr/lib/postgresql/16/bin}"
rm -f "$OUT/hashes.json"
node "$HERE/gen-compact.mjs" "$OUT" >/dev/null
WORK="$(mktemp -d)"; PORT=54331
RUN=""; if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$WORK"; chmod 755 "$WORK"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$WORK/data" -A trust -U postgres >/dev/null
$RUN "$BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -c listen_addresses='' -k $WORK" -w start >/dev/null
echo '{' > "$WORK/h.json"; first=1
for f in "$OUT"/oqc[0-9][0-9].json; do
  tag="$(basename "$f" .json)"
  h="$($RUN psql -X -At -h "$WORK" -p "$PORT" -U postgres -d postgres -v d="$(cat "$f")" <<< "select md5((:'d')::jsonb::text)")"
  [ $first = 1 ] || echo ',' >> "$WORK/h.json"; first=0
  printf '"%s":"%s"' "$tag" "$h" >> "$WORK/h.json"
done
echo '}' >> "$WORK/h.json"
cp "$WORK/h.json" "$OUT/hashes.json"
node "$HERE/gen-compact.mjs" "$OUT"
