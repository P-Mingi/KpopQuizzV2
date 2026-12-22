// COMMUNITY-1 S2: the o1-dev SQL tests (docs/pending-migrations/community/tests/t*.sql) run on PGlite too, so the files ORCH runs in S3
// are proven here first. Each file is begin ... rollback; a failed assertion raises 'FAIL: ...'.

import { readdirSync } from 'node:fs';
import path from 'node:path';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { apply, COMMUNITY_SQL, FILES, freshDb, readSql } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 180_000 });

const tests = readdirSync(path.join(COMMUNITY_SQL, 'tests')).filter((f) => /^t\d\d-.*\.sql$/.test(f)).sort();

describe('the o1-dev SQL tests on PGlite', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    // AUTOMOD-1 (AM0x) changes the report rules on purpose (MOD2, MOD8, MOD9, MOD11, MOD12): the cases here pin C01 to C06, see am01.test.ts for the new rules.
    await apply(db, FILES.filter((f) => !/C07|C08|LC0[12]|AM0/.test(f)));
  });
  it('there are the six files', () => { expect(tests.length).toBe(6); });
  for (const f of tests) {
    it(f, async () => {
      try { await db.exec(readSql(`tests/${f}`)); } finally { await db.exec('rollback').catch(() => undefined); }
    });
  }
  it('explain/hot-queries.sql runs and ends with the summary of the 18 plans, and prints one full plan on request', async () => {
    try {
      const res = await db.exec(readSql('explain/hot-queries.sql'));
      const summary = res.find((r) => r.fields.some((f) => f.name === 'execution_ms'));
      expect(summary?.rows.length).toBe(18);
      expect(summary?.rows.every((x) => Number((x as Record<string, unknown>).execution_ms) >= 0)).toBe(true);
    } finally { await db.exec('rollback').catch(() => undefined); }
    try {
      const res = await db.exec(`set cm.show = '7';\n${readSql('explain/hot-queries.sql')}`);
      const full = res.find((r) => r.fields.some((f) => f.name === 'plan'));
      expect(String((full?.rows[0] as Record<string, unknown>).plan)).toContain('Execution Time');
    } finally { await db.exec('rollback').catch(() => undefined); await db.exec('reset cm.show').catch(() => undefined); }
  });
});
