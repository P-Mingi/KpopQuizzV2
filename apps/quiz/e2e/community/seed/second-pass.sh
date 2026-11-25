#!/bin/bash
# The second pass of the community e2e on o1-scratch (S3). Scratch only, settings only through scripts/o1/env.sh, builds only inside the build lock.
# Run it on an idle machine, one step at a time, from anywhere:
#   second-pass.sh build kpop|anime      next build with the community flags (NEXT_PUBLIC_NET_ORIGINS points at the local server)
#   second-pass.sh serve kpop|anime      next start in the background (kpop :3021, anime :3022 under /anime), NET_COMMUNITY_TIMING=1
#   second-pass.sh sessions              the storage states (valid a few hours; run before each pass)
#   second-pass.sh specs                 every community spec but the member ones, desktop then mobile (log in $OUT)
#   second-pass.sh member                the member specs: reset the fresh fan, onboarding; the rest; reset, under 15; then the seed again
#   second-pass.sh anime                 the spoiler post and the Anime Lounge chat against the anime server
#   second-pass.sh load                  the load test with the stage timings (10 minutes)
#   second-pass.sh cls                   the CLS spec, both projects
#   second-pass.sh stop                  stops the servers and removes .next and test-results
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$(cd "$HERE/../../.." && pwd)"
LANE="$(cd "$APP/../.." && pwd)"
O1="${O1_WORKTREE:-/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1}"
OUT="${OUT:-${TMPDIR:-/tmp}/cm-second-pass}"; mkdir -p "$OUT"
FLAGS=(NEXT_PUBLIC_UX_V1=1 NEXT_PUBLIC_UX_V12=1 NET_COMMUNITY=1 NEXT_PUBLIC_NET_COMMUNITY=1 NET_COMMUNITY_CHAT=1 NET_COMMUNITY_GIFS=1 NET_COMMUNITY_GIF_PROVIDER=fixture NET_COMMUNITY_ALLOW_FIXTURE=1)
site="${2:-kpop}"; port=3021; origin="kpop=http://localhost:3021"
[ "$site" = anime ] && { port=3022; origin="anime=http://localhost:3022"; }
envs() { grep -E '^ADMIN_USER_IDS=' "$APP/e2e/.auth/cm-e2e.env" 2>/dev/null; }
sql() { "$O1/scripts/o1/migrate-dev.sh" --branch scratch "$HERE/$1"; }
specs_env() { set -a; . "$APP/e2e/.auth/cm-e2e.env"; set +a; export PLAYWRIGHT_BASE_URL="${BASE:-http://localhost:3021}"; }
pw() { (cd "$APP" && npx playwright test --retries=0 --reporter=list "$@"); }

case "${1:-}" in
  build)
    cd "$LANE" && "$O1/scripts/o1/build-lock.sh" run cmb-s3 -- "$O1/scripts/o1/env.sh" scratch -- env "NEXT_PUBLIC_SITE_ID=$site" "NEXT_PUBLIC_NET_ORIGINS=$origin" "${FLAGS[@]}" bash -c 'cd apps/quiz && npm run build' > "$OUT/build-$site.log" 2>&1
    echo "build $site exit $?"; tail -1 "$OUT/build-$site.log" ;;
  serve)
    ADMIN="$(envs)"
    cd "$APP" && nohup "$O1/scripts/o1/env.sh" scratch -- env "NEXT_PUBLIC_SITE_ID=$site" "NEXT_PUBLIC_NET_ORIGINS=$origin" "${FLAGS[@]}" NET_COMMUNITY_TIMING=1 ${ADMIN:+"$ADMIN"} npx next start -p "$port" > "$OUT/serve-$site.log" 2>&1 &
    sleep 8; echo "serving $site on :$port" ;;
  sessions) cd "$APP" && "$O1/scripts/o1/env.sh" scratch -- npx tsx e2e/community/seed/sessions.mts | grep -c '^state' ;;
  specs)
    specs_env
    for p in desktop mobile; do
      pw --project=$p e2e/community --grep-invert 'signed in, writes|signed in, reads' > "$OUT/specs-$p.log" 2>&1; echo "specs $p exit $?"
    done ;;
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
    specs_env; export BASE_ANIME="http://localhost:3022"
    for p in desktop mobile; do
      PLAYWRIGHT_BASE_URL=$BASE_ANIME COMMUNITY_E2E_SPACE=/anime/community/lounge COMMUNITY_E2E_STATE_A="$APP/e2e/.auth/cm-b.json" COMMUNITY_E2E_STATE_B="$APP/e2e/.auth/cm-mod2.json" \
        pw --project=$p e2e/community/chat-room.spec.ts e2e/community/chat-guest.spec.ts > "$OUT/anime-chat-$p.log" 2>&1; echo "anime chat $p exit $?"
      PLAYWRIGHT_BASE_URL=$BASE_ANIME pw --project=$p e2e/community/member.spec.ts -g 'spoiler' > "$OUT/anime-spoiler-$p.log" 2>&1; echo "anime spoiler $p exit $?"
    done ;;
  load)
    cd "$APP" && "$O1/scripts/o1/env.sh" scratch -- npx tsx e2e/community/seed/sessions.mts >/dev/null &&
    "$O1/scripts/o1/env.sh" scratch -- npx tsx scripts/community-load/chat-load.mts --real --base http://localhost:3021 --channel "${CHANNEL:-21}" --space "${SPACE_ID:-10}" --limit-connections 500 \
      --sessions e2e/.auth/cm-load-sessions.json --owner-go "${OWNER_GO:?set OWNER_GO to the words of the go}" --subscribers 200 --senders 5 --minutes 10 --per-sender-s 17 --out "$OUT/load-result.json"
    echo "load exit $?" ;;
  cls) specs_env; for p in desktop mobile; do pw --project=$p e2e/community/chat-cls.spec.ts > "$OUT/cls-$p.log" 2>&1; echo "cls $p exit $?"; done ;;
  stop) pkill -f 'next start -p 302' ; rm -rf "$APP/.next" "$APP/test-results" "$APP/playwright-report"; echo stopped ;;
  *) sed -n 2,16p "$0" ;;
esac
