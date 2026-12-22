import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ABUSE_SEED } from './abuse-seed';
import { buildTermSet, filterText } from './index';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, '../../../../../../docs/pending-migrations/v12-community-posts.sql'), 'utf8');
// the same expression as engine.test.ts
const SQL_TERMS = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => m[1]!);

describe('the embedded abuse list equals the community migration', () => {
  it('has exactly the block terms of v12-community-posts.sql, in order', () => {
    expect(ABUSE_SEED.map((t) => t.term)).toEqual(SQL_TERMS);
    expect(ABUSE_SEED.every((t) => t.action === 'block')).toBe(true);
    expect(ABUSE_SEED.length).toBe(175);
  });

  it('has no term twice', () => {
    expect(new Set(ABUSE_SEED.map((t) => t.term)).size).toBe(ABUSE_SEED.length);
  });

  it('is enough for the engine to block abuse with no database', () => {
    const r = filterText('you are a bitch', { site: 'kpop', channel: 'chat', tier: 'member', terms: buildTermSet(ABUSE_SEED), names: [] });
    expect(r).toMatchObject({ verdict: 'block', category: 'abuse' });
  });
});
