// KpopCards (2027-01-02): since the [site] layout no longer sets dynamicParams = false, the open page keeps its themes closed itself:
// one shared list (OPEN_THEMES) for the build params and for the page, and any other theme is a 404. The real 404 on a production
// server comes from dynamicParams = false on this segment (kc-dynamic.test.ts); this test pins the page's own refusal and the list.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/cards/opening-mount', () => ({ OpeningMount: (p: { spec: unknown }) => ({ mounted: p.spec }) }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function load() {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
  return import('./page');
}
async function render(theme: string): Promise<'404' | 'page'> {
  const mod = await load();
  try {
    await mod.default({ params: Promise.resolve({ theme }), searchParams: Promise.resolve({}) });
    return 'page';
  } catch (e) {
    if (String((e as { digest?: unknown }).digest ?? '').includes(';404')) return '404';
    throw e;
  }
}

describe('/kpopcards/open/[theme]', () => {
  it('lists the seven themes with the site param, from the one shared list', async () => {
    const mod = await load();
    expect(mod.OPEN_THEMES).toEqual(['all', 'girls', 'boys', 'solo', 'daily', 'bonus', 'group']);
    expect(mod.generateStaticParams()).toEqual(mod.OPEN_THEMES.map((theme) => ({ site: 'hub', theme })));
  });
  it.each(['idols', 'zz-nope', 'ALL', ''])('refuses the theme "%s" with a 404', async (theme) => {
    expect(await render(theme)).toBe('404');
  });
  it.each(['all', 'girls', 'boys', 'solo', 'daily', 'bonus'])('opens the theme "%s"', async (theme) => {
    expect(await render(theme)).toBe('page');
  });
});
