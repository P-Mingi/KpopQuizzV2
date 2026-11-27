import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { REGISTRY } from '@/lib/site/registry';
import { siteRootMetadata } from '@/lib/site/metadata';

import { pageSocial, rootSocial } from './og';

const SITES = ['kpop', 'anime', 'hub'] as const;
const layout = readFileSync(join(process.cwd(), 'src/app/layout.tsx'), 'utf8');

describe('page social tags keep the root layout values (Next replaces a segment openGraph, it does not merge)', () => {
  for (const id of SITES) {
    const site = REGISTRY[id];
    it(`${id}: og:image, og:site_name, og:type and og:locale of the root survive on a community page`, () => {
      const root = rootSocial(site);
      const page = pageSocial({ title: 'STAY space', description: 'Live chat and posts for Stray Kids fans.', path: '/community/stray-kids' }, site);
      expect(page.openGraph.images).toEqual(root.openGraph.images);
      expect(page.openGraph.images).toBeTruthy();
      expect((page.openGraph as { siteName?: string }).siteName).toBe(site.brand.name);
      expect((page.openGraph as { type?: string }).type).toBe('website');
      expect((page.openGraph as { locale?: string }).locale).toBe((root.openGraph as { locale?: string }).locale);
    });
    it(`${id}: twitter:title equals og:title, the root card and images stay`, () => {
      const root = rootSocial(site);
      const page = pageSocial({ title: 'STAY space', description: 'Live chat and posts for Stray Kids fans.', path: '/community/stray-kids' }, site);
      expect((page.twitter as { title?: string }).title).toBe((page.openGraph as { title?: string }).title);
      expect((page.twitter as { description?: string }).description).toBe((page.openGraph as { description?: string }).description);
      expect((page.twitter as { card?: string }).card).toBe((root.twitter as { card?: string }).card);
      expect((page.twitter as { images?: unknown }).images).toEqual((root.twitter as { images?: unknown }).images);
    });
    it(`${id}: only title, description and url change`, () => {
      const root = rootSocial(site);
      const page = pageSocial({ title: 'T', description: 'D', path: '/community' }, site);
      const { title: _t, description: _d, url, ...rest } = page.openGraph as Record<string, unknown>;
      const { title: _t2, description: _d2, ...rootRest } = root.openGraph as Record<string, unknown>;
      expect(url).toBe('/community');
      expect(rest).toEqual(rootRest);
    });
  }

  it('anime and hub values are the ones lib/site/metadata.ts gives the root layout', () => {
    for (const id of ['anime', 'hub'] as const) {
      const root = siteRootMetadata({}, REGISTRY[id]);
      expect(rootSocial(REGISTRY[id]).openGraph).toEqual(root.openGraph);
      expect(rootSocial(REGISTRY[id]).twitter).toEqual(root.twitter);
    }
  });

  it('kpop literals are the ones of app/layout.tsx', () => {
    const og = rootSocial(REGISTRY.kpop).openGraph as { siteName: string; locale: string; type: string; images: Array<{ url: string; alt: string }>; description: string };
    expect(layout).toContain(`siteName: '${og.siteName}',`);
    expect(layout).toContain(`locale: '${og.locale}',`);
    expect(layout).toContain(`type: '${og.type}',`);
    expect(layout).toContain(`images: [{ url: '${og.images[0]!.url}', width: 1200, height: 630, alt: '${og.images[0]!.alt}' }]`);
    expect(layout).toContain(og.description);
  });

  it('a post that does not set a description keeps the root description, a page that sets one overrides both tags', () => {
    const none = pageSocial({ title: 'T', path: '/community' }, REGISTRY.kpop);
    expect((none.openGraph as { description?: string }).description).toBe((rootSocial(REGISTRY.kpop).openGraph as { description?: string }).description);
    const article = pageSocial({ title: 'T', description: 'D', path: '/community/x/p/1-a', type: 'article' }, REGISTRY.kpop);
    expect((article.openGraph as { type?: string }).type).toBe('article');
  });
});

describe('pageMetadata on each build keeps the root social tags', () => {
  for (const id of SITES) {
    it(`${id}: a community page metadata has the root og:image, site name, type, locale and a matching twitter:title`, async () => {
      const prev = process.env.NEXT_PUBLIC_SITE_ID;
      process.env.NEXT_PUBLIC_SITE_ID = id;
      vi.resetModules();
      try {
        const { pageMetadata } = await import('./meta');
        const { rootSocial: rootOf } = await import('./og');
        const { SITE } = await import('@/lib/site/registry');
        expect(SITE.id).toBe(id);
        const m = pageMetadata({ title: 'STAY space', description: 'Live chat and posts for Stray Kids fans.', path: '/community/stray-kids', type: 'space' });
        const og = m.openGraph as unknown as Record<string, unknown>;
        const root = rootOf(SITE).openGraph as unknown as Record<string, unknown>;
        expect(og.images).toEqual(root.images);
        expect(og.siteName).toBe(root.siteName);
        expect(og.type).toBe(root.type);
        expect(og.locale).toBe(root.locale);
        expect((m.twitter as unknown as Record<string, unknown>).title).toBe(og.title);
      } finally {
        if (prev === undefined) delete process.env.NEXT_PUBLIC_SITE_ID; else process.env.NEXT_PUBLIC_SITE_ID = prev;
        vi.resetModules();
      }
    });
  }
});
