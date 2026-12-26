// AD-1: the ratchet of the journal. Every admin write (a route handler of app/api/admin that is not a plain 404, the admin-only writes
// outside it, every server action of an admin page tree) must record a line. A new write route without one fails here.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

function walk(rel: string): string[] {
  return readdirSync(join(SRC, rel)).flatMap((name) => {
    const child = join(rel, name);
    return statSync(join(SRC, child)).isDirectory() ? walk(child) : [relative(SRC, join(SRC, child))];
  });
}

const WRITE = /^export async function (POST|PUT|PATCH|DELETE)\b[\s\S]*?\n\}/gm;
const RECORDS = /\b(?:journaled|logAdminAction)\(/;
const NOTHING_WRITTEN = /^[^{]*\{\s*return (?:adminNotFound|notFoundHandler)\(\);\s*\}$/;

/** A method that only answers the 404 after the guard (no write at all). */
const ONLY_404 = /if \(!gate\.ok\) return gate\.res;\s*return Response\.json\(\{ error: 'not_found' \}, \{ status: 404[^\n]*\n\}$/;
/** Admin writes: these POSTs write nothing (bytes fetched for the screen only). */
const READ_ONLY = new Set(['app/api/admin/photos/fetch/route.ts POST']);
/** The admin-only writes that live outside app/api/admin. */
const OUTSIDE = ['app/api/verse/banned-terms/route.ts', 'app/api/game/create/route.ts', 'app/api/qotd/publish/route.ts', 'app/api/verse/space-config/route.ts'];

const routes = [...walk('app/api/admin').filter((f) => f.endsWith('/route.ts')), ...OUTSIDE];
const shared = read('app/api/admin/images/delete-handler.ts');

describe('every admin write leaves a journal line', () => {
  it.each(routes)('%s', (f) => {
    for (const m of read(f).matchAll(WRITE)) {
      const body = m[0];
      if (NOTHING_WRITTEN.test(body) || ONLY_404.test(body) || READ_ONLY.has(`${f} ${m[1]}`)) continue;
      expect(RECORDS.test(body), `${f} ${m[1]}: no journal line`).toBe(true);
    }
  });

  it('the shared image delete handler records too', () => {
    expect(shared).toMatch(RECORDS);
  });

  it.each(['app/api/qotd/publish/route.ts', ...['mv-snapshot', 'pulse-generate', 'spotify-snapshot', 'verse-refresh', 'verse-role-decay'].map((n) => `app/api/cron/${n}/route.ts`)])('a run started by hand is recorded: %s', (f) => {
    expect(read(f)).toMatch(/await journalManualRun\(req, 'run\./);
  });

  it('a server action of an admin tree goes through a wrapper that records', () => {
    const files = [...walk('app/(site)/admin'), ...walk('app/sites/[site]/(anime)/admin'), ...walk('app/sites/[site]/(hub)/door-panel')]
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && /^'use server';/m.test(read(f)));
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) {
      const text = read(f);
      expect(text, `${f}: the wrapper records nothing`).toMatch(/async function guarded\(what: JournalEntry[\s\S]*?await logAdminAction\([\s\S]*?\n\}/);
      for (const m of text.matchAll(/^export async function (\w+)\([\s\S]*?\n\}/gm)) expect(m[0], `${f} ${m[1]}: not through guarded()`).toMatch(/\bguarded\(\{ action: '/);
    }
  });
});
