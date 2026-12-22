import { describe, expect, it, vi } from 'vitest';

import { REGISTRY } from '@/lib/site/registry';

const SITES = ['kpop', 'anime', 'hub'] as const;

vi.mock('@/lib/community/server/reads', () => ({ readSpace: async () => ({ space: { name: 'Stray Kids' }, channels: [] }) }));

async function onSite<T>(id: (typeof SITES)[number], fn: () => Promise<T>): Promise<T> {
  const prev = process.env.NEXT_PUBLIC_SITE_ID;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  vi.resetModules();
  try { return await fn(); } finally { if (prev === undefined) delete process.env.NEXT_PUBLIC_SITE_ID; else process.env.NEXT_PUBLIC_SITE_ID = prev; vi.resetModules(); }
}

describe('a non-indexable post and a chat room keep the root social tags', () => {
  for (const id of SITES) {
    it(`${id}: og:image, site name, type and locale of the root, twitter:title equal to og:title`, async () => {
      await onSite(id, async () => {
        const { postMetadata } = await import('./meta');
        const { chatMetadata } = await import('../../../components/community/cm/pages/chat-page');
        const { rootSocial } = await import('./og');
        const { SITE } = await import('@/lib/site/registry');
        expect(SITE.id).toBe(REGISTRY[id].id);
        const root = rootSocial(SITE).openGraph as unknown as Record<string, unknown>;
        const post = { id: 1, slug: 'a', title: 'My comeback take', status: 'visible', indexable: false, featured: false, locked: false, search_opt_in: false, author_kind: 'user' } as never;
        for (const m of [postMetadata(post, { slug: 'stray-kids', name: 'Stray Kids' }), await chatMetadata(SITE.id, 'stray-kids')]) {
          const og = m.openGraph as unknown as Record<string, unknown>;
          expect(og.images).toEqual(root.images);
          expect(og.siteName).toBe(root.siteName);
          expect(og.locale).toBe(root.locale);
          expect(og.type === 'article' || og.type === root.type).toBe(true);
          expect((m.twitter as unknown as Record<string, unknown>).title).toBe(og.title);
          expect(og.title).toBe(m.title);
        }
      });
    }, 60_000);
  }
});
