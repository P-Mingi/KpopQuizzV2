// The staff page is a server component: it must not import a value from a 'use client' file (the Members, Log, Settings and Stats tabs answered 500,
// fidelity review 5). The tab list lives in a plain module and the header carries the viewer's handle (review 17).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { isModTab, MOD_TABS } from '../mod/mod-tabs';

const here = path.dirname(fileURLToPath(import.meta.url));

describe('mod-page', () => {
  it('reads isModTab from the plain module, never from the client file', () => {
    const src = fs.readFileSync(path.join(here, 'mod-page.tsx'), 'utf8');
    expect(src).toMatch(/import \{ isModTab \} from '\.\.\/mod\/mod-tabs'/);
    expect(src).not.toMatch(/isModTab[^;]*from '\.\.\/mod\/mod-space'/);
  });
  it('mod-tabs.ts is not a client module', () => {
    expect(fs.readFileSync(path.join(here, '../mod/mod-tabs.ts'), 'utf8')).not.toMatch(/^['"]use client['"]/m);
  });
  it('the six tabs are known and an unknown one is not', () => {
    expect(MOD_TABS.map((t) => t.id)).toEqual(['queue', 'members', 'log', 'settings', 'stats', 'events']);
    expect(['queue', 'members', 'log', 'settings', 'stats', 'events'].every((t) => isModTab(t))).toBe(true);
    expect(isModTab('nope')).toBe(false);
  });
  it('passes the viewer handle to the header', () => {
    const src = fs.readFileSync(path.join(here, 'mod-page.tsx'), 'utf8');
    expect(src).toContain("cm_profile_card");
    expect(src).toContain('viewer={{ id: u.id, handle, role }}');
  });
});
