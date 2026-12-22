// BUILD-DB measure: what the prerender of /q/[slug] and /embed/q/[slug] asks the database, counted on a local fake PostgREST
// (no real database, no secret). The pages are the ones generateStaticParams lists, as Next prerenders them.
// Env: MEASURE_SLUGS (quizzes the fake holds, default 40), NEXT_PUBLIC_SITE_ID (kpop|anime|hub), NEXT_PHASE (phase-production-build
// for a build), MEASURE_OUT (json file for the counts). unstable_cache is replaced by a process memo (the data cache of a build).
import { writeFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { startFakePostgrest } from './fake-postgrest.mjs';

const memo = new Map<string, Promise<unknown>>();
vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...a: unknown[]) => Promise<unknown>, keyParts: string[] = []) => (...args: unknown[]) => {
    const key = JSON.stringify([keyParts, args]);
    let p = memo.get(key);
    if (!p) { p = fn(...args); memo.set(key, p); p.catch(() => memo.delete(key)); }
    return p;
  },
  revalidateTag: () => undefined, revalidatePath: () => undefined, unstable_noStore: () => undefined,
}));

let fake: Awaited<ReturnType<typeof startFakePostgrest>>;
beforeAll(async () => {
  fake = await startFakePostgrest();
  process.env.NEXT_PUBLIC_SUPABASE_URL = fake.url;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'measure-anon';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'measure-service';
});
afterAll(async () => { await fake.close(); });

type Page = (p: unknown) => Promise<unknown>;
/** Runs generateStaticParams, then generateMetadata and the page for each param, like a prerender. Returns the requests of each step. */
async function prerender(mod: { generateStaticParams: () => Promise<Array<{ slug: string }>>; generateMetadata: Page; default: unknown }, extra: Record<string, unknown> = {}) {
  const h0 = fake.hits.length;
  const list = await mod.generateStaticParams();
  const h1 = fake.hits.length;
  for (const { slug } of list) {
    const props = { params: Promise.resolve({ slug }), ...extra };
    for (const run of [() => mod.generateMetadata(props), () => (mod.default as Page)(props)]) {
      try { await run(); } catch (e) { if (!String((e as { digest?: string }).digest ?? e).includes('404') && !String(e).includes('NEXT_NOT_FOUND')) console.warn('page threw:', String(e).slice(0, 160)); }
    }
  }
  return { pages: list.length, paramsRequests: h1 - h0, pageRequests: fake.hits.length - h1 };
}

describe('requests of the prerender of /q/[slug] and /embed/q/[slug]', () => {
  it('counts', async () => {
    const q = await prerender(await import('@/app/(site)/q/[slug]/page') as never);
    const embed = await prerender(await import('@/app/embed/q/[slug]/page') as never, { searchParams: Promise.resolve({}) });
    const by: Record<string, number> = {};
    for (const h of fake.hits) by[h.table] = (by[h.table] ?? 0) + 1;
    const out = {
      site: process.env.NEXT_PUBLIC_SITE_ID ?? 'kpop', build: process.env.NEXT_PHASE === 'phase-production-build', quizzesInDb: Number(process.env.MEASURE_SLUGS ?? 40),
      q, embed, total: fake.hits.length, byTable: by,
    };
    console.log('MEASURE ' + JSON.stringify(out));
    if (process.env.MEASURE_OUT) writeFileSync(process.env.MEASURE_OUT, JSON.stringify(out, null, 2));
    expect(out.total).toBeGreaterThanOrEqual(0);
  });
});
