// COMMUNITY-V2 CM-3c: the sticker contract cases (contract-cases.ts, STICKER_CASES) run against the fake store, one fresh world per case.

import { describe, it } from 'vitest';

import { fakeDriver, runCase, STICKER_CASES } from './contract-cases';

describe('fake store: the sticker contract cases', () => {
  for (const c of STICKER_CASES) {
    it(`${c.id}: ${c.title}`, async () => {
      await runCase(fakeDriver(), c);
    });
  }
});
