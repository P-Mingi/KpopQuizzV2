# CMA gaps, step S1 (plan, boards and corrections)

One line each: where, what differs, what was built, why.

- flow-community step 6 and 8: the board posts `/onboard { birth_ym, rules_version }` at the age confirmation but the two alerts exist only at step 4. Built: the onboard payload carries both alert fields (correction 5), the client sends the current switch values then and a `PATCH /api/community/me/prefs` at Done if one moved. Why: the under-15 lock must be known before steps 3 and 4.
- flow-community step 9, system line `@hanbyul_skz joined STAY space` (one per joiner): built as the synthetic join line of correction 7 (one per day, from 3 joins, 3 handles then "and N more"), never stored. Why: correction 7 overrides the board.
- Plan 11.4 `cm_mod_act(p_action, ..., p_duration, ...)`: built with `p_actions jsonb` (an array) because correction 2 makes one decision several rows. Why: Hide plus Mute 24 h is one decision.
- Plan 6.5 "Members (search, role, sanctions history, notes)": no table in 11.2. Built `cm_member_notes` and `cm_member_note`. Why: S18 and S27 show the notes.
- Plan 9.2 and 11.9: holds and flags reach the queue "from filter flags" with no table named. Built filter rows in `cm_reports` (`source = filter`). Why: one queue source, one SLA clock.
- Board S26 "undo within 10 s for hide": no RPC in 11.4. Built `cm_mod_undo`.
- Plan 8.9 alerts "Mentions and replies in the bell": no column. Built `cm_profiles.bell_mentions` and per-space `cm_members.notif`.
- Plan 5.2 unlock gates: SQL enforces only Supply at opening; Demand, Traffic and Capacity stay in `unlock.ts` and the owner's click, as the plan says the owner clicks Open.
- Plan 6.3 blank staff cells (comments, reactions, reports, posts): built as no cap, like lane D's `limits.ts`.
- Plan 3.2 reserved slug `lounge` against the URL `/community/lounge`: a Lounge must take exactly `lounge`, a fandom space may not.
- Plan 17.8 "one `cm_mod_actions` row per GIF block": built one bundle and one audit row per affected author so each author can appeal (correction 2 makes the appeal unique per bundle).
- COMMON.md says 9 base link domains, plan 9.2 lists 8: lane D built 8; `cm_link_allow` seeds are lane A's S2 choice, to settle with ORCH.
