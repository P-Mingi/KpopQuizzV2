#!/bin/bash
# The second pass of the community e2e on o1-scratch (S3). Scratch only, settings only through scripts/o1/env.sh, builds only inside the build lock.
# Run it on an idle machine, one step at a time, from anywhere:
#   second-pass.sh build kpop|anime      next build with the community flags (NEXT_PUBLIC_NET_ORIGINS points at the local server)
#   second-pass.sh serve kpop|anime|hub  next start in the background (kpop :3021, anime :3022 under /anime, hub :3023), NET_COMMUNITY_TIMING=1.
#                                        Ports: env KPOP_PORT, ANIME_PORT, HUB_PORT (a lane runs on its own, docs/o1/ports.tsv). Refuses a port that is already taken.
#                                        The PIDs it starts are written to $OUT/pids/serve-<site>.pid with their start time, and only those are stopped by "stop"
#                                        (a PID whose start time no longer matches is a reused one and is left alone)
#   second-pass.sh gifs [kpop|anime]     lifts the fixture GIF blocks (scratch-reset-gifs.sql), then gifs.spec, desktop then mobile, lifting again between the two:
#                                        the staff spec blocks a GIF everywhere and nothing lifts it, so every run took one GIF out of the catalog; each project waits 65 s
#                                        first (the same GIF by the same fan inside 60 s is refused as a duplicate, which is right). anime: the Anime Lounge of the anime
#                                        server (base path /anime), A = o1_dual, B = o1_admin_reviewer (a member there), STAFF = its moderator o1_anime_new at aal2
#   second-pass.sh sessions              the storage states (valid a few hours; run before each pass)
#   second-pass.sh specs                 every community spec but the member ones, desktop then mobile (log in $OUT)
#   second-pass.sh member                the member specs: reset the fresh fan, onboarding; the rest; reset, under 15; then the seed again
#   second-pass.sh anime                 the spoiler post and the Anime Lounge chat against the anime server
#   second-pass.sh load                  the load test with the stage timings (10 minutes)
#   second-pass.sh cls                   the CLS spec, both projects
#   second-pass.sh stop                  stops the servers THIS run started (the PIDs of $OUT/pids, never a pattern) and removes .next and test-results
# $OUT is the run folder: logs and pids. Its default carries the name of the worktree ($TMPDIR/cm-second-pass-<worktree>), so two lanes never share a pid file;
# give each lane its own ports as well.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$(cd "$HERE/../../.." && pwd)"
LANE="$(cd "$APP/../.." && pwd)"
O1="${O1_WORKTREE:-/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1}"
OUT="${OUT:-${TMPDIR:-/tmp}/cm-second-pass-$(basename "$LANE")}"; mkdir -p "$OUT"
FLAGS=(NEXT_PUBLIC_UX_V1=1 NEXT_PUBLIC_UX_V12=1 NET_COMMUNITY=1 NEXT_PUBLIC_NET_COMMUNITY=1 NET_COMMUNITY_CHAT=1 NET_COMMUNITY_GIFS=1 NET_COMMUNITY_GIF_PROVIDER=fixture NET_COMMUNITY_ALLOW_FIXTURE=1)
KPOP_PORT="${KPOP_PORT:-3021}"; ANIME_PORT="${ANIME_PORT:-3022}"; HUB_PORT="${HUB_PORT:-3023}"
site="${2:-kpop}"; port="$KPOP_PORT"
case "$site" in anime) port="$ANIME_PORT" ;; hub) port="$HUB_PORT" ;; esac
origin="$site=http://localhost:$port"
PIDS="$OUT/pids"; mkdir -p "$PIDS"
# One pid file line: "<pid> <start time>". The start time is what tells a reused pid from the one this script started.
started_at() { ps -o lstart= -p "$1" 2>/dev/null | tr -s ' ' | sed 's/^ //; s/ $//'; }
pidline() { echo "$1 $(started_at "$1")"; }
# A listener is ours when its working directory is this app (next start runs from $APP).
ours() { lsof -a -p "$1" -d cwd -Fn 2>/dev/null | grep -qx "n$APP"; }
# Every descendant of a pid, then the pid itself: a PID this script started and its children, never a name match.
killtree() { local p="$1" c; for c in $(pgrep -P "$p" 2>/dev/null); do killtree "$c"; done; kill "$p" 2>/dev/null || true; }
envs() { grep -E '^ADMIN_USER_IDS=' "$APP/e2e/.auth/cm-e2e.env" 2>/dev/null; }
sql() { "$O1/scripts/o1/migrate-dev.sh" --branch scratch "$HERE/$1"; }
specs_env() { set -a; . "$APP/e2e/.auth/cm-e2e.env"; set +a; export PLAYWRIGHT_BASE_URL="${BASE:-http://localhost:$KPOP_PORT}"; }
# 90 s a test (the config says 30): on a machine that builds for other lanes at the same time (load 20 to 40) a browser context alone took 25 to 30 s ("browserContext.newPage:
# Test ended"). A time budget of the harness, set here and not in the specs: no assertion, no expect timeout and no delivery budget of a spec changes.
pw() { (cd "$APP" && npx playwright test --retries=0 --reporter=list --timeout="${PW_TIMEOUT:-90000}" "$@"); }

