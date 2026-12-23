// BUILD-DB (2026-12-22): the anime and hub builds rewrite every public path to /sites/<site>/, so the kpop pages of app/(site) and
// app/embed are never reached there. Their generateStaticParams that read the database list nothing on those builds (no read at
// all), and on the kpop build they list what they always listed.
import { afterEach, describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ n: 0 }));
vi.mock('@/lib/supabase/server', () => {
  const chain: Record<string, unknown> = {};
  const tick = (): Record<string, unknown> => { reads.n++; return chain; };
  chain.select = tick; chain.eq = tick; chain.order = tick;
  chain.limit = () => { reads.n++; return Promise.resolve({ data: [{ slug: 'bts-quiz-1' }], error: null }); };
  return { createPublicReadClient: () => ({ from: () => chain }), createServerClient: async () => ({}), createServiceRoleClient: () => ({}) };
});
vi.setConfig({ testTimeout: 60_000 });
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); reads.n = 0; });

const PAGES: Array<[string, () => Promise<{ generateStaticParams: () => Promise<unknown[]> }>]> = [
  ['(site)/q/[slug]', () => import('./(site)/q/[slug]/page')],
  ['embed/q/[slug]', () => import('./embed/q/[slug]/page')],
  ['(site)/blindtest/[mode]', () => import('./(site)/blindtest/[mode]/page')],
  ['(site)/data/pulse/[month]', () => import('./(site)/data/pulse/[month]/page')],
];

describe('generateStaticParams of the kpop pages that read the database', () => {
  for (const [name, load] of PAGES) {
    for (const site of ['anime', 'hub'] as const) {
      it(`${name}: nothing listed and no read on the ${site} build`, async () => {
        vi.resetModules();
        vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
        expect(await (await load()).generateStaticParams()).toEqual([]);
        expect(reads.n).toBe(0);
      });
    }
  }
  it('(site)/q/[slug] and embed/q/[slug]: the kpop build still lists the top slugs', async () => {
    for (const [name, load] of PAGES.slice(0, 2)) {
      vi.resetModules();
      vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
      expect(await (await load()).generateStaticParams(), name).toEqual([{ slug: 'bts-quiz-1' }]);
    }
  });
});
