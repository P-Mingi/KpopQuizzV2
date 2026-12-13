// CM-1b REG3: the one place that decides skip or fail for a missing precondition of a community spec. The rule and its reasons: src/lib/community/e2e/run-mode.ts.
// In a community run (COMMUNITY_E2E=1) a missing precondition fails the test with its reason; in any other run it skips with the same reason.
// A switch that picks the kind of run (writes off, flag-off mode, a project the spec does not fit) is not a precondition: use test.skip for those.
import { isCommunityRun, preconditionOutcome } from '../../src/lib/community/e2e/run-mode';

import type { test as playwrightTest } from '@playwright/test';

export const COMMUNITY_RUN = isCommunityRun(process.env);

/** Call inside a test or a hook. `missing` true: fail (community run) or skip (other runs), with `reason`. */
export function precondition(t: typeof playwrightTest, missing: boolean, reason: string): void {
  const outcome = preconditionOutcome(process.env, missing);
  if (outcome === 'ok') return;
  if (outcome === 'fail') throw new Error(`community run (COMMUNITY_E2E=1): precondition missing: ${reason}`);
  t.skip(true, reason);
}

/** For a whole file or describe block, where the precondition is known at load time: it runs before each test. */
export function requireEach(t: typeof playwrightTest, missing: boolean, reason: string): void {
  t.beforeEach(() => { precondition(t, missing, reason); });
}
