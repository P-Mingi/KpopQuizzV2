# CMA report, step S1 (COMMUNITY-1, lane A): the contract freeze

## Commits

- `ecde088` COMMUNITY-1: the plan with section 17 folded in (17.15)
- `acb4cd1` F0 (asked by lane CMA): the 7 COMMUNITY-1 flags and KLIPY_API_KEY in O1_FLAGS, flags-env.md and the LANES.md ORCH row
- `38ec4ab` COMMUNITY-1 S1 (CMA): CONTRACT.md, closed lists and constants, contract types
- `feba06c` COMMUNITY-1 S1 (CMA): fake store, typed RPC caller, shared contract cases, flags
- `0dce618` COMMUNITY-1 S1 (CMA): report, gaps and request
- a last commit: staff cells of the limits are no cap (comments, reactions, reports, posts), as in lane D's `limits.ts`

## What is built

- `docs/community/PLAN-community.md` (the 13 changes of 17.15, in order, nothing else) and `PLAN-community-GIF.md` (section 17, unchanged).
- `docs/community/CONTRACT.md`: 36 tables, 87 RPCs (69 service, 10 signed-in, 8 public), 95 error codes, 47 route rows, 9 Realtime events,
  13 report reasons, 42 audit actions, the limits, floors, reserved slugs and flairs, the two flow walk-throughs, 23 decisions, flags.
- `apps/quiz/src/lib/community/`: `types.ts` (closed lists, constants, `CmError`), `contract.types.ts` (rows, redacted shapes, `CmRpcMap`,
  `CM_RPC_PARAMS`, `CM_RPC_GRANTS`, `CM_ROUTES`, `CM_TABLES`, Realtime payloads), `fake-store.ts` (every RPC), `server/rpc.ts`
  (typed caller, `cm:<code>` to `CmError`, `errorAnswer`), `contract-cases.ts` (63 cases, one seed, a `CaseDriver`), `flags.ts`.
- Tests: `fake-store.test.ts` (the 63 cases), `fake-store-extra.test.ts`, `contract-doc.test.ts` (the document against the code tables),
  `types.test.ts`, `flags.test.ts`, `server/rpc.test.ts`: 92 tests.
- F0: `O1_FLAGS` (7 flags), `O1_SECRET_NAMES` (`KLIPY_API_KEY`), `flags-env.md` (7 flag rows, 1 secret row), LANES.md ORCH row.

## Against the plan and the boards

All ten corrections are in the contract and each has a case: 1 (`cm_mod_apply` internal), 2 (bundle, one notice, appeals unique per bundle),
3 (`assigned_to`, never the decider, never probation, 7 days), 4 and 5 (onboard payload and `PATCH me/prefs`), 6 (`rules/accept`),
7 (join line in `cm_history`), 8 (a comment reply is one `cm_reply`), 9 and 10 (copy and time, in the walk-through and conventions).
The gaps and choices are in `docs/o1/reports/CMA/GAPS.md` and section 11 of CONTRACT.md. Lane D's S1 files were read from `o1/cmd`:
filter categories and channels align (`HIT_CATEGORIES`, `HIT_CHANNELS`); `limits.ts` staff cells are `null` and so are mine.

## Gates (real output)

```
$ cd apps/quiz && npx tsc --noEmit --incremental false ; echo $?
0
$ npx vitest run src/lib/community
 Test Files  6 passed (6)
      Tests  92 passed (92)
$ npx vitest run src/lib/community src/lib/site/registry.test.ts src/lib/site/contract.test.ts
 Test Files  1 failed | 7 passed (8)
      Tests  1 failed | 227 passed (228)
 FAIL ... contract.test.ts > lanes (LANES.md) > every lane of BACKLOG section 1 and OWNERSHIP.json ...
   "section 1: lanes differ from OWNERSHIP.json (ORCH F0 ... CARDS CMA CMB CMC CMD)"
$ git diff origin/main -- . | grep -nP '[\x{2013}\x{2014}\x{2026}]' | wc -l
0
```

The one failure exists before this lot's F0 commit (checked by restoring the two F0 files and rerunning: the same single failure). It comes
from the setup commit that added CMA to CMD to OWNERSHIP.json. Request filed: `docs/o1/requests/CMA.md`. The flags tests (`the flag table lists exactly O1_FLAGS`,
`the secret table lists exactly O1_SECRET_NAMES`) and the LANES flags assignment pass with the new rows.

## Left (S2, not started)

SQL files C01 to C08, LC01, LC02 with rollbacks and Verify lines, the PGlite driver for `contract-cases.ts`, `tests/*.sql`, the
matrix and limits comparison against lane D's `permissions.ts` and `limits.ts`, the EXPLAIN script. C06 and C07 need ORCH's
`docs/o1/reports/CMA/prod-definitions.md`.
