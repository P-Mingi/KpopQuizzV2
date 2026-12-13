// CM-1b REG3: when a community e2e spec may skip and when it must fail. One rule, used by every spec of e2e/community/ through e2e/community/run-mode.ts.
//
//   COMMUNITY_E2E=1          this run is meant to test the community (flags on, the seed and the sessions in place): a missing precondition is a FAILURE.
//   COMMUNITY_E2E_FLAGS=off  the flag-off run (every route 404): never a community run, whatever COMMUNITY_E2E says.
//   anything else            not a community run (the default projects of playwright.config.ts on CI, a kpop-only run): a missing precondition skips.
//
// A precondition is something the run must bring: a flag, a storage state, a seeded row, a served page, a tool such as axe. A switch that picks the KIND of run is
// not one and keeps a plain skip: COMMUNITY_E2E_WRITES not 1 (a read-only run), the flag-off mode, a spec that does not apply to the project (a phone for a desktop-only page,
// the K-pop filter on the anime site).

export type RunEnv = Readonly<Record<string, string | undefined>>;

/** True when the run is meant to test the community: COMMUNITY_E2E=1 and not the flag-off run. */
export function isCommunityRun(env: RunEnv): boolean {
  return env.COMMUNITY_E2E === '1' && env.COMMUNITY_E2E_FLAGS !== 'off';
}

export type PreconditionOutcome = 'ok' | 'skip' | 'fail';

/** What a spec does when its precondition is (not) met: nothing, skip, or fail. */
export function preconditionOutcome(env: RunEnv, missing: boolean): PreconditionOutcome {
  if (!missing) return 'ok';
  return isCommunityRun(env) ? 'fail' : 'skip';
}
