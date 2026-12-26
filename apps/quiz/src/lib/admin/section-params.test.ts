// AD-1: app/sites/[site] allows only the params generated at build. A section name listed without its site stops the kpop build, where
// no site is generated: every row names the build's site, and without a site there is no row.
import { describe, expect, it, vi } from 'vitest';

const sites = vi.hoisted(() => ({ list: [] as { site: string }[] }));
vi.mock('@/lib/site/routing', () => ({ siteStaticParams: () => sites.list }));
vi.mock('@/lib/admin/guard', () => ({ requireAdmin: vi.fn() }));
vi.mock('@/lib/admin/door-guard', () => ({ requireAdminDoor: vi.fn() }));
vi.mock('@/components/admin/panel/panel-shell', () => ({ PanelShell: () => null, Box: () => null }));

import { generateStaticParams } from '@/app/sites/[site]/(hub)/door-panel/[section]/page';

describe('the params of the pending sections', () => {
  it('are none on a build without a site (kpop)', () => {
    sites.list = [];
    expect(generateStaticParams()).toEqual([]);
  });

  it('each carry the site of the build and a section name', () => {
    sites.list = [{ site: 'hub' }];
    const rows = generateStaticParams();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.site === 'hub' && r.section.length > 0)).toBe(true);
  });
});
