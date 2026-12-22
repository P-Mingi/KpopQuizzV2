#!/usr/bin/env bash
# Ignored Build Step of the three Vercel projects (kpopquiz, otakuquiz, fandomverse): the ignoreCommand of
# apps/quiz/vercel.json, run by Vercel in apps/quiz before each build. It overrides the Ignored Build Step of every
# project's dashboard. Exit 0 skips the build, exit 1 builds; any doubt builds.
#
# 1. Until launch (runbook K5b), otakuquiz and fandomverse never built production (D-091, D-092). This replaced their
#    dashboard rule, which vercel.json now overrides. Launch day (K5b, 2026-11-07) set NET_PRODUCTION_HOLD=0: all three
#    projects build production; set it back to 1 to hold the two again. No variable tells a dashboard
#    Redeploy from a git push, so a Redeploy of these two projects unticks "Use project's Ignore Build Step" (OWNER-NOW 8).
# 2. A push whose changes since the branch's last deployment are all under docs/, "Claude outputs/", .github/ or
#    .claude/, or in .md, .sql or test files (*.test.*, *.spec.*, __tests__/, __snapshots__/, the __o1_*__ baselines,
#    apps/quiz/e2e/) does not build (owner, 2026-12-07, VERCEL-BUDGET). docs/data/ is the exception: a route serves
#    docs/data/w5-dataset.md at runtime.
# 3. A Preview of main on otakuquiz or fandomverse never builds: these projects have Preview variables for o1/integration only,
#    so check:env fails. Vercel's docs say a group on Fallback Environment "Same Environment" creates these Previews.
#    VERCEL_ENV=preview only: no production build reaches this rule, before or after launch. See docs/o1/NETTOYAGES.md.
# 4. A tag in the PR title (owner, 2026-12-07, VERCEL-BUDGET), carried by the squash or merge commit of main in
#    VERCEL_GIT_COMMIT_MESSAGE: [deploy: kpop], [deploy: anime], [deploy: hub] (and [deploy: games]), or several
#    separated by commas. A project builds only if it is named. [deploy: none] builds no project (owner, 2026-12-08,
#    ADS-READY-1 decision 6), for a change with no effect on the sites; next to a project name, none is ignored and the
#    named projects build. A tag that names no known project counts as no tag.
#    With no tag, the file rules of point 2 decide (a merge commit of main has no tag: the script says so in the log). docs/o1/OWNER-VERCEL-BUDGET.md says how to tag and how to preview.
set -u

NET_PRODUCTION_HOLD=0

say() { echo "ignore-build: $*"; }

if [ "$NET_PRODUCTION_HOLD" = 1 ] && [ "${VERCEL_ENV:-}" = production ]; then
  case "${VERCEL_PROJECT_NAME:-}" in
    otakuquiz | fandomverse) say "$VERCEL_PROJECT_NAME production is held until launch (K5b), skip"; exit 0 ;;
  esac
fi

if [ "${VERCEL_ENV:-}" = preview ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = main ]; then
  case "${VERCEL_PROJECT_NAME:-}" in
    otakuquiz | fandomverse) say "$VERCEL_PROJECT_NAME Preview of main, created by the group, skip"; exit 0 ;;
  esac
fi

tag=$(printf '%s' "${VERCEL_GIT_COMMIT_MESSAGE:-}" | grep -oiE '\[deploy:[^]]*\]' | head -n 1)
if [ -n "$tag" ]; then
  named=""
  none=""
  for k in $(printf '%s' "$tag" | sed -E 's/^\[[^:]*:(.*)\]$/\1/' | tr 'A-Z,' 'a-z '); do
    case "$k" in
      none) none=1 ;;
      kpop) named="$named kpopquiz" ;;
      anime) named="$named otakuquiz" ;;
      hub) named="$named fandomverse" ;;
      games) named="$named gamersquiz" ;;
    esac
  done
  if [ -n "$named" ]; then
    project="${VERCEL_PROJECT_NAME:-}"
    if [ -z "$project" ]; then say "$tag but no project name, build"; exit 1; fi
    case " $named " in
      *" $project "*) say "$project is named in $tag, build"; exit 1 ;;
      *) say "$project is not named in $tag, skip"; exit 0 ;;
    esac
  fi
  if [ -n "$none" ]; then say "$tag: no project builds, skip"; exit 0; fi
  say "$tag names no known project, the file rules decide"
fi

# A merge commit of main ("Merge pull request #N from <owner>/<branch>") carries no PR title, so it carries no tag. Vercel gives the
# script no title either: VERCEL_GIT_PULL_REQUEST_ID is empty for a push to main, and the GitHub API without a token is
# limited to 60 requests an hour per shared IP. So nothing is looked up: this line only says why the file rules decide
# (2026-12-22, #280 and #281 merged this way: all three projects built). The fix is squash merging only, see
# docs/o1/OWNER-VERCEL-BUDGET.md.
if printf '%s' "${VERCEL_GIT_COMMIT_MESSAGE:-}" | head -n 1 | grep -qE '^Merge pull request #[0-9]+ '; then
  say "merge commit without a usable [deploy: kpop|anime|hub|none] tag: the file rules decide, so every project builds if code changed (squash merge to carry the PR title)"
fi

prev="${VERCEL_GIT_PREVIOUS_SHA:-}"
head="${VERCEL_GIT_COMMIT_SHA:-$(git rev-parse HEAD)}"
if [ -z "$prev" ]; then say "first deployment of the branch, build"; exit 1; fi
if [ "$prev" = "$head" ]; then say "redeploy of the same commit, build"; exit 1; fi
# Vercel clones 10 commits deep: the last deployed commit may be older.
if ! git cat-file -e "$prev^{commit}" 2>/dev/null; then
  git fetch -q --depth=1 origin "$prev" 2>/dev/null || { say "$prev is not in the clone, build"; exit 1; }
fi
# --no-renames: a file moved from src/ into docs/ counts on both sides.
files=$(git diff --no-renames --name-only "$prev" "$head" 2>/dev/null) || { say "no diff from $prev, build"; exit 1; }
if [ -z "$files" ]; then say "no file changed since $prev, build"; exit 1; fi

while IFS= read -r f; do
  case "$f" in
    docs/data/*) say "$f is served at runtime, build"; exit 1 ;;
    docs/* | *.md | *.sql) ;;
    "Claude outputs/"* | .github/* | .claude/*) ;;
    *.test.ts | *.test.tsx | *.test.mts | *.test.mjs | *.test.js | *.spec.ts | *.spec.tsx | *.spec.mjs) ;;
    */__tests__/* | */__snapshots__/* | */__o1_*__/* | apps/quiz/e2e/*) ;;
    *) say "$f changed, build"; exit 1 ;;
  esac
done <<< "$files"
say "only docs, notes, SQL, tests and tooling changed since $prev, skip"
exit 0
