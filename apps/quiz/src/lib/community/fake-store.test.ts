// COMMUNITY-1: the shared contract cases (contract-cases.ts) run against the fake store, one fresh world per case.

import { describe, it } from 'vitest';

import { CASES, fakeDriver, runCase } from './contract-cases';

describe('fake store: the shared contract cases', () => {
  for (const c of CASES) {
    it(`${c.id}: ${c.title}`, async () => {
      await runCase(fakeDriver(), c);
    });
  }
});
