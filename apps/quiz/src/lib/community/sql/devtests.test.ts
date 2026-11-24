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
    await apply(db, FILES.filter((f) => !/C07|C08|LC0[12]/.test(f)));
  });
  it('there are the six files', () => { expect(tests.length).toBe(6); });
  for (const f of tests) {
    it(f, async () => {
      try { await db.exec(readSql(`tests/${f}`)); } finally { await db.exec('rollback').catch(() => undefined); }
    });
  }
  it('explain/hot-queries.sql runs and prints the 17 plans', async () => {
    try {
      const res = await db.exec(readSql('explain/hot-queries.sql'));
      const plans = res.filter((r) => r.fields.some((f) => f.name === 'QUERY PLAN'));
      expect(plans.length).toBe(17);
      expect(plans.every((r) => r.rows.some((x) => String((x as Record<string, unknown>)['QUERY PLAN']).startsWith('Execution Time')))).toBe(true);
    } finally { await db.exec('rollback').catch(() => undefined); }
  });
});
