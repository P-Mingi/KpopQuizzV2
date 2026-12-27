// A section not built yet links the screen that works today: each link is a page that exists in the code.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ADMIN_TABS } from '@/lib/anime/admin-tabs';

import { SECTIONS } from './menu';
import { todayFor } from './pending';

const APP = fileURLToPath(new URL('../../app/(site)', import.meta.url));

describe('pending sections', () => {
  it.each(['messages', 'contenu', 'envois'])('%s: a sentence and links to screens that exist', (key) => {
    expect(SECTIONS.some((s) => s.key === key)).toBe(true);
    for (const site of [null, 'kpop', 'anime', 'hub'] as const) {
      const today = todayFor(key, site, {});
      expect(today.text.length).toBeGreaterThan(20);
      expect(today.links.length).toBeGreaterThan(0);
      for (const { href } of today.links) {
        const url = new URL(href);
        const path = url.pathname.replace(/^\/anime(?=\/)/, '');
        expect(existsSync(`${APP}${path}/page.tsx`), href).toBe(true);
        const tab = url.searchParams.get('tab');
        if (tab) expect(ADMIN_TABS.map((t) => t.id as string)).toContain(tab);
      }
    }
  });
});
