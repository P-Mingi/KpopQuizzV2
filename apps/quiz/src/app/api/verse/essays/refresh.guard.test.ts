// COUTS-1 (B1 and M2 of the 2026-12-27 security review): /community is remade when what it lists changes. Editing a draft changes nothing
// public, so it remakes nothing (an edit loop cannot remake the page); a curator's unpublish takes an essay off it, so it remakes it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, 'route.ts'), 'utf8');
const between = (from: string, to: string): string => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + from.length);
  expect(a).toBeGreaterThan(-1);
  expect(b).toBeGreaterThan(a);
  return src.slice(a, b);
};

describe('essays route and /community', () => {
  it('the draft edit does not refresh /community', () => {
    const draft = between("if (c.status === 'featured' || c.status === 'submitted')", 'return NextResponse.json({ ok: true, id });');
    expect(draft).toContain("status: 'draft'");
    expect(draft).not.toContain('refreshCommunityHome(');
  });

  it('an unpublish refreshes /community after its write', () => {
    const unpublish = between("if (action === 'unpublish') {", "return NextResponse.json({ ok: true, status: 'draft' });");
    expect(unpublish.indexOf("update({ status: 'draft'")).toBeGreaterThan(-1);
    expect(unpublish.indexOf('refreshCommunityHome();')).toBeGreaterThan(unpublish.indexOf("update({ status: 'draft'"));
  });

  it('a publish and a feature still refresh it', () => {
    expect(src.match(/refreshCommunityHome\(\);/g)?.length).toBe(3);
  });
});
