// CARDS-C1b: writes the Holo face frame SQL (apply and rollback) from docs/design/cards/data/holo-focal/focal.json. The files go outside git
// (the owner runs them in the Supabase SQL Editor). No network, no database.
//   tsx scripts/cards/gen-holo-focal-sql.mts <out dir>     (for example /Users/louis/IT/Dev/projects/KpopQuizzV2/docs/chantier/sql)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { holoFocalRollback, holoFocalSql } from '../../src/lib/cards/holo-focal';

import type { HoloFocalRow } from '../../src/lib/cards/holo-focal';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2];
  if (!outDir) throw new Error('usage: gen-holo-focal-sql.mts <out dir>');
  const data = JSON.parse(readFileSync(path.join(REPO, 'docs/design/cards/data/holo-focal/focal.json'), 'utf8')) as {
    checked_on: string;
    rows: Array<{ photo: number; num: string; from: { fx: number; fy: number }; to: { fx: number; fy: number }; write: boolean }>;
  };
  const rows: HoloFocalRow[] = data.rows.filter((r) => r.write).map((r) => ({ photo: r.photo, num: r.num, from: r.from, to: r.to }));
  writeFileSync(path.join(outDir, 'CARDS-C1b-holo-focal.sql'), holoFocalSql(rows, data.checked_on));
  writeFileSync(path.join(outDir, 'CARDS-C1b-holo-focal-rollback.sql'), holoFocalRollback(rows, data.checked_on));
  console.log(`wrote ${rows.length} photos to ${outDir}`);
}
