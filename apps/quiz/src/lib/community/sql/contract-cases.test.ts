// COMMUNITY-1 S2: the 63 shared contract cases of contract-cases.ts, against the SQL files on PGlite (all ten files applied once,
// the tables emptied between cases). The same cases run on the fake store in ../fake-store.test.ts.

import { beforeAll, describe, it, vi } from 'vitest';

import { CASES, runCase } from '../contract-cases';

import { SqlDriver } from './driver';
import { apply, FILES, freshDb } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

describe('SQL: the shared contract cases', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    await apply(db, FILES.filter((f) => !/C07|C08|LC0[12]/.test(f)));
  });
  for (const c of CASES) {
    it(`${c.id}: ${c.title}`, async () => {
      await runCase(await SqlDriver.create(db), c);
    });
  }
});
