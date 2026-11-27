// The rules and report pages keep the root social tags (item 4 of the COMMUNITY-1 round). Same shape as lib/community/seo/og-pages.test.ts (lane C).

import { describe, expect, it, vi } from 'vitest';

import { REGISTRY } from '@/lib/site/registry';

const SITES = ['kpop', 'anime', 'hub'] as const;

async function onSite<T>(id: (typeof SITES)[number], fn: () => Promise<T>): Promise<T> {
  const prev = process.env.NEXT_PUBLIC_SITE_ID;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  vi.resetModules();
  try { return await fn(); } finally { if (prev === undefined) delete process.env.NEXT_PUBLIC_SITE_ID; else process.env.NEXT_PUBLIC_SITE_ID = prev; vi.resetModules(); }
}

describe('the rules and report pages keep the root social tags', () => {
  for (const id of SITES) {
    it(`${id}: og:title is the page title, twitter:title equals it, and the root's image, site name, type and locale stay`, async () => {
      await onSite(id, async () => {
        const { rulesMetadata, reportMetadata } = await import('./page-meta');
        const { rootSocial } = await import('@/lib/community/seo/og');
        const { SITE } = await import('@/lib/site/registry');
        expect(SITE.id).toBe(REGISTRY[id].id);
        const root = rootSocial(SITE).openGraph as unknown as Record<string, unknown>;
        for (const [m, title, path] of [[rulesMetadata(SITE.brand.name), 'Community rules', '/community/rules'], [reportMetadata(SITE.brand.name), 'Report content', '/community/report']] as const) {
          const og = m.openGraph as unknown as Record<string, unknown>;
          expect(m.title).toBe(title);
          expect(og.title).toBe(title);
          expect(og.url).toBe(path);
          expect(og.images).toEqual(root.images);
          expect(og.siteName).toBe(root.siteName);
          expect(og.type).toBe(root.type);
          expect(og.locale).toBe(root.locale);
          expect((m.twitter as unknown as Record<string, unknown>).title).toBe(og.title);
          expect(og.description).toBe(m.description);
        }
      });
    }, 60_000);
  }
});
