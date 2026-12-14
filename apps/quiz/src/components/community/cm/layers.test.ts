// The site's bottom tab bar is at z-index 60, its scrim at 80, its sheets at 90 and its toasts at 100 (styles/ux-v1/a0.css). A sheet, a scrim or a toast of lane D
// under 60 is covered by the tab bar on a phone: the S3 run could not click Confirm. Every fixed layer of lane D stays above the bar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe('lane D layers sit above the tab bar', () => {
  const files = ['mod', 'staff', 'safety'].flatMap((d) => walk(path.join(here, d))).filter((f) => /\.tsx$/.test(f));
  it('has files to check', () => expect(files.length).toBeGreaterThan(10));
  for (const f of files) {
    it(path.relative(here, f), () => {
      const src = fs.readFileSync(f, 'utf8');
      const fixed = [...src.matchAll(/className=(?:"|'|\{`)[^"'`]*\bfixed\b[^"'`]*/g)].map((m) => m[0]);
      for (const c of fixed) expect(c, c).not.toMatch(/\bz-(?:0|10|20|30|40|50)\b/);
    });
  }
  it('the two sheets and the toast use the 80, 90 and 100 layers', () => {
    const a = fs.readFileSync(path.join(here, 'mod/action-sheet.tsx'), 'utf8');
    expect(a).toContain('z-[80]');
    expect(a).toContain('z-[90]');
    expect(a).toContain('z-[100]');
  });
});
