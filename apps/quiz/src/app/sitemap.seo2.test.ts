// SEO-2 T-07 and A7-15: the lastmod of /guess-the-kpop-idol is its real date, and no entry carries the STATIC_DATE placeholder.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const record = async (input: unknown, init?: { method?: string }): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as { url: string }).url;
    const table = new URL(href).pathname.split('/').pop();
    const rows = table === 'quizzes'
      ? [{ id: 'q1', slug: 'twice-q', created_at: '2026-10-01T00:00:00Z', group_id: 1, questions: [], title: 'Twice', question_count: 3, play_count: 5, like_count: 1 }]
      : table === 'groups' ? [{ id: 1, slug: 'twice' }] : [];
    const range = `0-${Math.max(rows.length - 1, 0)}/${rows.length}`;
    if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': range } });
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json', 'content-range': range } });
  };
  const client = createClient('http://127.0.0.1:9', 'o1-fake-anon-key', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: record as unknown as typeof fetch } });
  return { createPublicReadClient: () => client, createServiceRoleClient: () => client, createServerClient: async () => client };
});

afterEach(() => { vi.resetModules(); });

async function entries(): Promise<Array<{ url: string; lastModified?: string | Date }>> {
  vi.resetModules();
  const { default: sitemap } = await import('./sitemap');
  return sitemap() as Promise<Array<{ url: string; lastModified?: string | Date }>>;
}

describe('SEO-2 sitemap dates', () => {
  it('T-07: /guess-the-kpop-idol keeps the lastmod of its 23 Nov change', async () => {
    const e = (await entries()).find((x) => x.url === 'https://kpopquiz.org/guess-the-kpop-idol');
    expect(e).toBeDefined();
    expect(new Date(e!.lastModified!).toISOString().slice(0, 10)).toBe('2026-11-23');
  });
  it('/editorial-policy carries the day its text last changed (30 December 2026)', async () => {
    const e = (await entries()).find((x) => x.url === 'https://kpopquiz.org/editorial-policy');
    expect(new Date(e!.lastModified!).toISOString().slice(0, 10)).toBe('2026-12-30');
  });
  it('A7-15: no entry carries the 2026-06-15 placeholder, and the pages that had it have no lastmod', async () => {
    const all = await entries();
    for (const x of all) if (x.lastModified) expect(new Date(x.lastModified).toISOString().slice(0, 10), x.url).not.toBe('2026-06-15');
    for (const p of ['/about', '/faq', '/contact', '/articles', '/data/pulse', '/verse/promises']) {
      const e = all.find((x) => x.url === `https://kpopquiz.org${p}`);
      expect(e, p).toBeDefined();
      expect(e!.lastModified, p).toBeUndefined();
    }
    // Real dates stay.
    expect(new Date(all.find((x) => x.url === 'https://kpopquiz.org/press')!.lastModified!).toISOString().slice(0, 10)).toBe('2026-10-15');
  });
});
