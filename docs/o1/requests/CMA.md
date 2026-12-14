# CMA requests (to ORCH)

1. `apps/quiz/src/lib/site/contract.test.ts` lanes test (`checkLanes`) fails before and after this lot's F0 commit with "section 1: lanes differ from OWNERSHIP.json (... CARDS CMA CMB CMC CMD)". The cause is the COMMUNITY-1 setup commit (`11c4363`): OWNERSHIP.json gained CMA to CMD, `docs/o1/contracts/LANES.md` section 1 and the test's `ADDED_LANES` did not. Fixing it means a row per lane in LANES.md (F0 file) and the four names in `ADDED_LANES` (a test edit: it needs an owner rule under the RATCHET law). Not done by CMA.
2. The F0 commit also edited `docs/o1/contracts/LANES.md` section 2 (the ORCH row lists the seven new flags), because `checkLanes` compares the flags table of `flags-env.md` with that row. Only that cell changed.
