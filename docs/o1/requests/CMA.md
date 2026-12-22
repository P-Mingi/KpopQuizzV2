# CMA requests (to ORCH)

1. `apps/quiz/src/lib/site/contract.test.ts` lanes test (`checkLanes`) fails before and after this lot's F0 commit with "section 1: lanes differ from OWNERSHIP.json (... CARDS CMA CMB CMC CMD)". The cause is the COMMUNITY-1 setup commit (`11c4363`): OWNERSHIP.json gained CMA to CMD, `docs/o1/contracts/LANES.md` section 1 and the test's `ADDED_LANES` did not. Fixing it means a row per lane in LANES.md (F0 file) and the four names in `ADDED_LANES` (a test edit: it needs an owner rule under the RATCHET law). Not done by CMA.
2. The F0 commit also edited `docs/o1/contracts/LANES.md` section 2 (the ORCH row lists the seven new flags), because `checkLanes` compares the flags table of `flags-env.md` with that row. Only that cell changed.

## CM-1b E2 CMB5: register NET_COMMUNITY_LEGAL (asked of ORCH, F0 owns the three files)

The new server flag NET_COMMUNITY_LEGAL (read by `legalDraftsOn()` in apps/quiz/src/lib/community/flags.ts, off by default) is not yet in the registry
or the contract tables: CMA does not own those files. Three one-line edits, all or none (contract.test.ts fails with only some):

1. apps/quiz/src/lib/site/registry.ts, in O1_FLAGS after NET_COMMUNITY_GIF_PROVIDER: `{ name: 'NET_COMMUNITY_LEGAL', scope: 'server', lane: 'ORCH', reserved: false },`
2. docs/o1/contracts/flags-env.md, flag table, row after NET_COMMUNITY_GIF_PROVIDER: `| NET_COMMUNITY_LEGAL | server | ORCH | with NET_COMMUNITY: the community legal drafts (terms, privacy, hub legal pages) replace today's texts (legalDraftsOn()). Set by the owner only after counsel (CM-1b CMB5) | NET_COMMUNITY alone keeps today's terms and privacy texts, byte for byte. Default |`
3. docs/o1/contracts/LANES.md line 78 (ORCH flags cell): append `, NET_COMMUNITY_LEGAL` after NET_COMMUNITY_GIF_PROVIDER.

Then in apps/quiz/src/lib/community/flags.test.ts add 'NET_COMMUNITY_LEGAL' to COMMUNITY_FLAGS and say "eight names".
