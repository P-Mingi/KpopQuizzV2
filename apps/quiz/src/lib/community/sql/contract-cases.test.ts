// COMMUNITY-1 S2: the 63 shared contract cases of contract-cases.ts, against the SQL files on PGlite (all ten files applied once,
// the tables emptied between cases). The same cases run on the fake store in ../fake-store.test.ts.
// CM-PC01: the private file CM-PC01-card.sql (docs/community/sql, never in git) is applied after the C files when it is there, because the shared case of the
// profile card now pins the card without a bio. Without that file the one case that reads the bio of the card is skipped (C01 alone still returns the bio of an 18+ account).

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, it, vi } from 'vitest';

import { CASES, runCase } from '../contract-cases';

import { SqlDriver } from './driver';
import { apply, FILES, freshDb, inGuardWindow } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findPc01(): string | null {
  const cands = [process.env.CM_PC01_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  const dir = cands.find((c) => c && existsSync(path.join(c, 'CM-PC01-card.sql')));
  return dir ? readFileSync(path.join(dir, 'CM-PC01-card.sql'), 'utf8') : null;
}
const PC01 = findPc01();
const NEEDS_PC01 = new Set(['profile.card-redacts-and-spaces-row']);

describe('SQL: the shared contract cases', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    // AUTOMOD-1 (AM0x) changes the report rules on purpose (MOD2, MOD8, MOD9, MOD11, MOD12): the cases here pin C01 to C06, see am01.test.ts for the new rules.
    await apply(db, FILES.filter((f) => !/C07|C08|LC0[12]|AM0/.test(f)));
    if (PC01) {
      if (inGuardWindow(new Date())) {
        const at = new Date(); at.setUTCHours(0, 31, 0, 0);
        if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
        vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
        try { await db.exec(PC01); } finally { vi.useRealTimers(); }
      } else await db.exec(PC01);
    }
  });
  for (const c of CASES) {
    it.skipIf(NEEDS_PC01.has(c.id) && !PC01)(`${c.id}: ${c.title}`, async () => {
      await runCase(await SqlDriver.create(db), c);
    });
  }
});
