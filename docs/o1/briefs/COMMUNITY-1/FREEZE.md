# COMMUNITY-1: the S1 freeze (ORCH, 2026-11-24)

The contract is frozen on the train `o1/cm` at the merge of lanes A and D (S1). Every lane builds on it from here.

- Contract: `docs/community/CONTRACT.md` (36 tables, 87 RPCs, 95 error codes, 47 routes, 9 Realtime events, 63 shared cases),
  `apps/quiz/src/lib/community/contract.types.ts`, `types.ts`, `fake-store.ts`, `server/rpc.ts`, `contract-cases.ts`,
  `flags.ts`.
- Lane D's S1: `lib/community/filters/**` (import from `@/lib/community/filters`: `filterText`, `filterGifQuery`,
  `filterGifMeta`, the verdict shape in `filters/types.ts`), `permissions.ts` (`resolveRole`, `can`, `canDecideAppeal`),
  `tiers.ts`, `limits.ts`. Names are frozen: add, never rename.
- The plan with section 17 folded in: `docs/community/PLAN-community.md` and `PLAN-community-GIF.md`.

## Rulings

1. The 23 decisions of CONTRACT.md section 11 are accepted.
2. The base link allowlist is the 8 domains of plan 9.2 (kpopquiz.org, bunnyverse.org, youtube.com, youtu.be,
   open.spotify.com, music.apple.com, weverse.io, wikipedia.org). "9.2" in COMMON.md was a section number.
3. Staff have no cap on comments, reactions, reports and posts (limits.ts `null` cells, mirrored by the contract).
4. Onboarding: `/api/community/onboard` carries the current values of the two alert switches; at Done a
   `PATCH /api/community/me/prefs` is sent only if one moved (contract section 10).
5. Route mapping of a filter verdict (lanes B, C, D): block = 422 with `message` and `spans`, the composer keeps the text;
   hold = stored with `p_hold` (held, author only); flag = published and queued; care = published plus `CARE_CARD`, also shown
   when `care` is true on a block or a hold. Roles: `resolveRole(facts)` then `can(role, action, ctx)`.
6. RPC results carry `effects` (`removed`, `restored`, `kicks`, `pings`, `room_state`, `gif_channels`, `alerts`): routes send
   Realtime, emails and alerts from them, never from their own guesses.
7. `cm_history` returns synthetic `join_line` items (correction 7): lane B renders them as the system line.
8. Lanes are registered (LANES.md rows, `contract.test.ts` ADDED_LANES on the owner rule of the lot prompt).

## Contract changes from here

Only lane A edits the contract. Another lane that needs a change writes it in `docs/o1/requests/<LANE>.md` and says so in
its report; ORCH relays to lane A, which commits it on `o1/cma`; ORCH merges it into the train and the lanes merge the train.
Every lane merges `o1/cm` into its branch when ORCH announces a new train commit (`git merge o1/cm`, never a rebase).
