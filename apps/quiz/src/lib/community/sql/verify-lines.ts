// AUTOMOD-1 (lane CMA): the `-- Verify: <query>;   expect <value>` lines of a SQL file, evaluated. A line without `expect` is prose and is skipped.
// The value format is that of the owner's SQL Editor: booleans t or f, one row, columns joined by ", ".
import type { PGlite } from '@electric-sql/pglite';

export interface VerifyLine { sql: string; expect: string }

export function verifyLines(text: string): VerifyLine[] {
  const out: VerifyLine[] = [];
  for (const l of text.split('\n')) {
    const m = /^-- Verify:\s*(.*?);\s+expect\s+(.*?)\s*$/.exec(l);
    if (m) out.push({ sql: m[1]!, expect: m[2]! });
  }
  return out;
}

export async function evalVerify(db: PGlite, v: VerifyLine): Promise<string> {
  const r = await db.query<unknown[]>(v.sql, [], { rowMode: 'array' });
  const row = r.rows[0];
  if (!row) return '';
  return row.map((x) => (x === true ? 't' : x === false ? 'f' : x === null ? 'null' : String(x))).join(', ');
}
