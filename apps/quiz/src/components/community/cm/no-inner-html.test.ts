// COMMUNITY-1, lane C (CMC), security review item 1 (hardening): no `dangerouslySetInnerHTML` anywhere in the community code, except the JSON-LD script
// whose content is built by jsonLdString (it escapes `<`). Fan text reaches the page only as React text or as the allowlisted nodes of PostBody.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../..');
const ROOTS = ['components/community/cm', 'lib/community', 'app/api/community', 'app/cm-k', 'app/sites/[site]/cm'].map((r) => join(SRC, r));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(p);
  }
  return out;
}

describe('no dangerouslySetInnerHTML in the community code', () => {
  const files = ROOTS.flatMap((r) => walk(r));
  it('scans the whole of it', () => expect(files.length).toBeGreaterThan(150));
  it('uses it only for a JSON-LD script built with jsonLdString', () => {
    const offenders: string[] = [];
    for (const f of files) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (!line.includes('dangerouslySetInnerHTML')) return;
        if (line.includes('application/ld+json') && line.includes('jsonLdString(')) return;
        offenders.push(`${f.slice(SRC.length)}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