case "${1:-}" in
  build)
    cd "$LANE" && "$O1/scripts/o1/build-lock.sh" run cmb-s3 -- "$O1/scripts/o1/env.sh" scratch -- env "NEXT_PUBLIC_SITE_ID=$site" "NEXT_PUBLIC_NET_ORIGINS=$origin" "${FLAGS[@]}" bash -c 'cd apps/quiz && npm run build' > "$OUT/build-$site.log" 2>&1
    echo "build $site exit $?"; tail -1 "$OUT/build-$site.log" ;;
  serve)
    if lsof -ti "tcp:$port" -sTCP:LISTEN >/dev/null 2>&1; then echo "port $port is already taken: set KPOP_PORT, ANIME_PORT or HUB_PORT" >&2; exit 3; fi
    if [ -s "$PIDS/serve-$site.pid" ]; then echo "$PIDS/serve-$site.pid exists: run stop first (it holds the servers of this run)" >&2; exit 4; fi
    ADMIN="$(envs)"
    cd "$APP" && nohup "$O1/scripts/o1/env.sh" scratch -- env "NEXT_PUBLIC_SITE_ID=$site" "NEXT_PUBLIC_NET_ORIGINS=$origin" "${FLAGS[@]}" NET_COMMUNITY_TIMING=1 ${ADMIN:+"$ADMIN"} npx next start -p "$port" > "$OUT/serve-$site.log" 2>&1 &
    pidline "$!" > "$PIDS/serve-$site.pid"
    # The wrapper chain hands the port to a child: wait for it (90 s at most), then record whoever listens on the port we just checked was free.
    for _ in $(seq 1 45); do lsof -ti "tcp:$port" -sTCP:LISTEN >/dev/null 2>&1 && break; sleep 2; done
    for l in $(lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null); do ours "$l" && pidline "$l" >> "$PIDS/serve-$site.pid"; done
    # A cold server needs 100 s or more for its first page (the database, the ISR render): the first specs of a pass must not pay for it.
    if [ "$site" = kpop ]; then for u in /community /community/stray-kids /community/stray-kids/chat/general; do curl -s -o /dev/null -m 200 "http://localhost:$port$u" || true; done; fi
    echo "serving $site on :$port (pids $(cut -d' ' -f1 "$PIDS/serve-$site.pid" | tr '\n' ' '))" ;;
  sessions) cd "$APP" && "$O1/scripts/o1/env.sh" scratch -- npx tsx e2e/community/seed/sessions.mts | grep -c '^state' ;;
  specs)
    specs_env
    for p in desktop mobile; do
      pw --project=$p e2e/community --grep-invert 'signed in, writes|signed in, reads' > "$OUT/specs-$p.log" 2>&1; echo "specs $p exit $?"
    done ;;
  gifs)
    specs_env
    if [ "$site" = anime ]; then
      export PLAYWRIGHT_BASE_URL="http://localhost:$ANIME_PORT" COMMUNITY_E2E_SPACE=/anime/community/lounge \
        COMMUNITY_E2E_STATE_A="$APP/e2e/.auth/cm-b.json" COMMUNITY_E2E_STATE_B="$APP/e2e/.auth/cm-staff.json" COMMUNITY_E2E_STATE_STAFF="$APP/e2e/.auth/cm-anime-staff.json"
    fi
    for p in desktop mobile; do
      # The first spec sends the first GIF of its search and fan A already sent that GIF in the project before (or in the last pass): the server refuses the same GIF
      # by the same author inside duplicateWindow (60 s, the rule works), so a project starts 65 s after the last GIF was sent. This was the second cause of the mobile failures.
      sleep "${GIF_WINDOW_S:-65}"
      sql scratch-reset-gifs.sql 2>&1 | grep -i "notice\|failed" | sed 's/.*NOTICE: *//'
      pw --project=$p e2e/community/gifs.spec.ts > "$OUT/gifs-$site-$p.log" 2>&1; echo "gifs $site $p exit $?"
    done
    sql scratch-reset-gifs.sql >/dev/null ;;
  member)
    specs_env
    for p in desktop mobile; do
      sql scratch-reset-fresh.sql >/dev/null && pw --project=$p e2e/community/member.spec.ts -g 'onboarding' > "$OUT/member-onboarding-$p.log" 2>&1; echo "onboarding $p exit $?"
      pw --project=$p e2e/community/member.spec.ts --grep-invert 'onboarding|under 15' > "$OUT/member-rest-$p.log" 2>&1; echo "member rest $p exit $?"
      sql scratch-reset-fresh.sql >/dev/null && sql scratch-under15.sql >/dev/null && pw --project=$p e2e/community/member.spec.ts -g 'under 15' > "$OUT/member-under15-$p.log" 2>&1; echo "under 15 $p exit $?"
    done
    sql scratch-reset-fresh.sql >/dev/null; sql scratch-seed.sql | tail -1   # puts the fan back as a new member of stray-kids
    ;;
  anime)
    specs_env; export BASE_ANIME="http://localhost:$ANIME_PORT"
    for p in desktop mobile; do
      PLAYWRIGHT_BASE_URL=$BASE_ANIME COMMUNITY_E2E_SPACE=/anime/community/lounge COMMUNITY_E2E_STATE_A="$APP/e2e/.auth/cm-b.json" COMMUNITY_E2E_STATE_B="$APP/e2e/.auth/cm-mod2.json" \
        pw --project=$p e2e/community/chat-room.spec.ts e2e/community/chat-guest.spec.ts > "$OUT/anime-chat-$p.log" 2>&1; echo "anime chat $p exit $?"
      PLAYWRIGHT_BASE_URL=$BASE_ANIME pw --project=$p e2e/community/member.spec.ts -g 'spoiler' > "$OUT/anime-spoiler-$p.log" 2>&1; echo "anime spoiler $p exit $?"
    done ;;
  load)
    cd "$APP" && "$O1/scripts/o1/env.sh" scratch -- npx tsx e2e/community/seed/sessions.mts >/dev/null &&
    "$O1/scripts/o1/env.sh" scratch -- npx tsx scripts/community-load/chat-load.mts --real --base "http://localhost:$KPOP_PORT" --channel "${CHANNEL:-21}" --space "${SPACE_ID:-10}" --limit-connections 500 \
      --sessions e2e/.auth/cm-load-sessions.json --owner-go "${OWNER_GO:?set OWNER_GO to the words of the go}" --subscribers 200 --senders 5 --minutes 10 --per-sender-s 17 --out "$OUT/load-result.json"
    echo "load exit $?" ;;
  cls) specs_env; for p in desktop mobile; do pw --project=$p e2e/community/chat-cls.spec.ts > "$OUT/cls-$p.log" 2>&1; echo "cls $p exit $?"; done ;;
  stop)
    for f in "$PIDS"/serve-*.pid; do
      [ -f "$f" ] || continue
      while read -r p started; do
        [ -n "$p" ] || continue
        [ -n "$started" ] && [ "$(started_at "$p")" = "$started" ] && killtree "$p"
      done < "$f"
      rm -f "$f"
    done
    rm -rf "$APP/.next" "$APP/test-results" "$APP/playwright-report"; echo stopped ;;
  *) sed -n 2,15p "$0" ;;
esac
