// BUNNYVERSE-CONTENT-1: the contact pages of the hub and of OtakuQuiz say what to write and where, and the three list pages of OtakuQuiz that
// carry only quiz titles answer noindex, follow (written reason in each file).
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({ default: () => null }));
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const BAD = /[\u2013\u2014\u2026]|\.\.\./;
const words = (h: string): number => h.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

async function contact(site: 'hub' | 'anime'): Promise<string> {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
  const m = (await import('./contact/page')) as unknown as { default: () => React.ReactElement };
  return renderToStaticMarkup(m.default());
}

describe('contact pages', () => {
  for (const site of ['hub', 'anime'] as const) {
    it(`${site}: the reasons to write, the mailbox, no dash, more than 100 words`, async () => {
      const h = await contact(site);
      expect(h).toContain('What you can write to us');
      expect(h).toContain('mailto:hello@kpopquiz.org');
      expect(h).not.toMatch(BAD);
      expect(words(h)).toBeGreaterThan(100);
      expect(h.match(/<h1\b/g)).toHaveLength(1);
    });
  }
});

describe('list pages of OtakuQuiz: noindex, follow', () => {
  for (const name of ['new', 'trending', 'most-liked'] as const) {
    it(`/${name}`, async () => {
      vi.resetModules();
      vi.unstubAllEnvs();
      vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
      vi.stubEnv('NET_INDEXING', '1');
      const pages = {
        new: () => import('./(anime)/new/page'),
        trending: () => import('./(anime)/trending/page'),
        'most-liked': () => import('./(anime)/most-liked/page'),
      };
      const m = (await pages[name]()) as unknown as { metadata: { robots?: { index?: boolean; follow?: boolean } } };
      expect(m.metadata.robots).toEqual({ index: false, follow: true });
    });
  }
});
