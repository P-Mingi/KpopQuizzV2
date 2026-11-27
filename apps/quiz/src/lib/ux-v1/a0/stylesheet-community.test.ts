// COMMUNITY-1, lane C (CMC): with the community flag off the global UX stylesheet is today's bytes (no cm.css); with it on, cm.css joins.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildUxStylesheet, uxStylesheetVersion } from './stylesheet';

function styles(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-css-'));
  fs.mkdirSync(path.join(dir, 'ux-v1'));
  fs.writeFileSync(path.join(dir, 'ux-v1', 'a0.css'), '.a0 { color: red; }');
  fs.writeFileSync(path.join(dir, 'ux-v1', 'p1.css'), '.p1 { color: blue; }');
  return dir;
}

describe('the community sheet in the global stylesheet', () => {
  it('flag off: community/cm.css is not read, the bytes of a folder without it', () => {
    const dir = styles();
    const without = buildUxStylesheet({ v12: false, stylesDir: dir, site: 'kpop', community: false });
    fs.mkdirSync(path.join(dir, 'community'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'community', 'cm.css'), '.cm-x { margin: 0; }');
    const withFile = buildUxStylesheet({ v12: false, stylesDir: dir, site: 'kpop', community: false });
    expect(withFile).toBe(without);
    expect(uxStylesheetVersion(withFile)).toBe(uxStylesheetVersion(without));
    expect(withFile).not.toContain('cm-x');
  });
  it('flag on: community/cm.css joins after the v11 sheets', () => {
    const dir = styles();
    fs.mkdirSync(path.join(dir, 'community'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'community', 'cm.css'), '.cm-x { margin: 0; }');
    const on = buildUxStylesheet({ v12: false, stylesDir: dir, site: 'kpop', community: true });
    expect(on).toContain('/* community/cm.css */\n.cm-x{margin: 0;}');
    expect(on.indexOf('/* a0.css */')).toBeLessThan(on.indexOf('/* community/cm.css */'));
    expect(on.indexOf('/* p1.css */')).toBeLessThan(on.indexOf('/* community/cm.css */'));
  });
  it('the default follows NEXT_PUBLIC_NET_COMMUNITY', () => {
    const dir = styles();
    fs.mkdirSync(path.join(dir, 'community'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'community', 'cm.css'), '.cm-x { margin: 0; }');
    const saved = process.env.NEXT_PUBLIC_NET_COMMUNITY;
    try {
      delete process.env.NEXT_PUBLIC_NET_COMMUNITY;
      expect(buildUxStylesheet({ v12: false, stylesDir: dir, site: 'kpop' })).not.toContain('cm-x');
      process.env.NEXT_PUBLIC_NET_COMMUNITY = '1';
      expect(buildUxStylesheet({ v12: false, stylesDir: dir, site: 'kpop' })).toContain('cm-x');
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_NET_COMMUNITY; else process.env.NEXT_PUBLIC_NET_COMMUNITY = saved;
    }
  });
});
