// Bunnyverse Cards, lot CARDS-LADDER-6: writes docs/pending-migrations/cards/143b-ladder6.sql and its rollback. 143 left two subjects alone because 142 had
// refused one pending photo of each (1020 and 1165) after the export 143 was planned on. 143b is the two units of the COMMITTED 143, unchanged but for the
// status of those two photos, in the same DO block (same guards, same checks, same log table). No network, no database, nothing read outside the repository.
//   tsx scripts/cards/gen-ladder6b-sql.mts
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildLadder6b } from '../../src/lib/cards/ladder6b-sql';

const SQL = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..'), 'docs/pending-migrations/cards');
const out = buildLadder6b(readFileSync(path.join(SQL, '143-ladder6.sql'), 'utf8'));
writeFileSync(path.join(SQL, '143b-ladder6.sql'), out.sql);
writeFileSync(path.join(SQL, '143b-ladder6.rollback.sql'), out.rollback);
console.log(`wrote 143b (${out.units} subjects, ${out.sql.length} bytes; rollback ${out.rollback.length} bytes)`);
